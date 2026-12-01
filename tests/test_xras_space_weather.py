"""Unit & manifest hygiene tests for Space Weather IKI RAN."""

from __future__ import annotations

from datetime import datetime, timezone
from enum import Enum
import importlib.util
import json
from pathlib import Path
import struct
import sys
import types
import unittest

ROOT_DIR = Path(__file__).resolve().parents[1]
COMP_DIR = ROOT_DIR / "custom_components" / "xras_space_weather"


def _bootstrap_package() -> tuple[types.ModuleType, types.ModuleType]:
    """Load const.py and parser.py directly without requiring full Home Assistant runtime."""
    if "homeassistant" not in sys.modules:
        ha_mod = types.ModuleType("homeassistant")
        ha_const = types.ModuleType("homeassistant.const")

        class Platform(str, Enum):
            SENSOR = "sensor"
            BINARY_SENSOR = "binary_sensor"

        ha_const.Platform = Platform  # type: ignore[attr-defined]
        ha_mod.const = ha_const  # type: ignore[attr-defined]
        sys.modules["homeassistant"] = ha_mod
        sys.modules["homeassistant.const"] = ha_const

    pkg_name = "custom_components.xras_space_weather"
    if "custom_components" not in sys.modules:
        cc = types.ModuleType("custom_components")
        cc.__path__ = [str(ROOT_DIR / "custom_components")]  # type: ignore[attr-defined]
        sys.modules["custom_components"] = cc

    if pkg_name not in sys.modules:
        pkg = types.ModuleType(pkg_name)
        pkg.__path__ = [str(COMP_DIR)]  # type: ignore[attr-defined]
        sys.modules[pkg_name] = pkg

    def _load(mod_short: str) -> types.ModuleType:
        full = f"{pkg_name}.{mod_short}"
        if full in sys.modules:
            return sys.modules[full]
        spec = importlib.util.spec_from_file_location(full, COMP_DIR / f"{mod_short}.py")
        assert spec and spec.loader
        mod = importlib.util.module_from_spec(spec)
        sys.modules[full] = mod
        spec.loader.exec_module(mod)
        return mod

    return _load("const"), _load("parser")


const_mod, parser_mod = _bootstrap_package()


def _flatten_keys(obj: dict, prefix: str = "") -> set[str]:
    keys: set[str] = set()
    for k, v in obj.items():
        nk = f"{prefix}.{k}" if prefix else k
        if isinstance(v, dict):
            keys |= _flatten_keys(v, nk)
        else:
            keys.add(nk)
    return keys


class TestSpaceWeatherParserAndMath(unittest.TestCase):
    """Test pure geophysical calculations, timezone handling, and HTML/JSON parsers."""

    def test_slugify_location_cyrillic_and_latin(self) -> None:
        self.assertEqual(parser_mod.slugify_location("Москва"), "moscow")
        self.assertEqual(parser_mod.slugify_location("Санкт-Петербург"), "saint_petersburg")
        self.assertEqual(parser_mod.slugify_location("Териберка"), "teriberka")
        self.assertEqual(parser_mod.slugify_location("Красноярск-26 / Дача!"), "krasnoyarsk_26_dacha")
        self.assertEqual(parser_mod.slugify_location("   "), "home")
        self.assertEqual(parser_mod.format_kp_notation(0.0), "0")
        self.assertEqual(parser_mod.format_kp_notation(2.33), "2+")
        self.assertEqual(parser_mod.format_kp_notation(2.67), "3-")
        self.assertEqual(parser_mod.format_solar_wind_temp(166200), "166k K")

    def test_display_telemetry_hub_recorder_size_budget(self) -> None:
        heavy_data = {
            "kp_current": 5.33,
            "storm_level": "g1",
            "kp_status_text": "Слабая магнитная буря (G1)",
            "kp_forecast_today": 6.0,
            "kp_forecast_tomorrow": 4.33,
            "kp_max_24h": 6.0,
            "forecast27_max_kp": 6.0,
            "xras_storm_prob_today": [20, 30, 50],
            "xras_storm_prob_tomorrow": [50, 30, 20],
            "kp_3d_array": [{"time": f"2026-11-{26+i}", "h00": "3.00", "h03": "4.00"} for i in range(3)],
            "forecast_3d_array": [{"time": f"2026-11-{28+i}", "h00": "5.00", "p4": "30", "p5": "20"} for i in range(3)],
            "forecast27_array": [{"time": f"2026-12-{i+1:02d}", "f10": "120", "max_kp": "4.00"} for i in range(31)],
            "aurora_probability_local": 18.0,
            "aurora_index_latest": 2.4,
            "aurora_history": [{"time": f"2026-11-28T00:{i%60:02d}:00", "n_ai": "1.85", "s_ai": "2.10"} for i in range(96)],
            "solar_xray_class": "M1.4",
            "solar_xray_latest": 1.4e-5,
            "solar_flare_current_status": "Умеренная активность",
            "solar_flare_last_info": "Последняя вспышка класса M1.4",
            "flares_list": [{"cls": "M1.4", "time": "28 ноя 01:10", "reg": "4584"} for _ in range(8)],
            "f10_forecast_today": 135.0,
            "sunspots_total_groups": 5,
            "sunspots_total_area": 420,
            "sunspots_list": [{"reg": "4584", "coords": "S10 E70", "spots": 8, "area": 180, "type": "BG"} for _ in range(5)],
            "swv_current": 540.0,
            "sw_temp": 185000.0,
            "sw_density": 8.4,
            "sw_bt": 14.2,
            "sw_bz": -7.5,
            "swv_history": [{"time": f"2026-11-28T00:{i:02d}:00", "v": "540.0"} for i in range(60)],
            "swbz_history": [{"time": f"2026-11-28T00:{i:02d}:00", "bz": "-7.5"} for i in range(60)],
        }
        payload = parser_mod.build_display_telemetry_payload(heavy_data, "Москва")
        encoded = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.assertLess(len(encoded), 12000, f"Telemetry payload too large: {len(encoded)} bytes")
        self.assertEqual(payload["kp_notation"], "5+")
        self.assertEqual(payload["sw_temp_formatted"], "185k K")

    def test_nearest_xras_node_resolution(self) -> None:
        self.assertEqual(parser_mod.resolve_nearest_xras_node(69.16, 35.14, 3.0), "murmansk")
        self.assertEqual(parser_mod.resolve_nearest_xras_node(51.85, 104.87, 8.0), "irkutsk")
        self.assertEqual(parser_mod.resolve_nearest_xras_node(43.68, 40.26, 3.0), "sochi")

    def test_ovation_grid_bilinear_interpolation(self) -> None:
        raw = {
            "coordinates": [
                [33, 68, 10],
                [34, 68, 20],
                [33, 69, 30],
                [34, 69, 50],
                [359, 65, 12],
                [0, 65, 24],
                [212, 65, 40],
            ]
        }
        grid = parser_mod.build_ovation_grid(raw)
        self.assertEqual(parser_mod.interpolate_ovation_aurora(grid, 69.0, 33.0), 30.0)
        self.assertAlmostEqual(parser_mod.interpolate_ovation_aurora(grid, 68.5, 33.5), 27.5)
        self.assertAlmostEqual(parser_mod.interpolate_ovation_aurora(grid, 65.0, -0.5), 18.0)
        self.assertEqual(parser_mod.interpolate_ovation_aurora(grid, 65.0, -148.0), 40.0)

    def test_solar_elevation_and_xray_flux(self) -> None:
        elev_night, is_dark = parser_mod.compute_solar_elevation(
            68.97, 33.08, datetime(2026, 11, 28, 22, 0, tzinfo=timezone.utc)
        )
        self.assertTrue(is_dark)
        self.assertLess(elev_night, -20.0)
        elev_day, is_dark_day = parser_mod.compute_solar_elevation(
            55.75, 37.62, datetime(2026, 11, 28, 9, 30, tzinfo=timezone.utc)
        )
        self.assertFalse(is_dark_day)
        self.assertGreater(elev_day, 5.0)
        self.assertEqual(parser_mod.classify_xray_flux("3.9e-6")[:2], ("C3.9", "moderate"))
        self.assertEqual(parser_mod.classify_xray_flux("1.5e-5")[:2], ("M1.5", "high"))
        self.assertEqual(parser_mod.classify_xray_flux("2.2e-4")[:2], ("X2.2", "extreme"))
        self.assertEqual(parser_mod.classify_xray_flux("-9999.00"), ("—", "unknown", None))
        self.assertAlmostEqual(parser_mod.is_valid_number("2+") or 0.0, 2.33, places=2)
        self.assertEqual(parser_mod.kp_to_storm_level(7.2), "g3")

    def test_forecast_27d_window_descending_xras_payload(self) -> None:
        # Live XRAS kpfl_<id>.json returns 31 days in descending chronological order
        # (future-most day at index 0, today at index -1).
        from datetime import timedelta

        base_day = datetime(2026, 11, 30, 14, 0)
        desc_days = []
        for offset in range(30, -1, -1):
            d_str = (base_day + timedelta(days=offset)).strftime("%Y-%m-%d")
            # Put a 7.00 spike on day +30 (outside 27d window) and 5.33 on day +4 (inside 27d window)
            kp_str = "7.00" if offset == 30 else ("5.33" if offset == 4 else "2.00")
            desc_days.append({"time": d_str, "f10": "110", "ap": "8", "max_kp": kp_str})

        parsed = parser_mod.parse_kp_and_forecasts(
            kp_3d_data=None,
            kpf_3d_data=None,
            kpfl_data={"error": "", "data": desc_days},
            kp_month_data=None,
            local_now=base_day,
            is_ru=True,
        )
        self.assertEqual(parsed["forecast27_max_kp"], 5.33)
        self.assertEqual(parsed["kp_forecast_today"], 2.0)

        parsed["updated_at_iso"] = "2026-11-30T14:00:00+03:00"
        hub = parser_mod.build_display_telemetry_payload(parsed, "Москва")
        self.assertEqual(len(hub["forecast27_array"]), 27)
        self.assertEqual(hub["forecast27_array"][0]["time"], "2026-11-30")
        self.assertEqual(hub["forecast27_array"][-1]["time"], "2026-12-26")

    def test_midnight_null_guard_and_non_divisible_timezone_slots(self) -> None:
        kp_3d = {
            "error": "",
            "data": [
                {"time": "2026-11-28", "f10": "null", "max_kp": "null", "h00": "null", "h02": "null"},
                {"time": "2026-11-27", "f10": "87", "max_kp": "2.33", "h20": "1.33", "h23": "2.67"},
            ],
        }
        kpf_3d = {
            "error": "",
            "data": [
                {"time": "2026-11-29", "f10": "92", "max_kp": "3.00", "h00": "2.00", "p4": "20", "p5": "5", "p6": "1", "p7": "1"},
                {"time": "2026-11-28", "f10": "90", "max_kp": "5.33", "h00": "3.67", "h02": "5.33", "p4": "35", "p5": "20", "p6": "5", "p7": "1"},
            ],
        }
        res = parser_mod.parse_kp_and_forecasts(
            kp_3d_data=kp_3d,
            kpf_3d_data=kpf_3d,
            kpfl_data=None,
            kp_month_data=None,
            local_now=datetime(2026, 11, 28, 0, 15),
            is_ru=True,
        )
        self.assertEqual(res["kp_current"], 2.67)
        self.assertEqual(res["kp_forecast_today"], 5.33)
        self.assertEqual(res["kp_forecast_tomorrow"], 3.0)
        self.assertEqual(res["kp_max_24h"], 5.33)
        self.assertEqual(res["xras_storm_prob_today"], [39, 35, 26])
        self.assertEqual(res["xras_storm_prob_tomorrow"], [73, 20, 7])

    def test_html_parsers_and_briefing_builder(self) -> None:
        sample_main = """
        <article class="home-tile home-tile--flare">
          <span class="home-tile__badge">4.8</span>
          <span class="home-tile__title">Умеренная активность</span>
          <span class="home-tile__meta-line">3 вспышки за 24 часа</span>
          <div class="home-tile__flare-row">
            <span class="home-tile__flare-class">M1.4</span>
            <span class="home-tile__flare-time">28&nbsp;ноя&nbsp;01:10</span>
            <span class="home-tile__flare-area">4584</span>
          </div>
        </article>
        <span class="home-tile__status--kp" style="--kp: 5.33"></span>
        <img src="/database/preview/sun_images/2026/aia171/202611/20261128_010000_aia171.webp">
        <img src="/database/preview/aurora/2026/11/28/N/20261128_0100_aurora.webp">
        """
        m_res = parser_mod.parse_xras_main_html(sample_main, is_ru=True)
        self.assertEqual(m_res["flare_index"], "4.8")
        self.assertEqual(m_res["live_main_kp"], 5.33)
        self.assertTrue(parser_mod.has_strong_flare(m_res["flares_list"], "M")[0])
        self.assertIn("sun_corona", m_res["media_urls"])

        sample_spots = """
        <table class="table_1"><tbody>
          <tr><td>№ 4584</td><td>S10</td><td>E70</td><td>05</td><td>120</td><td>BG</td></tr>
          <tr><td>№ 4579</td><td>N12</td><td>W20</td><td>02</td><td>60</td><td>A</td></tr>
        </tbody></table>
        """
        s_res = parser_mod.parse_xras_active_areas_html(sample_spots)
        self.assertEqual(s_res["sunspots_total_groups"], 2)
        self.assertEqual(s_res["sunspots_total_area"], 180)

        brief = parser_mod.build_space_weather_briefing(
            {
                "kp_current": 5.33,
                "kp_forecast_today": 6.0,
                "aurora_probability_local": 22.0,
                "solar_xray_class": "M1.4",
                "solar_flare_current_status": "Умеренная активность",
                "solar_flare_last_info": m_res["solar_flare_last_info"],
                "swv_current": 510.0,
                "sw_bz": -6.4,
                "xras_storm_prob_today": [20, 30, 50],
            },
            "Териберка",
            is_ru=True,
            local_now=datetime(2026, 11, 28, 8, 30),
        )
        self.assertIn("Доброе утро!", brief["tts_text"])
        self.assertIn("Териберка", brief["tts_text"])
        self.assertEqual(brief["storm_level"], "g1")

    def test_dom_main_html_parser_nested_and_reordered_attributes(self) -> None:
        tricky_html = """
        <section>
          <article id="f1" class="card home-tile home-tile--flare extra">
            <div class="home-tile__header">
              <div class="wrapper"><span class="tag home-tile__badge"><b>6.9</b></span></div>
              <h3 class="home-tile__title">Высокая <span>активность</span></h3>
            </div>
            <div class="home-tile__body">
              <p class="home-tile__meta-line">14 вспышек</p>
              <p class="home-tile__meta-line">M — 2 | X — 1</p>
              <div class="home-tile__flare-row nested-box">
                <div><span class="home-tile__flare-class">X1.2</span></div>
                <span class="home-tile__flare-time">28 ноя 11:05</span>
                <span class="home-tile__flare-area">4584</span>
              </div>
              <div class="home-tile__flare-row">
                <span class="home-tile__flare-class">M2.5</span>
                <span class="home-tile__flare-time">28 ноя 07:15</span>
                <span class="home-tile__flare-area">—</span>
              </div>
            </div>
          </article>
          <div style="color:#fff; --kp: 6.67;" class="badge home-tile__status--kp"></div>
          <div class="home-ticker__forecast-day">
            <div class="inner">
              <i style="--prob: 15" class="bar forecast-bar--calm"></i>
              <i style="--prob: 25" class="bar forecast-bar--disturb"></i>
              <i style="--prob: 60" class="bar forecast-bar--storm"></i>
            </div>
          </div>
          <picture>
            <source srcset="/database/preview/sun_images/2026/hmiigr/202611/20261128_hmiigr.webp 1x">
            <img data-src="/preview/database/wsa_enlil/20261128_enlil.webp">
          </picture>
        </section>
        """
        res = parser_mod.parse_xras_main_html(tricky_html, is_ru=True)
        self.assertEqual(res["flare_index"], "6.9")
        self.assertEqual(res["solar_flare_current_status"], "Высокая активность")
        self.assertEqual(res["flare_summary"], "14 вспышек M — 2 | X — 1")
        self.assertEqual(len(res["flares_list"]), 2)
        self.assertEqual(res["flares_list"][0], {"cls": "X1.2", "time": "28 ноя 11:05", "reg": "4584"})
        self.assertEqual(res["flares_list"][1]["reg"], "-")
        self.assertEqual(res["live_main_kp"], 6.67)
        self.assertEqual(res["main_storm_probs"], [[15, 25, 60]])
        self.assertIn("sun_hmi", res["media_urls"])
        self.assertIn("enlil", res["media_urls"])

class TestManifestsTranslationsAndHygiene(unittest.TestCase):
    """Validate HA 2026.11+ / HACS Default manifests, i18n parity, brand icons, and security."""

    def test_manifest_hassfest_key_order_and_categories(self) -> None:
        manifest = json.loads((COMP_DIR / "manifest.json").read_text(encoding="utf-8"))
        keys = list(manifest.keys())
        self.assertEqual(keys[:2], ["domain", "name"])
        self.assertEqual(keys[2:], sorted(keys[2:]), "manifest.json keys after domain/name must be alphabetical")
        self.assertEqual(manifest["domain"], "xras_space_weather")
        self.assertEqual(manifest["requirements"], [])
        self.assertEqual(manifest["version"], "4.2.0-beta.1")
        self.assertEqual(manifest["version"], const_mod.FRONTEND_CARD_VERSION)
        self.assertIn(
            f"V{manifest['version'].upper()}",
            (ROOT_DIR / "badges" / "release.svg").read_text(encoding="utf-8").upper(),
        )
        self.assertTrue(1 <= len(manifest.get("categories", [])) <= 3)

        models_src = (COMP_DIR / "models.py").read_text(encoding="utf-8")
        self.assertIn("ConfigEntry[XrasRuntimeData]", models_src)

    def test_all_sensors_recorder_16kb_budget_and_coordinator_resolution(self) -> None:
        ha_ce = types.ModuleType("homeassistant.config_entries")

        class _ConfigEntry:
            def __class_getitem__(cls, item: object) -> type:
                return cls

        ha_ce.ConfigEntry = _ConfigEntry  # type: ignore[attr-defined]
        sys.modules.setdefault("homeassistant.config_entries", ha_ce)

        ha_core = types.ModuleType("homeassistant.core")
        ha_core.HomeAssistant = object  # type: ignore[attr-defined]
        sys.modules.setdefault("homeassistant.core", ha_core)

        ha_sens = types.ModuleType("homeassistant.components.sensor")
        ha_sens.SensorDeviceClass = types.SimpleNamespace(ENUM="enum")  # type: ignore[attr-defined]
        ha_sens.SensorStateClass = types.SimpleNamespace(MEASUREMENT="measurement")  # type: ignore[attr-defined]
        ha_sens.SensorEntity = object  # type: ignore[attr-defined]

        from dataclasses import dataclass as _dc

        @_dc(frozen=True, kw_only=True)
        class _SensorEntityDescription:
            key: str
            translation_key: str | None = None
            native_unit_of_measurement: str | None = None
            device_class: str | None = None
            state_class: str | None = None
            options: list[str] | None = None
            suggested_display_precision: int | None = None
            entity_registry_enabled_default: bool = True
            entity_category: str | None = None

        ha_sens.SensorEntityDescription = _SensorEntityDescription  # type: ignore[attr-defined]
        sys.modules.setdefault("homeassistant.components", types.ModuleType("homeassistant.components"))
        sys.modules["homeassistant.components.sensor"] = ha_sens

        ha_const = sys.modules["homeassistant.const"]
        ha_const.PERCENTAGE = "%"  # type: ignore[attr-defined]
        ha_const.EntityCategory = types.SimpleNamespace(DIAGNOSTIC="diagnostic")  # type: ignore[attr-defined]

        ha_dr = types.ModuleType("homeassistant.helpers.device_registry")
        ha_dr.DeviceEntryType = types.SimpleNamespace(SERVICE="service")  # type: ignore[attr-defined]
        ha_dr.DeviceInfo = lambda **kw: kw  # type: ignore[attr-defined]
        ha_ep = types.ModuleType("homeassistant.helpers.entity_platform")
        ha_ep.AddEntitiesCallback = object  # type: ignore[attr-defined]
        ha_uc = types.ModuleType("homeassistant.helpers.update_coordinator")

        class _CoordEntity:
            def __class_getitem__(cls, item: object) -> type:
                return cls

            def __init__(self, coordinator: object) -> None:
                self.coordinator = coordinator

        ha_uc.CoordinatorEntity = _CoordEntity  # type: ignore[attr-defined]
        ha_uc.DataUpdateCoordinator = _CoordEntity  # type: ignore[attr-defined]
        ha_uc.UpdateFailed = Exception  # type: ignore[attr-defined]
        ha_aio = types.ModuleType("homeassistant.helpers.aiohttp_client")
        ha_aio.async_get_clientsession = lambda hass: None  # type: ignore[attr-defined]
        ha_dt = types.ModuleType("homeassistant.util.dt")
        ha_dt.now = lambda: datetime(2026, 11, 28, 12, 0, tzinfo=timezone.utc)  # type: ignore[attr-defined]
        ha_util = types.ModuleType("homeassistant.util")
        ha_util.dt = ha_dt  # type: ignore[attr-defined]
        ha_http = types.ModuleType("homeassistant.components.http")
        ha_http.HomeAssistantView = object  # type: ignore[attr-defined]
        aiohttp_mod = types.ModuleType("aiohttp")
        aiohttp_mod.web = types.SimpleNamespace(Request=object, Response=object)  # type: ignore[attr-defined]
        sys.modules.setdefault("aiohttp", aiohttp_mod)
        sys.modules.setdefault("homeassistant.helpers", types.ModuleType("homeassistant.helpers"))
        sys.modules["homeassistant.helpers.device_registry"] = ha_dr
        sys.modules["homeassistant.helpers.entity_platform"] = ha_ep
        sys.modules["homeassistant.helpers.update_coordinator"] = ha_uc
        sys.modules["homeassistant.helpers.aiohttp_client"] = ha_aio
        sys.modules["homeassistant.util"] = ha_util
        sys.modules["homeassistant.util.dt"] = ha_dt
        sys.modules["homeassistant.components.http"] = ha_http
        def _load_pkg_mod(short: str) -> types.ModuleType:
            full = f"custom_components.xras_space_weather.{short}"
            if full in sys.modules:
                return sys.modules[full]
            spec = importlib.util.spec_from_file_location(full, COMP_DIR / f"{short}.py")
            assert spec and spec.loader
            mod = importlib.util.module_from_spec(spec)
            sys.modules[full] = mod
            spec.loader.exec_module(mod)
            return mod

        models_m = _load_pkg_mod("models")
        _load_pkg_mod("coordinator")
        sensor_m = _load_pkg_mod("sensor")
        views_m = _load_pkg_mod("views")

        max_data = {
            "updated_at_iso": "2026-11-28T12:00:00+03:00",
            "kp_current": 6.33,
            "storm_level": "g2",
            "kp_status_text": "Умеренная магнитная буря (G2)",
            "kp_forecast_today": 6.67,
            "kp_forecast_tomorrow": 5.0,
            "kp_max_24h": 6.67,
            "xras_storm_prob_today": [10, 25, 65],
            "xras_storm_prob_tomorrow": [30, 30, 40],
            "kp_3d_array": [{"time": f"2026-11-{26 + d}", "h00": 4.0, "h03": 5.0, "h06": 6.33} for d in range(3)],
            "forecast_3d_array": [{"time": f"2026-11-{28 + d}", "max_kp": 6.0, "h00": 5.0, "h12": 6.0} for d in range(3)],
            "kp_month_array": [{"time": f"2026-11-{d:02d}", "max_kp": 4.33} for d in range(1, 31)],
            "forecast27_array": [{"time": f"2026-12-{d:02d}", "max_kp": 5.0} for d in range(1, 28)],
            "aurora_probability_local": 38.0,
            "aurora_probability_exact": 38.4,
            "aurora_index_latest": 7.4,
            "aurora_index_north": 7.4,
            "aurora_index_south": 5.2,
            "aurora_time": "2026-11-28 12:00",
            "aurora_history": [{"time": f"2026-11-28 {i // 4:02d}:{(i % 4) * 15:02d}", "n_ai": "7.4", "s_ai": "5.2"} for i in range(96)],
            "solar_xray_latest": 2.4e-5,
            "solar_xray_class": "M2.4",
            "solar_xray_level": "high",
            "flare_index": "6.8",
            "flare_summary": "12 вспышек | M — 2",
            "flares_list": [{"cls": "M2.4", "time": "28 ноя 11:40", "reg": "4584"} for _ in range(12)],
            "xray_history": [{"time": f"2026-11-28 11:{m:02d}:00", "long": "2.4e-5", "short": "1.1e-6"} for m in range(60)],
            "f10_forecast_today": 175.0,
            "sunspots_total_groups": 8,
            "sunspots_total_area": 640,
            "sunspots_list": [{"num": f"458{i}", "lat": "N14", "lon": "E22", "spots": 12, "area": 180, "cls": "BG"} for i in range(8)],
            "swv_current": 580.0,
            "sw_density": 14.2,
            "sw_temp": 185000.0,
            "sw_bt": 16.5,
            "sw_bz": -11.4,
            "swv_history": [{"time": f"2026-11-28 11:{m:02d}:00", "v": "580.4"} for m in range(60)],
            "swn_history": [{"time": f"2026-11-28 11:{m:02d}:00", "n": "14.2"} for m in range(60)],
            "swt_history": [{"time": f"2026-11-28 11:{m:02d}:00", "t": "185000"} for m in range(60)],
            "swbt_history": [{"time": f"2026-11-28 11:{m:02d}:00", "bt": "16.5"} for m in range(60)],
            "swbz_history": [{"time": f"2026-11-28 11:{m:02d}:00", "bz": "-11.4"} for m in range(60)],
            "media_urls": {
                "sun_corona": "https://xras.ru/a.webp",
                "sun_hmi": "https://xras.ru/b.webp",
                "aurora_map": "https://xras.ru/c.webp",
                "enlil": "https://xras.ru/d.webp",
            },
        }

        loc = models_m.XrasLocationConfig(
            mode="custom",
            slug="murmansk",
            city_alias="murmansk",
            xras_id="TIKR",
            display_name_ru="Мурманск",
            display_name_en="Murmansk",
            latitude=68.97,
            longitude=33.08,
            time_zone="Europe/Moscow",
        )
        fake_hass = types.SimpleNamespace(config=types.SimpleNamespace(language="ru"), data={})
        fake_coord = types.SimpleNamespace(hass=fake_hass, data=max_data, ovation_grid={(0, 69): 42.0})
        fake_entry = types.SimpleNamespace(entry_id="entry_murmansk")

        for desc in sensor_m.SENSOR_DESCRIPTIONS:
            ent = sensor_m.XrasSensor(fake_coord, fake_entry, loc, desc)
            s_attrs = ent.extra_state_attributes
            self.assertNotIn("latitude", s_attrs, f"Sensor {desc.key} must not pollute HA Map with latitude")
            self.assertNotIn("longitude", s_attrs, f"Sensor {desc.key} must not pollute HA Map with longitude")
            serialized = json.dumps(s_attrs, ensure_ascii=False).encode("utf-8")
            self.assertLess(
                len(serialized),
                14000,
                f"Sensor {desc.key} attributes ({len(serialized)} bytes) approach HA 16 KB Recorder limit",
            )

        empty_coord = types.SimpleNamespace(data=None, ovation_grid={})
        fake_hass.data = {
            "xras_space_weather": {
                "runtimes": {
                    "entry_empty": types.SimpleNamespace(coordinator=empty_coord),
                    "entry_murmansk": types.SimpleNamespace(coordinator=fake_coord),
                }
            }
        }
        self.assertIs(views_m._resolve_coordinator(fake_hass), fake_coord)
        self.assertIs(views_m._resolve_coordinator(fake_hass, "entry_murmansk"), fake_coord)
        self.assertIs(views_m._resolve_coordinator(fake_hass, require_ovation=True), fake_coord)

        # On-demand HD URL derivation (Issue #6)
        self.assertEqual(
            views_m._derive_hd_media_url(
                "sun_corona",
                "https://xras.ru/database/preview/sun_images/2026/aia171/202612/20261201_162646_aia171.webp",
            ),
            "https://xras.ru/database/sun_images/2026/aia171/202612/20261201_162646_aia171.jpg",
        )
        self.assertEqual(
            views_m._derive_hd_media_url(
                "sun_hmi",
                "https://xras.ru/database/preview/sun_images/2026/hmiigr/202612/20261201_155238_hmiigr.webp",
            ),
            "https://xras.ru/database/sun_images/2026/hmiigr/202612/20261201_155238_hmiigr.jpg",
        )
        self.assertEqual(
            views_m._derive_hd_media_url(
                "aurora_map",
                "https://xras.ru/database/preview/aurora/2026/12/01/N/20261201_1745_aurora.webp",
            ),
            "https://xras.ru/database/aurora/2026/12/01/N/20261201_1745_aurora.png",
        )

    def test_sensor_and_binary_sensor_platform_import_and_key_coverage(self) -> None:
        # Ensure sensor.py and binary_sensor.py never reference missing HA UnitOfSpeed attributes
        sensor_src = (COMP_DIR / "sensor.py").read_text(encoding="utf-8")
        self.assertNotIn("UnitOfSpeed", sensor_src)
        self.assertNotIn("KILOMETERS_PER_SECOND", sensor_src)

        strings = json.loads((COMP_DIR / "strings.json").read_text(encoding="utf-8"))
        icons = json.loads((COMP_DIR / "icons.json").read_text(encoding="utf-8"))
        s_trans = set(strings["entity"]["sensor"].keys())
        s_icons = set(icons["entity"]["sensor"].keys())
        self.assertEqual(s_trans, s_icons, f"Sensor translation vs icon mismatch: {s_trans ^ s_icons}")

        b_trans = set(strings["entity"]["binary_sensor"].keys())
        b_icons = set(icons["entity"]["binary_sensor"].keys())
        self.assertEqual(b_trans, b_icons, f"Binary sensor translation vs icon mismatch: {b_trans ^ b_icons}")

    def test_hacs_json_zip_release(self) -> None:
        hacs = json.loads((ROOT_DIR / "hacs.json").read_text(encoding="utf-8"))
        self.assertTrue(hacs.get("zip_release"))
        self.assertEqual(hacs.get("filename"), "xras_space_weather.zip")
        self.assertNotIn("persistent_directory", hacs)

    def test_translations_100_percent_parity(self) -> None:
        strings = json.loads((COMP_DIR / "strings.json").read_text(encoding="utf-8"))
        en = json.loads((COMP_DIR / "translations" / "en.json").read_text(encoding="utf-8"))
        ru = json.loads((COMP_DIR / "translations" / "ru.json").read_text(encoding="utf-8"))
        k_s = _flatten_keys(strings)
        k_en = _flatten_keys(en)
        k_ru = _flatten_keys(ru)
        self.assertEqual(k_s, k_en, f"strings vs en mismatch: {k_s ^ k_en}")
        self.assertEqual(k_s, k_ru, f"strings vs ru mismatch: {k_s ^ k_ru}")
        self.assertGreaterEqual(len(k_s), 55)
        for full_k in k_s:
            for seg in full_k.split("."):
                self.assertEqual(seg, seg.lower(), f"Hassfest requires lowercase translation key: {full_k}")

    def test_icons_json_and_brand_hygiene_no_exif(self) -> None:
        icons = json.loads((COMP_DIR / "icons.json").read_text(encoding="utf-8"))
        raw_icons = json.dumps(icons)
        self.assertEqual(raw_icons, raw_icons.lower(), "MDI icon names must be lowercase")
        self.assertNotIn("mdi:sun-alert", raw_icons)
        self.assertNotIn("mdi:radiation", raw_icons)
        self.assertIn("mdi:weather-sunny-alert", raw_icons)

        # Strict brand/ rule: no root icon.png, no logo.png duplicate, no EXIF/XMP chunks
        self.assertFalse((COMP_DIR / "icon.png").exists())
        self.assertFalse((COMP_DIR / "brand" / "logo.png").exists())
        for fname, expected_w in (("icon.png", 256), ("icon@2x.png", 512)):
            p = COMP_DIR / "brand" / fname
            self.assertTrue(p.is_file(), f"Missing {fname}")
            raw = p.read_bytes()
            self.assertEqual(raw[:8], b"\x89PNG\r\n\x1a\n")
            w, h = struct.unpack(">II", raw[16:24])
            self.assertEqual((w, h), (expected_w, expected_w))
            i = 8
            forbidden = {b"eXIf", b"tEXt", b"zTXt", b"iTXt"}
            while i < len(raw):
                ln = struct.unpack(">I", raw[i : i + 4])[0]
                ctype = raw[i + 4 : i + 8]
                self.assertNotIn(ctype, forbidden, f"Metadata chunk {ctype!r} found in {fname}")
                i += 12 + ln

    def test_frontend_bundle_and_security_invariants(self) -> None:
        js_path = COMP_DIR / "frontend" / "space-weather-cards.js"
        self.assertTrue(js_path.is_file())
        js_code = js_path.read_text(encoding="utf-8")
        self.assertNotIn("visionos", js_code.lower())
        self.assertNotIn("origami", js_code.lower())
        self.assertNotIn("console.", js_code)
        self.assertIn(const_mod.FRONTEND_CARD_VERSION, js_code)
        self.assertNotIn(".slice(0, 14)", js_code)
        self.assertIn("extract27DayBars", js_code)
        self.assertIn(".slice(0, 27)", js_code)
        self.assertIn("adoptedStyleSheets", js_code)
        self.assertIn("dialog-space-weather-media", js_code)

        # Verify 100% key parity across all 9 frontend I18N language packs
        import re as _re

        i18n_block = js_code[js_code.index("const I18N = {") : js_code.index("function resolveLang")]
        lang_headers = list(_re.finditer(r'\n  (?:"([a-zA-Z-]+)"|([a-z]+)):\s*\{', i18n_block))
        self.assertEqual(len(lang_headers), 9)
        key_sets: dict[str, set[str]] = {}
        for idx, m in enumerate(lang_headers):
            lg = m.group(1) or m.group(2)
            start = m.end()
            end = lang_headers[idx + 1].start() if idx + 1 < len(lang_headers) else len(i18n_block)
            chunk = i18n_block[start:end]
            key_sets[lg] = set(_re.findall(r"\n    ([a-zA-Z0-9_]+):", chunk))
        base_keys = key_sets["en"]
        self.assertGreaterEqual(len(base_keys), 88)
        for lg, ks in key_sets.items():
            self.assertEqual(ks, base_keys, f"Frontend I18N key mismatch in {lg}: {ks ^ base_keys}")
        for tag in (
            "space-weather-card",
            "space-weather-storms-card",
            "space-weather-solar-card",
            "space-weather-aurora-card",
            "space-weather-badge",
        ):
            self.assertIn(tag, js_code)

        for mp4 in ("normal.mp4", "g1.mp4", "g2.mp4", "g3.mp4", "g4.mp4", "g5.mp4"):
            self.assertTrue((COMP_DIR / "frontend" / "media" / mp4).is_file())

        views_src = (COMP_DIR / "views.py").read_text(encoding="utf-8")
        self.assertNotIn("requires_auth = False", views_src)
        for py_file in COMP_DIR.glob("*.py"):
            src = py_file.read_text(encoding="utf-8")
            self.assertNotIn("/config/www", src)

    def test_yaml_files_if_pyyaml_installed(self) -> None:
        try:
            import yaml  # type: ignore[import-untyped]
        except ImportError:
            return

        class _HALoader(yaml.SafeLoader):
            pass

        _HALoader.add_constructor("!input", lambda loader, node: loader.construct_scalar(node))

        yaml_paths = (
            [COMP_DIR / "services.yaml"]
            + list((ROOT_DIR / "blueprints").rglob("*.yaml"))
            + list((ROOT_DIR / "examples").rglob("*.yaml"))
            + list((ROOT_DIR / ".github" / "workflows").rglob("*.yml"))
        )
        for yp in yaml_paths:
            with yp.open(encoding="utf-8") as fp:
                parsed = yaml.load(fp, Loader=_HALoader)
            self.assertIsNotNone(parsed, f"Empty YAML in {yp}")

    def test_blueprints_source_url_and_jinja2_templates(self) -> None:
        try:
            import yaml  # type: ignore[import-untyped]
        except ImportError:
            return

        class _HALoader(yaml.SafeLoader):
            pass

        _HALoader.add_constructor("!input", lambda loader, node: loader.construct_scalar(node))

        blueprint_files = sorted((ROOT_DIR / "blueprints").rglob("*.yaml"))
        self.assertEqual(len(blueprint_files), 6)
        base_url = "https://github.com/Eugen417/HA_xras_space_weather/blob/main/"

        for bp_file in blueprint_files:
            rel_path = bp_file.relative_to(ROOT_DIR).as_posix()
            raw_text = bp_file.read_text(encoding="utf-8")
            self.assertNotIn("is truthy", raw_text, f"Forbidden non-HA Jinja2 test in {rel_path}")
            parsed = yaml.load(raw_text, Loader=_HALoader)
            bp_meta = parsed.get("blueprint", {})
            self.assertEqual(
                bp_meta.get("source_url"),
                f"{base_url}{rel_path}",
                f"Invalid or missing source_url in {rel_path}",
            )

        try:
            import jinja2  # type: ignore[import-untyped]
        except ImportError:
            return

        env = jinja2.Environment()
        env.filters["from_json"] = lambda s: json.loads(s) if isinstance(s, str) else s
        env.filters["to_json"] = lambda obj: json.dumps(obj)
        env.filters["iif"] = lambda cond, t="", f="": t if cond else f
        env.filters["slugify"] = lambda s: str(s).lower().replace(" ", "_")

        def _walk_templates(node: object, path_label: str) -> None:
            if isinstance(node, str) and ("{{" in node or "{%" in node):
                try:
                    env.from_string(node)
                except jinja2.TemplateError as err:
                    self.fail(f"Jinja2 syntax/test error in {path_label}: {err}\nTemplate: {node}")
            elif isinstance(node, dict):
                for k, v in node.items():
                    _walk_templates(v, f"{path_label}.{k}")
            elif isinstance(node, list):
                for idx, item in enumerate(node):
                    _walk_templates(item, f"{path_label}[{idx}]")

        for yp in blueprint_files + sorted((ROOT_DIR / "examples").rglob("*.yaml")):
            rel = yp.relative_to(ROOT_DIR).as_posix()
            parsed_doc = yaml.load(yp.read_text(encoding="utf-8"), Loader=_HALoader)
            _walk_templates(parsed_doc, rel)

        strict_env = jinja2.Environment(undefined=jinja2.StrictUndefined)
        strict_env.filters["from_json"] = lambda s: json.loads(s) if isinstance(s, str) else s

        # Live runtime render simulation (manual UI run vs trigger vs callback button) + keyboard schemas
        for name in (
            "space_weather_telegram_alerts.yaml",
            "space_weather_telegram_alerts_en.yaml",
            "space_weather_vk_alerts.yaml",
            "space_weather_vk_alerts_en.yaml",
        ):
            bp_doc = yaml.load(
                (ROOT_DIR / "blueprints" / "automation" / "Eugen417" / name).read_text(encoding="utf-8"),
                Loader=_HALoader,
            )
            top_vars = bp_doc["variables"]
            if "telegram" in name:
                tg_kb = top_vars["tg_kb"]
                self.assertIsInstance(tg_kb, list)
                for row in tg_kb:
                    self.assertIsInstance(row, list)
                    for btn in row:
                        self.assertIsInstance(btn, list)
                        self.assertEqual(len(btn), 2, f"Telegram button must be [label, data] pair in {name}")
                        self.assertTrue(all(isinstance(x, str) and x for x in btn))
            else:
                vk_kb = top_vars["vk_kb"]
                self.assertIsInstance(vk_kb, dict, f"VK keyboard must be dict in {name}")
                self.assertIs(vk_kb.get("inline"), True)
                self.assertIsInstance(vk_kb.get("buttons"), list)
                for row in vk_kb["buttons"]:
                    self.assertIsInstance(row, list)
                    for btn in row:
                        self.assertIsInstance(btn, dict)
                        act = btn.get("action")
                        self.assertIsInstance(act, dict)
                        self.assertEqual(act.get("type"), "callback")
                        self.assertTrue(isinstance(act.get("label"), str) and act["label"])
                        self.assertIsInstance(act.get("payload"), dict)
                        self.assertIn("cmd", act["payload"])
                        self.assertIn(btn.get("color"), ("primary", "secondary", "positive", "negative"))

            vars_block = bp_doc["actions"][1]["variables"]
            choose_block = bp_doc["actions"][-1]["choose"]
            cb_cond_tpl = bp_doc["conditions"][0]["conditions"][2]["value_template"]

            # 1a. Manual run without `trigger`
            ctx_manual = {
                "brief": {"message": "OK", "sun_corona_url": "http://127.0.0.1:8123/sun.jpg", "aurora_map_url": "http://127.0.0.1:8123/aur.jpg"},
                "notify_entity": "notify.vk",
                "show_snackbar": True,
            }
            trig_id = strict_env.from_string(vars_block["trig_id"]).render(**ctx_manual)
            is_cb = strict_env.from_string(vars_block["is_cb"]).render(**ctx_manual, trig_id=trig_id) == "True"
            prefix = strict_env.from_string(vars_block["prefix"]).render(**ctx_manual, trig_id=trig_id).strip()
            self.assertEqual(trig_id, "")
            self.assertFalse(is_cb)
            self.assertEqual(prefix, "")
            self.assertEqual(strict_env.from_string(cb_cond_tpl).render(**ctx_manual).strip(), "False")

            # 1b. Manual run from HA UI where `trigger = {"platform": None}` (no `id` key!)
            ctx_ha_manual = dict(ctx_manual, trigger={"platform": None})
            trig_id_ha = strict_env.from_string(vars_block["trig_id"]).render(**ctx_ha_manual)
            self.assertEqual(trig_id_ha, "")
            self.assertEqual(strict_env.from_string(cb_cond_tpl).render(**ctx_ha_manual).strip(), "False")

            # 2. Storm trigger run
            ctx_storm = dict(ctx_manual, trigger={"id": "storm"})
            trig_storm = strict_env.from_string(vars_block["trig_id"]).render(**ctx_storm)
            prefix_storm = strict_env.from_string(vars_block["prefix"]).render(**ctx_storm, trig_id=trig_storm).strip()
            self.assertEqual(trig_storm, "storm")
            self.assertIn("🚨", prefix_storm)

            # 3. Callback button run (`sun_corona_url` truthiness check)
            if "telegram" in name:
                cmd = "/sw_en_sun" if "_en" in name else "/sw_sun"
                ctx_cb = {
                    "trigger": {"id": "tg_cb", "event": {"data": {"data": cmd}}},
                    "brief": {"message": "OK", "sun_corona_url": "http://127.0.0.1:8123/sun.jpg"},
                }
                self.assertEqual(strict_env.from_string(cb_cond_tpl).render(**ctx_cb).strip(), "True")
                cond_tpl = choose_block[0]["sequence"][1]["choose"][0]["conditions"][0]["value_template"]
                self.assertEqual(strict_env.from_string(cond_tpl).render(**ctx_cb, cb_cmd=cmd), "True")
            else:
                cmd = "sw_en_sun" if "_en" in name else "sw_sun"
                ctx_cb = {
                    "trigger": {
                        "id": "vk_cb",
                        "event": {"data": {"entity_id": "notify.vk", "payload": json.dumps({"cmd": cmd})}},
                    },
                    "brief": {"message": "OK", "sun_corona_url": "http://127.0.0.1:8123/sun.jpg"},
                    "notify_entity": "notify.vk",
                }
                self.assertEqual(strict_env.from_string(cb_cond_tpl).render(**ctx_cb).strip(), "True")
                cond_tpl = choose_block[0]["conditions"][0]["value_template"]
                self.assertEqual(strict_env.from_string(cond_tpl).render(**ctx_cb, is_cb=True, cb_cmd=cmd), "True")



if __name__ == "__main__":
    unittest.main()



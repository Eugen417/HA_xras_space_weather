"""Comprehensive unit & hygiene test suite for Space Weather IKI RAN v4.0.0."""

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
        self.assertEqual(parser_mod.slugify_location("Териберка"), "teriberka")
        self.assertEqual(parser_mod.slugify_location("Нижний Новгород"), "nizhniy_novgorod")
        self.assertEqual(parser_mod.slugify_location("Красноярск-26 / Дача!"), "krasnoyarsk_26_dacha")
        self.assertEqual(parser_mod.slugify_location("   "), "home")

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

class TestManifestsTranslationsAndHygiene(unittest.TestCase):
    """Validate HA 2026.11+ / HACS Default manifests, i18n parity, brand icons, and security."""

    def test_manifest_hassfest_key_order_and_categories(self) -> None:
        manifest = json.loads((COMP_DIR / "manifest.json").read_text(encoding="utf-8"))
        keys = list(manifest.keys())
        self.assertEqual(keys[:2], ["domain", "name"])
        self.assertEqual(keys[2:], sorted(keys[2:]), "manifest.json keys after domain/name must be alphabetical")
        self.assertEqual(manifest["domain"], "xras_space_weather")
        self.assertEqual(manifest["requirements"], [])
        self.assertEqual(manifest["version"], "4.0.0")
        self.assertTrue(1 <= len(manifest.get("categories", [])) <= 3)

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

    def test_icons_json_and_brand_hygiene_no_exif(self) -> None:
        icons = json.loads((COMP_DIR / "icons.json").read_text(encoding="utf-8"))
        raw_icons = json.dumps(icons)
        self.assertEqual(raw_icons, raw_icons.lower(), "MDI icon names must be lowercase")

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


if __name__ == "__main__":
    unittest.main()


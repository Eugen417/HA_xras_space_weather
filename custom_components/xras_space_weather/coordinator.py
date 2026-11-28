"""DataUpdateCoordinator for Space Weather IKI RAN v4.0.0."""

from __future__ import annotations

import asyncio
from datetime import datetime, timedelta
import logging
from typing import Any
from zoneinfo import ZoneInfo

from homeassistant.core import HomeAssistant
from homeassistant.helpers.aiohttp_client import async_get_clientsession
from homeassistant.helpers.update_coordinator import DataUpdateCoordinator, UpdateFailed
from homeassistant.util import dt as dt_util

from .const import (
    AURORA_HISTORY_LIMIT,
    AURORA_HISTORY_STEP,
    CONF_UPDATE_INTERVAL,
    DOMAIN,
    SOLAR_WIND_HISTORY_LIMIT,
    UPDATE_INTERVAL_MINUTES,
    URL_JSON_BASE,
    URL_OVATION_AURORA,
    USER_AGENT,
    XRAY_HISTORY_LIMIT,
)
from .models import XrasConfigEntry, XrasLocationConfig
from .parser import (
    build_ovation_grid,
    classify_xray_flux,
    compute_solar_elevation,
    interpolate_ovation_aurora,
    is_valid_number,
    parse_kp_and_forecasts,
    parse_xras_active_areas_html,
    parse_xras_aurora_html,
    parse_xras_main_html,
)

_LOGGER = logging.getLogger(__name__)


class XrasDataUpdateCoordinator(DataUpdateCoordinator[dict[str, Any]]):
    """Async coordinator fetching IKI RAN telemetry and global OVATION aurora grid."""

    def __init__(
        self,
        hass: HomeAssistant,
        entry: XrasConfigEntry,
        location: XrasLocationConfig,
    ) -> None:
        """Initialize the Space Weather coordinator."""
        interval_min = int(
            entry.options.get(CONF_UPDATE_INTERVAL, UPDATE_INTERVAL_MINUTES)
        )
        super().__init__(
            hass,
            _LOGGER,
            config_entry=entry,
            name=f"{DOMAIN}_{location.slug}",
            update_interval=timedelta(minutes=interval_min),
        )
        self.location = location
        self.session = async_get_clientsession(hass)
        self.ovation_grid: dict[tuple[int, int], float] = {}

    async def _fetch(self, url: str, *, is_json: bool = True) -> Any:
        """Fetch JSON or HTML resource safely with non-blocking timeout."""
        headers = {"User-Agent": USER_AGENT}
        try:
            async with self.session.get(url, headers=headers, timeout=15) as resp:
                if resp.status != 200:
                    return None
                text = await resp.text()
                if not text or not text.strip():
                    return None
                if is_json:
                    return await resp.json(content_type=None)
                return text
        except Exception as err:  # noqa: BLE001
            _LOGGER.debug("Request to %s failed: %s", url, err)
            return None

    def _local_now(self) -> datetime:
        """Return current datetime in the entry's configured timezone."""
        try:
            return datetime.now(ZoneInfo(self.location.time_zone))
        except Exception:  # noqa: BLE001
            return dt_util.now()

    async def _async_update_data(self) -> dict[str, Any]:
        """Fetch and parse all space weather feeds concurrently."""
        is_ru = self.hass.config.language.startswith("ru")
        xid = self.location.xras_id
        alias = self.location.city_alias

        tasks: dict[str, Any] = {
            "ai": self._fetch(f"{URL_JSON_BASE}/ai_{xid}.json", is_json=True),
            "xray": self._fetch(f"{URL_JSON_BASE}/xray_{xid}.json", is_json=True),
            "kp_3d": self._fetch(f"{URL_JSON_BASE}/kp_{xid}.json", is_json=True),
            "kp_month": self._fetch(f"{URL_JSON_BASE}/kpm_{xid}.json", is_json=True),
            "kpfl": self._fetch(f"{URL_JSON_BASE}/kpfl_{xid}.json", is_json=True),
            "kpf_3d": self._fetch(f"{URL_JSON_BASE}/kpf_{xid}.json", is_json=True),
            "swv": self._fetch(f"{URL_JSON_BASE}/swv_{xid}.json", is_json=True),
            "swbt": self._fetch(f"{URL_JSON_BASE}/swbt_{xid}.json", is_json=True),
            "swbz": self._fetch(f"{URL_JSON_BASE}/swbz_{xid}.json", is_json=True),
            "swt": self._fetch(f"{URL_JSON_BASE}/swt_{xid}.json", is_json=True),
            "swn": self._fetch(f"{URL_JSON_BASE}/swn_{xid}.json", is_json=True),
            "main_html": self._fetch(
                f"https://xras.ru/{'' if is_ru else 'en/'}",
                is_json=False,
            ),
            "active_areas": self._fetch(
                f"https://xras.ru/{'active_areas.html' if is_ru else 'en/active_areas.html'}",
                is_json=False,
            ),
            "aurora_html": self._fetch(
                f"https://xras.ru/{'aurora.html/' if is_ru else 'en/aurora.html/'}{alias}/",
                is_json=False,
            ),
            "ovation": self._fetch(URL_OVATION_AURORA, is_json=True),
        }

        raw_results = await asyncio.gather(*tasks.values(), return_exceptions=True)
        res = {
            k: (None if isinstance(v, Exception) else v)
            for k, v in zip(tasks.keys(), raw_results)
        }

        if res["kp_3d"] is None and res["kpf_3d"] is None and res["main_html"] is None:
            raise UpdateFailed("IKI RAN servers are unreachable")

        if res["ovation"] is not None:
            new_grid = build_ovation_grid(res["ovation"])
            if new_grid:
                self.ovation_grid = new_grid

        parsed: dict[str, Any] = {}
        local_now = self._local_now()
        main_parsed = parse_xras_main_html(res["main_html"] or "", is_ru=is_ru)
        parsed.update(main_parsed)
        parsed.update(
            parse_kp_and_forecasts(
                kp_3d_data=res["kp_3d"],
                kpf_3d_data=res["kpf_3d"],
                kpfl_data=res["kpfl"],
                kp_month_data=res["kp_month"],
                local_now=local_now,
                is_ru=is_ru,
                live_main_kp=main_parsed.get("live_main_kp"),
                main_probs=main_parsed.get("main_storm_probs"),
            )
        )
        return self._enrich_telemetry(parsed, res, alias, local_now)

    def _enrich_telemetry(
        self,
        parsed: dict[str, Any],
        res: dict[str, Any],
        alias: str,
        local_now: datetime,
    ) -> dict[str, Any]:
        """Populate aurora, X-Ray, solar wind, and sunspot metrics."""
        use_south = bool(self.location.latitude is not None and self.location.latitude < 0)
        parsed["aurora_index_latest"] = None
        parsed["aurora_index_north"] = None
        parsed["aurora_index_south"] = None
        parsed["aurora_time"] = ""
        parsed["aurora_history"] = []
        ai_data = res["ai"]
        if isinstance(ai_data, dict) and not ai_data.get("error"):
            ai_rows = ai_data.get("data")
            if isinstance(ai_rows, list) and ai_rows:
                first = ai_rows[0]
                n_ai = is_valid_number(first.get("n_ai", first.get("ai")))
                s_ai = is_valid_number(first.get("s_ai"))
                parsed["aurora_index_north"] = n_ai
                parsed["aurora_index_south"] = s_ai
                parsed["aurora_index_latest"] = s_ai if (use_south and s_ai is not None) else n_ai
                parsed["aurora_time"] = str(first.get("time", ""))
                # Sample every 15 minutes (~96 points) to cover full 24h cleanly
                parsed["aurora_history"] = ai_rows[::AURORA_HISTORY_STEP][:AURORA_HISTORY_LIMIT]

        aurora_prob: float | None = None
        if self.location.latitude is not None and self.location.longitude is not None:
            elev, dark_sky = compute_solar_elevation(
                self.location.latitude,
                self.location.longitude,
            )
            parsed["solar_elevation"] = elev
            parsed["dark_sky"] = dark_sky
            if self.ovation_grid:
                exact_prob = interpolate_ovation_aurora(
                    self.ovation_grid,
                    self.location.latitude,
                    self.location.longitude,
                )
                parsed["aurora_probability_exact"] = exact_prob
                aurora_prob = float(round(exact_prob))
        else:
            parsed["solar_elevation"] = None
            parsed["dark_sky"] = False

        html_prob = parse_xras_aurora_html(
            res["aurora_html"] or "",
            self.location.display_name_ru,
            alias,
        )
        if aurora_prob is None and html_prob is not None:
            aurora_prob = html_prob
        parsed["aurora_probability_local"] = aurora_prob if aurora_prob is not None else 0.0

        parsed["solar_xray_latest"] = None
        parsed["solar_xray_class"] = "—"
        parsed["solar_xray_level"] = "quiet"
        parsed["xray_history"] = []
        xray_data = res["xray"]
        if isinstance(xray_data, dict) and not xray_data.get("error"):
            x_rows = xray_data.get("data")
            if isinstance(x_rows, list) and x_rows:
                cls_str, cls_lvl, flux_val = classify_xray_flux(x_rows[0].get("long"))
                parsed["solar_xray_latest"] = flux_val
                parsed["solar_xray_class"] = cls_str
                parsed["solar_xray_level"] = cls_lvl
                parsed["xray_history"] = x_rows[:XRAY_HISTORY_LIMIT]

        for feed_key, field, target, allow_neg, hist_key in (
            ("swv", "v", "swv_current", False, "swv_history"),
            ("swbt", "bt", "sw_bt", False, "swbt_history"),
            ("swbz", "bz", "sw_bz", True, "swbz_history"),
            ("swt", "t", "sw_temp", False, "swt_history"),
            ("swn", "n", "sw_density", False, "swn_history"),
        ):
            parsed[target] = None
            feed = res[feed_key]
            valid_rows: list[dict[str, Any]] = []
            if isinstance(feed, dict) and not feed.get("error"):
                for item in feed.get("data") or []:
                    if isinstance(item, dict) and is_valid_number(
                        item.get(field), allow_negative=allow_neg
                    ) is not None:
                        valid_rows.append(item)
            if valid_rows:
                parsed[target] = is_valid_number(
                    valid_rows[0].get(field), allow_negative=allow_neg
                )
            parsed[hist_key] = valid_rows[:SOLAR_WIND_HISTORY_LIMIT]

        parsed.update(parse_xras_active_areas_html(res["active_areas"] or ""))
        parsed["updated_at_iso"] = local_now.isoformat()
        return parsed



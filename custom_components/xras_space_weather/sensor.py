"""Sensor platform for Space Weather IKI RAN."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from homeassistant.components.sensor import (
    SensorDeviceClass,
    SensorEntity,
    SensorEntityDescription,
    SensorStateClass,
)
from homeassistant.const import PERCENTAGE, EntityCategory
from homeassistant.core import HomeAssistant
from homeassistant.helpers.device_registry import DeviceEntryType, DeviceInfo
from homeassistant.helpers.entity_platform import AddEntitiesCallback
from homeassistant.helpers.update_coordinator import CoordinatorEntity

from .const import DOMAIN, MEDIA_PROXY_URL_BASE, SOLAR_WIND_ATTR_LIMIT, STORM_LEVEL_OPTIONS
from .coordinator import XrasDataUpdateCoordinator
from .models import XrasConfigEntry, XrasLocationConfig
from .parser import (
    build_display_telemetry_payload,
    format_kp_notation,
    format_solar_wind_temp,
)


@dataclass(frozen=True, kw_only=True)
class XrasSensorDescription(SensorEntityDescription):
    """Describes an XRAS space weather sensor."""

    key: str
    numeric: bool = False


SENSOR_DESCRIPTIONS: tuple[XrasSensorDescription, ...] = (
    XrasSensorDescription(
        key="kp_current",
        translation_key="kp_current",
        native_unit_of_measurement="Kp",
        state_class=SensorStateClass.MEASUREMENT,
        suggested_display_precision=1,
        numeric=True,
    ),
    XrasSensorDescription(
        key="storm_level",
        translation_key="storm_level",
        device_class=SensorDeviceClass.ENUM,
        options=STORM_LEVEL_OPTIONS,
    ),
    XrasSensorDescription(
        key="kp_forecast_today",
        translation_key="kp_forecast_today",
        native_unit_of_measurement="Kp",
        state_class=SensorStateClass.MEASUREMENT,
        suggested_display_precision=1,
        numeric=True,
    ),
    XrasSensorDescription(
        key="kp_forecast_tomorrow",
        translation_key="kp_forecast_tomorrow",
        native_unit_of_measurement="Kp",
        state_class=SensorStateClass.MEASUREMENT,
        suggested_display_precision=1,
        numeric=True,
    ),
    XrasSensorDescription(
        key="kp_max_24h",
        translation_key="kp_max_24h",
        native_unit_of_measurement="Kp",
        state_class=SensorStateClass.MEASUREMENT,
        suggested_display_precision=1,
        numeric=True,
    ),
    XrasSensorDescription(
        key="xras_storm_probability",
        translation_key="xras_storm_probability",
        native_unit_of_measurement=PERCENTAGE,
        state_class=SensorStateClass.MEASUREMENT,
        suggested_display_precision=0,
        numeric=True,
    ),
    XrasSensorDescription(
        key="aurora_probability_local",
        translation_key="aurora_probability_local",
        native_unit_of_measurement=PERCENTAGE,
        state_class=SensorStateClass.MEASUREMENT,
        suggested_display_precision=0,
        numeric=True,
    ),
    XrasSensorDescription(
        key="aurora_index_latest",
        translation_key="aurora_index_latest",
        native_unit_of_measurement="AI",
        state_class=SensorStateClass.MEASUREMENT,
        suggested_display_precision=1,
        numeric=True,
    ),
    XrasSensorDescription(
        key="solar_xray_class",
        translation_key="solar_xray_class",
    ),
    XrasSensorDescription(
        key="solar_xray_latest",
        translation_key="solar_xray_latest",
        native_unit_of_measurement="W/m²",
        state_class=SensorStateClass.MEASUREMENT,
        entity_registry_enabled_default=False,
        numeric=True,
    ),
    XrasSensorDescription(
        key="solar_flare_current_status",
        translation_key="solar_flare_current_status",
    ),
    XrasSensorDescription(
        key="solar_flare_last_info",
        translation_key="solar_flare_last_info",
    ),
    XrasSensorDescription(
        key="swv_current",
        translation_key="swv_current",
        native_unit_of_measurement="km/s",
        state_class=SensorStateClass.MEASUREMENT,
        suggested_display_precision=0,
        numeric=True,
    ),
    XrasSensorDescription(
        key="sw_bz",
        translation_key="sw_bz",
        native_unit_of_measurement="nT",
        state_class=SensorStateClass.MEASUREMENT,
        suggested_display_precision=1,
        numeric=True,
    ),
    XrasSensorDescription(
        key="f10_forecast_today",
        translation_key="f10_forecast_today",
        native_unit_of_measurement="sfu",
        state_class=SensorStateClass.MEASUREMENT,
        suggested_display_precision=0,
        numeric=True,
    ),
    XrasSensorDescription(
        key="sunspots_count",
        translation_key="sunspots_count",
        state_class=SensorStateClass.MEASUREMENT,
        suggested_display_precision=0,
        numeric=True,
    ),
    XrasSensorDescription(
        key="forecast27_max_kp",
        translation_key="forecast27_max_kp",
        native_unit_of_measurement="Kp",
        state_class=SensorStateClass.MEASUREMENT,
        suggested_display_precision=1,
        numeric=True,
    ),
    XrasSensorDescription(
        key="telemetry_hub",
        translation_key="telemetry_hub",
        native_unit_of_measurement="Kp",
        entity_category=EntityCategory.DIAGNOSTIC,
        suggested_display_precision=1,
        numeric=True,
    ),
)


async def async_setup_entry(
    hass: HomeAssistant,
    entry: XrasConfigEntry,
    async_add_entities: AddEntitiesCallback,
) -> None:
    """Set up Space Weather sensors from a config entry."""
    runtime = entry.runtime_data
    async_add_entities(
        XrasSensor(runtime.coordinator, entry, runtime.location, desc)
        for desc in SENSOR_DESCRIPTIONS
    )


class XrasSensor(CoordinatorEntity[XrasDataUpdateCoordinator], SensorEntity):
    """Representation of a Space Weather IKI RAN sensor."""

    _attr_has_entity_name = True
    entity_description: XrasSensorDescription

    def __init__(
        self,
        coordinator: XrasDataUpdateCoordinator,
        entry: XrasConfigEntry,
        location: XrasLocationConfig,
        description: XrasSensorDescription,
    ) -> None:
        """Initialize the Space Weather sensor."""
        super().__init__(coordinator)
        self.entity_description = description
        self._entry = entry
        self._location = location

        is_ru = coordinator.hass.config.language.startswith("ru")
        city = location.display_name(is_ru)
        self._attr_unique_id = f"xras_{location.slug}_{description.key}"
        self._attr_suggested_object_id = f"{location.slug}_{description.key}"
        self.entity_id = f"sensor.{location.slug}_{description.key}"
        self._attr_device_info = DeviceInfo(
            identifiers={(DOMAIN, location.slug)},
            name=f"Космическая погода ({city})" if is_ru else f"Space Weather ({city})",
            manufacturer="ИКИ РАН" if is_ru else "IKI RAN",
            model=f"IKI RAN + OVATION ({city})",
            entry_type=DeviceEntryType.SERVICE,
            configuration_url="https://xras.ru",
        )

    @property
    def native_value(self) -> Any:
        """Return the native value of the sensor."""
        data = self.coordinator.data
        if not data:
            return None
        key = self.entity_description.key
        if key == "xras_storm_probability":
            probs = data.get("xras_storm_prob_today", [100, 0, 0])
            return int(probs[1]) + int(probs[2])
        if key == "sunspots_count":
            return int(data.get("sunspots_total_groups", 0))
        if key == "telemetry_hub":
            val = data.get("kp_current")
        else:
            val = data.get(key)
        if val in (None, "null", "unknown", ""):
            return None
        if self.entity_description.numeric:
            try:
                return float(val)
            except (TypeError, ValueError):
                return None
        return val

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        """Return rich structured attributes for cards, graphs, and blueprints."""
        attrs: dict[str, Any] = {
            "entry_id": self._entry.entry_id,
            "location_mode": self._location.mode,
            "location_name": self._location.display_name_ru,
            "location_name_en": self._location.display_name_en,
            "location_slug": self._location.slug,
            "city_alias": self._location.city_alias,
            "latitude": self._location.latitude,
            "longitude": self._location.longitude,
        }
        data = self.coordinator.data
        if not data:
            return attrs

        attrs["updated_at"] = data.get("updated_at_iso", "")
        key = self.entity_description.key
        media: dict[str, str] = data.get("media_urls") or {}
        p_today = data.get("xras_storm_prob_today", [100, 0, 0])
        p_tmrw = data.get("xras_storm_prob_tomorrow", [100, 0, 0])

        if key == "telemetry_hub":
            attrs.update(
                build_display_telemetry_payload(
                    data,
                    self._location.display_name_ru,
                )
            )
            return attrs

        eid_q = f"?entry_id={self._entry.entry_id}"
        if key == "kp_current":
            attrs.update({
                "kp_notation": format_kp_notation(data.get("kp_current")),
                "storm_level": data.get("storm_level", "calm"),
                "status_text": data.get("kp_status_text", ""),
                "kp_forecast_today": data.get("kp_forecast_today"),
                "kp_forecast_tomorrow": data.get("kp_forecast_tomorrow"),
                "kp_max_24h": data.get("kp_max_24h"),
                "prob_today_list": p_today,
                "prob_tomorrow_list": p_tmrw,
                "history_3d": data.get("kp_3d_array", []),
                "forecast_3d_array": data.get("forecast_3d_array", []),
                "history_month_current": data.get("kp_month_array", []),
                "forecast_month_next": data.get("forecast27_array", []),
            })
        elif key == "xras_storm_probability":
            attrs.update({
                "prob_today_list": p_today,
                "prob_tomorrow_list": p_tmrw,
                "kp_today": data.get("kp_forecast_today"),
                "kp_tomorrow": data.get("kp_forecast_tomorrow"),
                "kp_max_24h": data.get("kp_max_24h"),
                "forecast_3d_array": data.get("forecast_3d_array", []),
            })
        elif key == "aurora_probability_local":
            attrs.update({
                "aurora_prob": self.native_value,
                "aurora_probability_exact": data.get("aurora_probability_exact"),
                "aurora_index": data.get("aurora_index_latest"),
                "solar_elevation": data.get("solar_elevation"),
                "dark_sky": data.get("dark_sky", False),
                "history": data.get("aurora_history", []),
                "aurora_map_proxy": (
                    f"{MEDIA_PROXY_URL_BASE}/aurora_map.webp{eid_q}"
                    if media.get("aurora_map")
                    else ""
                ),
            })
        elif key == "aurora_index_latest":
            attrs.update({
                "time": data.get("aurora_time", ""),
                "aurora_index": self.native_value,
                "north_index": data.get("aurora_index_north"),
                "south_index": data.get("aurora_index_south"),
            })
        elif key in ("solar_xray_class", "solar_flare_current_status", "solar_xray_latest"):
            flares = data.get("flares_list", [])
            attrs.update({
                "xray_flux": data.get("solar_xray_latest"),
                "xray_class": data.get("solar_xray_class", "—"),
                "xray_level": data.get("solar_xray_level", "quiet"),
                "flare_index": data.get("flare_index", "—"),
                "flare_summary": data.get("flare_summary", ""),
                "flares_items": flares,
                "history": data.get("xray_history", []),
                "sun_corona_proxy": (
                    f"{MEDIA_PROXY_URL_BASE}/sun_corona.webp{eid_q}"
                    if media.get("sun_corona")
                    else ""
                ),
                "sun_hmi_proxy": (
                    f"{MEDIA_PROXY_URL_BASE}/sun_hmi.webp{eid_q}"
                    if media.get("sun_hmi")
                    else ""
                ),
            })
        elif key in ("f10_forecast_today", "sunspots_count"):
            spots = data.get("sunspots_list", [])
            attrs.update({
                "f10_today": data.get("f10_forecast_today"),
                "sunspots_total_groups": data.get("sunspots_total_groups", 0),
                "sunspots_total_area": data.get("sunspots_total_area", 0),
                "sunspots_items": spots,
            })
        elif key == "swv_current":
            hist_v = (data.get("swv_history") or [])[:SOLAR_WIND_ATTR_LIMIT]
            hist_n = (data.get("swn_history") or [])[:SOLAR_WIND_ATTR_LIMIT]
            hist_bt = (data.get("swbt_history") or [])[:SOLAR_WIND_ATTR_LIMIT]
            attrs.update({
                "swv_current": data.get("swv_current"),
                "sw_density": data.get("sw_density"),
                "sw_temp": data.get("sw_temp"),
                "sw_temp_formatted": format_solar_wind_temp(data.get("sw_temp")),
                "sw_bt": data.get("sw_bt"),
                "sw_bz": data.get("sw_bz"),
                "history": hist_v,
                "history_density": hist_n,
                "history_bt": hist_bt,
                "enlil_proxy": (
                    f"{MEDIA_PROXY_URL_BASE}/enlil.webp{eid_q}"
                    if media.get("enlil")
                    else ""
                ),
            })
        elif key == "sw_bz":
            hist_bz = (data.get("swbz_history") or [])[:SOLAR_WIND_ATTR_LIMIT]
            hist_bt = (data.get("swbt_history") or [])[:SOLAR_WIND_ATTR_LIMIT]
            attrs.update({
                "sw_bt": data.get("sw_bt"),
                "sw_bz": data.get("sw_bz"),
                "swv_current": data.get("swv_current"),
                "sw_density": data.get("sw_density"),
                "sw_temp_formatted": format_solar_wind_temp(data.get("sw_temp")),
                "history": hist_bz,
                "history_bt": hist_bt,
            })
        elif key == "forecast27_max_kp":
            attrs["forecast_array"] = data.get("forecast27_array", [])
        return attrs



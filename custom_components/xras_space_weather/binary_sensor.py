"""Binary alert sensors for Space Weather IKI RAN."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from homeassistant.components.binary_sensor import (
    BinarySensorDeviceClass,
    BinarySensorEntity,
    BinarySensorEntityDescription,
)
from homeassistant.core import HomeAssistant
from homeassistant.helpers.device_registry import DeviceEntryType, DeviceInfo
from homeassistant.helpers.entity_platform import AddEntitiesCallback
from homeassistant.helpers.update_coordinator import CoordinatorEntity

from .const import (
    CONF_AURORA_PROB_THRESHOLD,
    CONF_FLARE_ALERT_CLASS,
    CONF_STORM_KP_THRESHOLD,
    DEFAULT_AURORA_PROB_THRESHOLD,
    DEFAULT_FLARE_ALERT_CLASS,
    DEFAULT_STORM_KP_THRESHOLD,
    DOMAIN,
)
from .coordinator import XrasDataUpdateCoordinator
from .models import XrasConfigEntry, XrasLocationConfig
from .parser import has_strong_flare, is_valid_number


@dataclass(frozen=True, kw_only=True)
class XrasBinarySensorDescription(BinarySensorEntityDescription):
    """Describes an XRAS binary alert sensor."""

    key: str


BINARY_SENSOR_DESCRIPTIONS: tuple[XrasBinarySensorDescription, ...] = (
    XrasBinarySensorDescription(
        key="magnetic_storm",
        translation_key="magnetic_storm",
        device_class=BinarySensorDeviceClass.SAFETY,
        icon="mdi:magnet-on",
    ),
    XrasBinarySensorDescription(
        key="aurora_watch",
        translation_key="aurora_watch",
        device_class=BinarySensorDeviceClass.LIGHT,
        icon="mdi:aurora",
    ),
    XrasBinarySensorDescription(
        key="strong_solar_flare",
        translation_key="strong_solar_flare",
        device_class=BinarySensorDeviceClass.SAFETY,
        icon="mdi:weather-sunny-alert",
    ),
)


async def async_setup_entry(
    hass: HomeAssistant,
    entry: XrasConfigEntry,
    async_add_entities: AddEntitiesCallback,
) -> None:
    """Set up Space Weather binary alert sensors."""
    runtime = entry.runtime_data
    async_add_entities(
        XrasAlertBinarySensor(runtime.coordinator, entry, runtime.location, desc)
        for desc in BINARY_SENSOR_DESCRIPTIONS
    )


class XrasAlertBinarySensor(
    CoordinatorEntity[XrasDataUpdateCoordinator],
    BinarySensorEntity,
):
    """Binary sensor exposing space weather alerts for automations."""

    _attr_has_entity_name = True
    entity_description: XrasBinarySensorDescription

    def __init__(
        self,
        coordinator: XrasDataUpdateCoordinator,
        entry: XrasConfigEntry,
        location: XrasLocationConfig,
        description: XrasBinarySensorDescription,
    ) -> None:
        """Initialize the binary alert sensor."""
        super().__init__(coordinator)
        self.entity_description = description
        self._entry = entry
        self._location = location
        is_ru = coordinator.hass.config.language.startswith("ru")
        city = location.display_name(is_ru)
        self._attr_unique_id = f"xras_{location.slug}_{description.key}"
        self._attr_suggested_object_id = f"{location.slug}_{description.key}"
        self.entity_id = f"binary_sensor.{location.slug}_{description.key}"
        self._attr_device_info = DeviceInfo(
            identifiers={(DOMAIN, location.slug)},
            name=f"Космическая погода ({city})" if is_ru else f"Space Weather ({city})",
            manufacturer="ИКИ РАН" if is_ru else "IKI RAN",
            model=f"IKI RAN + OVATION ({city})",
            entry_type=DeviceEntryType.SERVICE,
            configuration_url="https://xras.ru",
        )

    @property
    def is_on(self) -> bool | None:
        """Return True when the alert threshold is active."""
        data = self.coordinator.data
        if not data:
            return None
        opts = self._entry.options
        key = self.entity_description.key
        if key == "magnetic_storm":
            thr = float(opts.get(CONF_STORM_KP_THRESHOLD, DEFAULT_STORM_KP_THRESHOLD))
            kp = is_valid_number(data.get("kp_current"), allow_negative=False)
            return bool(kp is not None and kp >= thr)
        if key == "aurora_watch":
            thr = float(opts.get(CONF_AURORA_PROB_THRESHOLD, DEFAULT_AURORA_PROB_THRESHOLD))
            prob = is_valid_number(data.get("aurora_probability_local"), allow_negative=False)
            return bool(prob is not None and prob >= thr)
        if key == "strong_solar_flare":
            min_cls = str(opts.get(CONF_FLARE_ALERT_CLASS, DEFAULT_FLARE_ALERT_CLASS)).upper()
            active, _ = has_strong_flare(data.get("flares_list", []), min_cls)
            return active
        return False

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        """Expose threshold and trigger context."""
        data = self.coordinator.data or {}
        opts = self._entry.options
        key = self.entity_description.key
        attrs: dict[str, Any] = {
            "location_name": self._location.display_name_ru,
            "location_name_en": self._location.display_name_en,
            "location_slug": self._location.slug,
        }
        if key == "magnetic_storm":
            attrs["threshold_kp"] = float(
                opts.get(CONF_STORM_KP_THRESHOLD, DEFAULT_STORM_KP_THRESHOLD)
            )
            attrs["kp_current"] = data.get("kp_current")
            attrs["storm_level"] = data.get("storm_level", "calm")
        elif key == "aurora_watch":
            attrs["threshold_percent"] = int(
                opts.get(CONF_AURORA_PROB_THRESHOLD, DEFAULT_AURORA_PROB_THRESHOLD)
            )
            attrs["aurora_probability"] = data.get("aurora_probability_local")
            attrs["dark_sky"] = data.get("dark_sky", False)
        elif key == "strong_solar_flare":
            min_cls = str(opts.get(CONF_FLARE_ALERT_CLASS, DEFAULT_FLARE_ALERT_CLASS)).upper()
            _, matched = has_strong_flare(data.get("flares_list", []), min_cls)
            attrs["min_class"] = min_cls
            attrs["matched_flare"] = matched
        return attrs

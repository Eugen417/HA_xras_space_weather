"""Config flow and OptionsFlow for Space Weather IKI RAN v4.0.0."""

from __future__ import annotations

from datetime import datetime
import logging
from typing import Any
from zoneinfo import ZoneInfo

import voluptuous as vol

from homeassistant.config_entries import (
    ConfigEntry,
    ConfigFlow,
    ConfigFlowResult,
    OptionsFlowWithReload,
)
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.aiohttp_client import async_get_clientsession
from homeassistant.helpers.selector import (
    LocationSelector,
    LocationSelectorConfig,
    NumberSelector,
    NumberSelectorConfig,
    NumberSelectorMode,
    SelectOptionDict,
    SelectSelector,
    SelectSelectorConfig,
    SelectSelectorMode,
    TextSelector,
)

from .const import (
    CITIES,
    CONF_AURORA_PROB_THRESHOLD,
    CONF_CITY_ID,
    CONF_CUSTOM_NAME,
    CONF_FLARE_ALERT_CLASS,
    CONF_LOCATION,
    CONF_LOCATION_MODE,
    CONF_STORM_KP_THRESHOLD,
    CONF_UPDATE_INTERVAL,
    DEFAULT_AURORA_PROB_THRESHOLD,
    DEFAULT_FLARE_ALERT_CLASS,
    DEFAULT_STORM_KP_THRESHOLD,
    DOMAIN,
    FLARE_CLASSES,
    LOCATION_MODE_CUSTOM,
    LOCATION_MODE_HA_HOME,
    LOCATION_MODE_XRAS_CITY,
    MAX_UPDATE_INTERVAL_MINUTES,
    MIN_UPDATE_INTERVAL_MINUTES,
    UPDATE_INTERVAL_MINUTES,
    URL_JSON_BASE,
    USER_AGENT,
    XRAS_REFERENCE_NODES,
)
from .models import XrasLocationConfig
from .parser import english_city_title, resolve_nearest_xras_node, slugify_location

_LOGGER = logging.getLogger(__name__)


def _tz_offset_hours(tz_name: str) -> float | None:
    """Compute UTC offset hours for a timezone name."""
    try:
        offset = datetime.now(ZoneInfo(tz_name)).utcoffset()
        if offset is not None:
            return offset.total_seconds() / 3600.0
    except Exception:  # noqa: BLE001
        pass
    return None


def _deduplicate_slug(hass: HomeAssistant, entry: ConfigEntry, candidate: str) -> str:
    """Prevent entity_id/unique_id collisions if two entries target the same city."""
    for other in hass.config_entries.async_entries(DOMAIN):
        if other.entry_id == entry.entry_id:
            break
        other_slug = str(other.data.get("slug") or other.data.get(CONF_CITY_ID) or "")
        if other_slug == candidate:
            return f"{candidate}_{entry.entry_id[-4:].lower()}"
    return candidate


def resolve_entry_location(hass: HomeAssistant, entry: ConfigEntry) -> XrasLocationConfig:
    """Resolve XrasLocationConfig from ConfigEntry data + options."""
    merged: dict[str, Any] = {**entry.data, **entry.options}
    mode = str(merged.get(CONF_LOCATION_MODE, LOCATION_MODE_XRAS_CITY))
    tz_name = str(merged.get("time_zone") or hass.config.time_zone or "Europe/Moscow")
    tz_off = _tz_offset_hours(tz_name)

    loc_dict = merged.get(CONF_LOCATION)
    opt_lat: float | None = None
    opt_lon: float | None = None
    if isinstance(loc_dict, dict) and "latitude" in loc_dict and "longitude" in loc_dict:
        try:
            opt_lat, opt_lon = float(loc_dict["latitude"]), float(loc_dict["longitude"])
        except (TypeError, ValueError):
            opt_lat = opt_lon = None
    elif "latitude" in merged and "longitude" in merged:
        try:
            opt_lat, opt_lon = float(merged["latitude"]), float(merged["longitude"])
        except (TypeError, ValueError):
            opt_lat = opt_lon = None

    custom_name = str(merged.get(CONF_CUSTOM_NAME) or "").strip()

    if mode in (LOCATION_MODE_HA_HOME, LOCATION_MODE_CUSTOM):
        lat = opt_lat if opt_lat is not None else float(hass.config.latitude)
        lon = opt_lon if opt_lon is not None else float(hass.config.longitude)
        city_alias = resolve_nearest_xras_node(lat, lon, tz_off)
        fallback_name = (
            hass.config.location_name
            if mode == LOCATION_MODE_HA_HOME
            else CITIES[city_alias]["name"]
        )
        base_name = custom_name or fallback_name or CITIES[city_alias]["name"]
        raw_slug = slugify_location(str(entry.data.get("slug") or base_name))
        slug = _deduplicate_slug(hass, entry, raw_slug)
        return XrasLocationConfig(
            mode=mode,
            slug=slug,
            city_alias=city_alias,
            xras_id=CITIES[city_alias]["id"],
            display_name_ru=base_name,
            display_name_en=english_city_title(city_alias, base_name),
            latitude=lat,
            longitude=lon,
            time_zone=tz_name,
        )

    city_alias = str(merged.get(CONF_CITY_ID, "moscow"))
    if city_alias not in CITIES:
        city_alias = "moscow"
    ref_coords = XRAS_REFERENCE_NODES.get(city_alias)
    lat = opt_lat if opt_lat is not None else (ref_coords[0] if ref_coords else None)
    lon = opt_lon if opt_lon is not None else (ref_coords[1] if ref_coords else None)
    disp_ru = custom_name or CITIES[city_alias]["name"]
    raw_slug = str(entry.data.get("slug") or city_alias)
    slug = _deduplicate_slug(hass, entry, raw_slug)
    return XrasLocationConfig(
        mode=LOCATION_MODE_XRAS_CITY,
        slug=slug,
        city_alias=city_alias,
        xras_id=CITIES[city_alias]["id"],
        display_name_ru=disp_ru,
        display_name_en=english_city_title(city_alias, custom_name),
        latitude=lat,
        longitude=lon,
        time_zone=tz_name,
    )


async def _async_validate_xras_node(hass: HomeAssistant, city_alias: str) -> None:
    """Verify connectivity to IKI RAN JSON feed before creating an entry."""
    xras_id = CITIES[city_alias]["id"]
    test_url = f"{URL_JSON_BASE}/kp_{xras_id}.json"
    session = async_get_clientsession(hass)
    try:
        async with session.get(
            test_url,
            headers={"User-Agent": USER_AGENT},
            timeout=12,
        ) as resp:
            if resp.status != 200:
                raise ValueError("cannot_connect")
            await resp.json(content_type=None)
    except Exception as err:
        _LOGGER.error("Connection test to IKI RAN failed (%s): %s", test_url, err)
        raise ValueError("cannot_connect") from err


class XrasConfigFlow(ConfigFlow, domain=DOMAIN):
    """Handle a config flow for Space Weather IKI RAN."""

    VERSION = 2

    @staticmethod
    @callback
    def async_get_options_flow(config_entry: ConfigEntry) -> XrasOptionsFlow:
        """Return the options flow handler."""
        return XrasOptionsFlow()

    def _entry_title(self, label: str) -> str:
        is_ru = self.hass.config.language.startswith("ru")
        return f"Космическая погода: {label}" if is_ru else f"Space Weather: {label}"

    async def async_step_user(
        self,
        user_input: dict[str, Any] | None = None,
    ) -> ConfigFlowResult:
        """Choose location resolution mode."""
        if user_input is not None:
            mode = user_input[CONF_LOCATION_MODE]
            if mode == LOCATION_MODE_HA_HOME:
                return await self.async_step_ha_home()
            if mode == LOCATION_MODE_CUSTOM:
                return await self.async_step_custom()
            return await self.async_step_xras_city()

        schema = vol.Schema(
            {
                vol.Required(CONF_LOCATION_MODE, default=LOCATION_MODE_HA_HOME): SelectSelector(
                    SelectSelectorConfig(
                        options=[
                            LOCATION_MODE_HA_HOME,
                            LOCATION_MODE_CUSTOM,
                            LOCATION_MODE_XRAS_CITY,
                        ],
                        translation_key="location_mode",
                        mode=SelectSelectorMode.LIST,
                    )
                )
            }
        )
        return self.async_show_form(step_id="user", data_schema=schema)

    async def async_step_ha_home(
        self,
        user_input: dict[str, Any] | None = None,
    ) -> ConfigFlowResult:
        """Configure using Home Assistant's built-in home coordinates."""
        errors: dict[str, str] = {}
        default_name = self.hass.config.location_name or "Home"
        if user_input is not None:
            lat = float(self.hass.config.latitude)
            lon = float(self.hass.config.longitude)
            tz_off = _tz_offset_hours(self.hass.config.time_zone or "Europe/Moscow")
            nearest = resolve_nearest_xras_node(lat, lon, tz_off)
            try:
                await _async_validate_xras_node(self.hass, nearest)
            except ValueError:
                errors["base"] = "cannot_connect"
            else:
                name = str(user_input.get(CONF_CUSTOM_NAME) or default_name).strip()
                slug = slugify_location(name)
                await self.async_set_unique_id(f"ha_home_{round(lat, 2)}_{round(lon, 2)}")
                self._abort_if_unique_id_configured()
                return self.async_create_entry(
                    title=self._entry_title(name),
                    data={
                        CONF_LOCATION_MODE: LOCATION_MODE_HA_HOME,
                        CONF_CUSTOM_NAME: name,
                        CONF_CITY_ID: nearest,
                        CONF_LOCATION: {"latitude": lat, "longitude": lon},
                        "slug": slug,
                        "time_zone": self.hass.config.time_zone,
                    },
                )

        schema = vol.Schema(
            {vol.Required(CONF_CUSTOM_NAME, default=default_name): TextSelector()}
        )
        return self.async_show_form(step_id="ha_home", data_schema=schema, errors=errors)

    async def async_step_custom(
        self,
        user_input: dict[str, Any] | None = None,
    ) -> ConfigFlowResult:
        """Configure any arbitrary town, village, or map coordinates."""
        errors: dict[str, str] = {}
        if user_input is not None:
            loc = user_input.get(CONF_LOCATION) or {}
            try:
                lat = float(loc["latitude"])
                lon = float(loc["longitude"])
            except (KeyError, TypeError, ValueError):
                errors["base"] = "invalid_coordinates"
            else:
                tz_off = _tz_offset_hours(self.hass.config.time_zone or "Europe/Moscow")
                nearest = resolve_nearest_xras_node(lat, lon, tz_off)
                try:
                    await _async_validate_xras_node(self.hass, nearest)
                except ValueError:
                    errors["base"] = "cannot_connect"
                else:
                    name = str(user_input[CONF_CUSTOM_NAME]).strip()
                    slug = slugify_location(name)
                    await self.async_set_unique_id(
                        f"custom_{slug}_{round(lat, 2)}_{round(lon, 2)}"
                    )
                    self._abort_if_unique_id_configured()
                    return self.async_create_entry(
                        title=self._entry_title(name),
                        data={
                            CONF_LOCATION_MODE: LOCATION_MODE_CUSTOM,
                            CONF_CUSTOM_NAME: name,
                            CONF_CITY_ID: nearest,
                            CONF_LOCATION: {"latitude": lat, "longitude": lon},
                            "slug": slug,
                            "time_zone": self.hass.config.time_zone,
                        },
                    )

        schema = vol.Schema(
            {
                vol.Required(
                    CONF_CUSTOM_NAME,
                    default=self.hass.config.location_name or "",
                ): TextSelector(),
                vol.Required(
                    CONF_LOCATION,
                    default={
                        "latitude": self.hass.config.latitude,
                        "longitude": self.hass.config.longitude,
                    },
                ): LocationSelector(LocationSelectorConfig(radius=False)),
            }
        )
        return self.async_show_form(step_id="custom", data_schema=schema, errors=errors)

    async def async_step_xras_city(
        self,
        user_input: dict[str, Any] | None = None,
    ) -> ConfigFlowResult:
        """Configure from the 399-city IKI RAN reference directory."""
        errors: dict[str, str] = {}
        is_ru = self.hass.config.language.startswith("ru")

        if user_input is not None:
            city_alias = str(user_input[CONF_CITY_ID])
            try:
                await _async_validate_xras_node(self.hass, city_alias)
            except ValueError:
                errors["base"] = "cannot_connect"
            else:
                await self.async_set_unique_id(city_alias)
                self._abort_if_unique_id_configured()
                custom = str(user_input.get(CONF_CUSTOM_NAME) or "").strip()
                city_label = custom or (
                    CITIES[city_alias]["name"]
                    if is_ru
                    else english_city_title(city_alias)
                )
                data: dict[str, Any] = {
                    CONF_LOCATION_MODE: LOCATION_MODE_XRAS_CITY,
                    CONF_CITY_ID: city_alias,
                    "slug": city_alias,
                }
                if custom:
                    data[CONF_CUSTOM_NAME] = custom
                return self.async_create_entry(
                    title=self._entry_title(city_label),
                    data=data,
                )

        city_opts = sorted(
            (
                SelectOptionDict(
                    value=k,
                    label=v["name"] if is_ru else english_city_title(k),
                )
                for k, v in CITIES.items()
            ),
            key=lambda item: item["label"],
        )
        schema = vol.Schema(
            {
                vol.Required(CONF_CITY_ID, default="moscow"): SelectSelector(
                    SelectSelectorConfig(
                        options=city_opts,
                        mode=SelectSelectorMode.DROPDOWN,
                    )
                ),
                vol.Optional(CONF_CUSTOM_NAME, default=""): TextSelector(),
            }
        )
        return self.async_show_form(step_id="xras_city", data_schema=schema, errors=errors)


class XrasOptionsFlow(OptionsFlowWithReload):
    """Handle Space Weather runtime options."""

    async def async_step_init(
        self,
        user_input: dict[str, Any] | None = None,
    ) -> ConfigFlowResult:
        """Manage custom name, coordinates, polling interval, and alert thresholds."""
        if user_input is not None:
            return self.async_create_entry(data=user_input)

        loc_resolved = resolve_entry_location(self.hass, self.config_entry)
        opts = self.config_entry.options
        default_loc = {
            "latitude": (
                loc_resolved.latitude
                if loc_resolved.latitude is not None
                else float(self.hass.config.latitude)
            ),
            "longitude": (
                loc_resolved.longitude
                if loc_resolved.longitude is not None
                else float(self.hass.config.longitude)
            ),
        }

        schema = vol.Schema(
            {
                vol.Optional(
                    CONF_CUSTOM_NAME,
                    default=opts.get(
                        CONF_CUSTOM_NAME,
                        self.config_entry.data.get(CONF_CUSTOM_NAME, ""),
                    ),
                ): TextSelector(),
                vol.Optional(
                    CONF_LOCATION,
                    default=opts.get(CONF_LOCATION, default_loc),
                ): LocationSelector(LocationSelectorConfig(radius=False)),
                vol.Required(
                    CONF_UPDATE_INTERVAL,
                    default=int(opts.get(CONF_UPDATE_INTERVAL, UPDATE_INTERVAL_MINUTES)),
                ): NumberSelector(
                    NumberSelectorConfig(
                        min=MIN_UPDATE_INTERVAL_MINUTES,
                        max=MAX_UPDATE_INTERVAL_MINUTES,
                        step=5,
                        mode=NumberSelectorMode.SLIDER,
                    )
                ),
                vol.Required(
                    CONF_STORM_KP_THRESHOLD,
                    default=float(
                        opts.get(CONF_STORM_KP_THRESHOLD, DEFAULT_STORM_KP_THRESHOLD)
                    ),
                ): NumberSelector(
                    NumberSelectorConfig(
                        min=4.0,
                        max=9.0,
                        step=0.5,
                        mode=NumberSelectorMode.SLIDER,
                    )
                ),
                vol.Required(
                    CONF_AURORA_PROB_THRESHOLD,
                    default=int(
                        opts.get(CONF_AURORA_PROB_THRESHOLD, DEFAULT_AURORA_PROB_THRESHOLD)
                    ),
                ): NumberSelector(
                    NumberSelectorConfig(
                        min=5,
                        max=90,
                        step=5,
                        mode=NumberSelectorMode.SLIDER,
                    )
                ),
                vol.Required(
                    CONF_FLARE_ALERT_CLASS,
                    default=str(
                        opts.get(CONF_FLARE_ALERT_CLASS, DEFAULT_FLARE_ALERT_CLASS)
                    ).lower(),
                ): SelectSelector(
                    SelectSelectorConfig(
                        options=list(FLARE_CLASSES),
                        translation_key="flare_alert_class",
                        mode=SelectSelectorMode.DROPDOWN,
                    )
                ),
            }
        )
        return self.async_show_form(step_id="init", data_schema=schema)




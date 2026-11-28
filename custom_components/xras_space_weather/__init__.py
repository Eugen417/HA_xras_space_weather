"""The Space Weather IKI RAN integration for Home Assistant."""

from __future__ import annotations

import logging
from pathlib import Path

from homeassistant.components.frontend import add_extra_js_url
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers import config_validation as cv, entity_registry as er

from .config_flow import resolve_entry_location
from .const import (
    CONF_CITY_ID,
    CONF_LOCATION_MODE,
    DOMAIN,
    FRONTEND_CARD_VERSION,
    FRONTEND_JS_URL,
    FRONTEND_STATIC_URL_BASE,
    LEGACY_STATIC_URL_BASE,
    LOCATION_MODE_XRAS_CITY,
    PLATFORMS,
)
from .coordinator import XrasDataUpdateCoordinator
from .models import XrasConfigEntry, XrasRuntimeData
from .services import async_register_services, async_unregister_services
from .views import XrasAuroraPointView, XrasMediaProxyView

_LOGGER = logging.getLogger(__name__)
CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)


async def async_migrate_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Migrate legacy v1 config entries to v2 seamlessly."""
    if entry.version < 2:
        city_alias = str(entry.data.get(CONF_CITY_ID, "moscow"))
        new_data = {
            **entry.data,
            CONF_LOCATION_MODE: LOCATION_MODE_XRAS_CITY,
            CONF_CITY_ID: city_alias,
            "slug": city_alias,
        }
        hass.config_entries.async_update_entry(entry, data=new_data, version=2)
        _LOGGER.info("Migrated Space Weather entry %s to version 2", entry.entry_id)
    return True


async def _async_cleanup_legacy_lovelace_resource(hass: HomeAssistant) -> None:
    """Remove obsolete v3 `/api/xras_sw_static/space-weather-card.js` resource if present."""
    try:
        lovelace = hass.data.get("lovelace")
        resources = getattr(lovelace, "resources", None)
        if resources is None:
            return
        if not resources.loaded:
            await resources.async_load()
        for item in list(resources.async_items()):
            url = str(item.get("url", ""))
            if "space-weather-card.js" in url and "space-weather-cards.js" not in url:
                await resources.async_delete_item(item["id"])
    except Exception as err:  # noqa: BLE001
        _LOGGER.debug("Skipping legacy Lovelace resource cleanup: %s", err)


async def _async_register_frontend(
    hass: HomeAssistant,
    domain_data: dict[str, object],
) -> None:
    """Register bundled Space Weather Lovelace cards and video backgrounds safely."""
    if domain_data.get("frontend_registered"):
        return
    frontend_dir = Path(__file__).parent / "frontend"
    media_dir = frontend_dir / "media"
    if not (frontend_dir / "space-weather-cards.js").is_file():
        _LOGGER.warning("Bundled frontend bundle space-weather-cards.js not found")
        return

    paths = [
        StaticPathConfig(
            FRONTEND_STATIC_URL_BASE,
            str(frontend_dir),
            cache_headers=False,
        )
    ]
    if media_dir.is_dir():
        paths.append(
            StaticPathConfig(
                LEGACY_STATIC_URL_BASE,
                str(media_dir),
                cache_headers=False,
            )
        )
    try:
        await hass.http.async_register_static_paths(paths)
        add_extra_js_url(hass, f"{FRONTEND_JS_URL}?v={FRONTEND_CARD_VERSION}")
        domain_data["frontend_registered"] = True
        hass.async_create_task(_async_cleanup_legacy_lovelace_resource(hass))
    except Exception as err:  # noqa: BLE001
        _LOGGER.warning("Could not register Space Weather frontend bundle: %s", err)


def _async_cleanup_legacy_entities(hass: HomeAssistant, entry: XrasConfigEntry) -> None:
    """Remove retired v3 duplicate `_xray_current` entities so no unavailable ghosts remain."""
    ent_reg = er.async_get(hass)
    for ent in list(er.async_entries_for_config_entry(ent_reg, entry.entry_id)):
        if ent.unique_id and ent.unique_id.endswith("_xray_current"):
            ent_reg.async_remove(ent.entity_id)


async def async_setup_entry(hass: HomeAssistant, entry: XrasConfigEntry) -> bool:
    """Set up Space Weather IKI RAN from a config entry."""
    _async_cleanup_legacy_entities(hass, entry)
    domain_data = hass.data.setdefault(DOMAIN, {})

    if "media_view" not in domain_data:
        media_view = XrasMediaProxyView()
        hass.http.register_view(media_view)
        domain_data["media_view"] = media_view

    if "aurora_point_view" not in domain_data:
        point_view = XrasAuroraPointView()
        hass.http.register_view(point_view)
        domain_data["aurora_point_view"] = point_view

    await _async_register_frontend(hass, domain_data)

    location = resolve_entry_location(hass, entry)
    coordinator = XrasDataUpdateCoordinator(hass, entry, location)
    await coordinator.async_config_entry_first_refresh()

    runtime = XrasRuntimeData(coordinator=coordinator, location=location)
    entry.runtime_data = runtime
    domain_data.setdefault("runtimes", {})[entry.entry_id] = runtime

    await async_register_services(hass)
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    return True


async def async_unload_entry(hass: HomeAssistant, entry: XrasConfigEntry) -> bool:
    """Unload a Space Weather config entry cleanly."""
    unload_ok = await hass.config_entries.async_unload_platforms(entry, PLATFORMS)
    if not unload_ok:
        return False

    domain_data = hass.data.get(DOMAIN, {})
    runtimes = domain_data.get("runtimes")
    if isinstance(runtimes, dict):
        runtimes.pop(entry.entry_id, None)

    if not runtimes:
        await async_unregister_services(hass)

    return True


"""Service actions for Space Weather IKI RAN."""

from __future__ import annotations

from datetime import timedelta
import logging
from typing import Any

import voluptuous as vol

from homeassistant.components.http.auth import async_sign_path
from homeassistant.core import HomeAssistant, ServiceCall, ServiceResponse, SupportsResponse
from homeassistant.exceptions import HomeAssistantError, ServiceValidationError
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.network import get_url
from homeassistant.util import dt as dt_util

from .const import (
    DOMAIN,
    MEDIA_PROXY_URL_BASE,
    SERVICE_ANNOUNCE_YANDEX,
    SERVICE_GET_BRIEFING,
    SERVICE_REFRESH,
)
from .models import XrasRuntimeData
from .parser import build_space_weather_briefing

_LOGGER = logging.getLogger(__name__)

_BRIEFING_SCHEMA = vol.Schema(
    {
        vol.Optional("entry_id"): cv.string,
        vol.Optional("city_override"): cv.string,
        vol.Optional("language"): vol.In(["auto", "ru", "en"]),
        vol.Optional("include_wind", default=True): cv.boolean,
        vol.Optional("include_signed_media", default=True): cv.boolean,
    }
)

_ANNOUNCE_SCHEMA = vol.Schema(
    {
        vol.Required("media_player_entity_id"): cv.entity_id,
        vol.Optional("entry_id"): cv.string,
        vol.Optional("city_override"): cv.string,
        vol.Optional("volume_level"): vol.All(vol.Coerce(float), vol.Range(min=0.05, max=1.0)),
        vol.Optional("tts_action", default="tts.yandex_station_say"): cv.string,
        vol.Optional("include_wind", default=False): cv.boolean,
    }
)

_REFRESH_SCHEMA = vol.Schema(
    {
        vol.Optional("entry_id"): cv.string,
    }
)


def _resolve_runtime(hass: HomeAssistant, entry_id: str | None) -> tuple[str, XrasRuntimeData]:
    """Resolve target (entry_id, XrasRuntimeData) or raise ServiceValidationError."""
    runtimes: dict[str, XrasRuntimeData] = hass.data.get(DOMAIN, {}).get("runtimes", {})
    if entry_id:
        runtime = runtimes.get(entry_id)
        if runtime is not None:
            return entry_id, runtime
        raise ServiceValidationError(
            translation_domain=DOMAIN,
            translation_key="entry_not_found",
            translation_placeholders={"entry_id": entry_id},
        )
    if runtimes:
        for eid, rt in runtimes.items():
            if rt.coordinator.data:
                return eid, rt
        return next(iter(runtimes.items()))
    raise ServiceValidationError(
        translation_domain=DOMAIN,
        translation_key="entry_not_found",
        translation_placeholders={"entry_id": "default"},
    )


def _build_loopback_base_url(hass: HomeAssistant) -> str:
    """Build direct loopback HTTP(S) base URL to HomeAssistantView.

    Both `telegram_bot` and `vk_notify` fetch `url` inside the Home Assistant
    process itself. Using the local loopback interface avoids router hairpin NAT
    and external reverse-proxy issues without requiring `allowlist_external_dirs`.
    """
    http_comp = getattr(hass, "http", None)
    if http_comp is not None:
        scheme = "https" if getattr(http_comp, "ssl_certificate", None) else "http"
        port = int(getattr(http_comp, "server_port", 8123) or 8123)
        host = "127.0.0.1"
        raw_hosts = getattr(http_comp, "server_host", None)
        if raw_hosts:
            hosts = [raw_hosts] if isinstance(raw_hosts, str) else list(raw_hosts)
            if hosts and not any(
                h in ("0.0.0.0", "::", "127.0.0.1", "localhost") for h in hosts
            ):
                first_host = str(hosts[0]).strip()
                if first_host:
                    host = (
                        f"[{first_host}]"
                        if ":" in first_host and not first_host.startswith("[")
                        else first_host
                    )
        return f"{scheme}://{host}:{port}"

    try:
        return get_url(hass, prefer_external=False).rstrip("/")
    except Exception:  # noqa: BLE001
        try:
            return get_url(hass, prefer_external=True).rstrip("/")
        except Exception:  # noqa: BLE001
            return ""


def _build_signed_media_urls(
    hass: HomeAssistant,
    data: dict[str, Any],
    entry_id: str | None = None,
) -> dict[str, str]:
    """Generate short-lived (10 min) signed JPEG URLs for Telegram / VK Notify attachments."""
    media_urls: dict[str, str] = data.get("media_urls") or {}
    if not media_urls:
        return {}
    base = _build_loopback_base_url(hass)
    if not base:
        return {}

    signed: dict[str, str] = {}
    q = f"?entry_id={entry_id}" if entry_id else ""
    for kind in ("sun_corona", "sun_hmi", "aurora_map", "enlil"):
        if not media_urls.get(kind):
            continue
        path = f"{MEDIA_PROXY_URL_BASE}/{kind}.jpg{q}"
        try:
            signed_path = async_sign_path(hass, path, timedelta(minutes=10))
            signed[f"{kind}_url"] = f"{base.rstrip('/')}{signed_path}"
        except Exception as err:  # noqa: BLE001
            _LOGGER.debug("Could not sign media path %s: %s", path, err)
    return signed


async def async_register_services(hass: HomeAssistant) -> None:
    """Register Space Weather domain services idempotently."""
    if hass.services.has_service(DOMAIN, SERVICE_GET_BRIEFING):
        return

    async def _handle_get_briefing(call: ServiceCall) -> ServiceResponse:
        resolved_eid, runtime = _resolve_runtime(hass, call.data.get("entry_id"))
        lang_opt = call.data.get("language", "auto")
        is_ru = (
            hass.config.language.startswith("ru")
            if lang_opt == "auto"
            else lang_opt == "ru"
        )
        city_name = call.data.get("city_override") or runtime.location.display_name(is_ru)
        briefing = build_space_weather_briefing(
            runtime.coordinator.data or {},
            city_name,
            is_ru=is_ru,
            local_now=dt_util.now(),
            include_wind=bool(call.data.get("include_wind", True)),
        )
        if call.data.get("include_signed_media", True):
            briefing.update(
                _build_signed_media_urls(hass, runtime.coordinator.data or {}, resolved_eid)
            )
        return briefing

    async def _handle_announce_yandex(call: ServiceCall) -> None:
        _, runtime = _resolve_runtime(hass, call.data.get("entry_id"))
        is_ru = hass.config.language.startswith("ru")
        city_name = call.data.get("city_override") or runtime.location.display_name(is_ru)
        briefing = build_space_weather_briefing(
            runtime.coordinator.data or {},
            city_name,
            is_ru=is_ru,
            local_now=dt_util.now(),
            include_wind=bool(call.data.get("include_wind", False)),
        )
        tts_action = str(call.data.get("tts_action", "tts.yandex_station_say"))
        if "." not in tts_action:
            raise ServiceValidationError(f"Invalid TTS action: {tts_action}")
        tts_domain, tts_service = tts_action.split(".", 1)
        mp_entity = str(call.data["media_player_entity_id"])
        volume = call.data.get("volume_level")

        payload: dict[str, Any] = {
            "entity_id": mp_entity,
            "message": briefing["tts_text"],
            "cache": False,
        }
        if volume is not None and tts_service == "yandex_station_say":
            payload["options"] = {"volume_level": float(volume)}
        elif volume is not None:
            await hass.services.async_call(
                "media_player",
                "volume_set",
                {"entity_id": mp_entity, "volume_level": float(volume)},
                blocking=True,
            )

        try:
            await hass.services.async_call(tts_domain, tts_service, payload, blocking=True)
        except Exception as err:  # noqa: BLE001
            raise HomeAssistantError(
                translation_domain=DOMAIN,
                translation_key="tts_failed",
                translation_placeholders={"error": str(err)},
            ) from err

    async def _handle_refresh(call: ServiceCall) -> None:
        entry_id = call.data.get("entry_id")
        runtimes: dict[str, XrasRuntimeData] = hass.data.get(DOMAIN, {}).get("runtimes", {})
        if entry_id:
            _, runtime = _resolve_runtime(hass, entry_id)
            await runtime.coordinator.async_request_refresh()
            return
        for runtime in runtimes.values():
            await runtime.coordinator.async_request_refresh()

    hass.services.async_register(
        DOMAIN,
        SERVICE_GET_BRIEFING,
        _handle_get_briefing,
        schema=_BRIEFING_SCHEMA,
        supports_response=SupportsResponse.ONLY,
    )
    hass.services.async_register(
        DOMAIN,
        SERVICE_ANNOUNCE_YANDEX,
        _handle_announce_yandex,
        schema=_ANNOUNCE_SCHEMA,
    )
    hass.services.async_register(
        DOMAIN,
        SERVICE_REFRESH,
        _handle_refresh,
        schema=_REFRESH_SCHEMA,
    )


async def async_unregister_services(hass: HomeAssistant) -> None:
    """Remove domain services when the last config entry is unloaded."""
    for srv in (SERVICE_GET_BRIEFING, SERVICE_ANNOUNCE_YANDEX, SERVICE_REFRESH):
        if hass.services.has_service(DOMAIN, srv):
            hass.services.async_remove(DOMAIN, srv)


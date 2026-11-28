"""Authenticated HTTP views for live solar/aurora imagery and custom coordinates."""

from __future__ import annotations

import io
import logging
import time
from typing import Any

from aiohttp import web
from homeassistant.components.http import HomeAssistantView
from homeassistant.core import HomeAssistant
from homeassistant.helpers.aiohttp_client import async_get_clientsession

from .const import (
    AURORA_POINT_URL,
    DOMAIN,
    MEDIA_PROXY_URL_BASE,
    URL_XRAS_HOST,
    USER_AGENT,
)
from .parser import compute_solar_elevation, interpolate_ovation_aurora

_LOGGER = logging.getLogger(__name__)

_ALLOWED_MEDIA_KINDS = {"sun_corona", "sun_hmi", "aurora_map", "enlil"}
_MEDIA_CACHE_TTL_SECONDS = 600.0


def _resolve_coordinator(
    hass: HomeAssistant,
    entry_id: str | None = None,
    *,
    require_ovation: bool = False,
):
    """Return requested or first populated XrasDataUpdateCoordinator."""
    domain_data = hass.data.get(DOMAIN, {})
    runtimes = domain_data.get("runtimes", {})
    if not isinstance(runtimes, dict) or not runtimes:
        return None

    if entry_id and entry_id in runtimes:
        coord = getattr(runtimes[entry_id], "coordinator", None)
        if coord is not None and (
            (coord.ovation_grid if require_ovation else coord.data)
        ):
            return coord

    fallback = None
    for runtime in runtimes.values():
        coord = getattr(runtime, "coordinator", None)
        if coord is None:
            continue
        if fallback is None:
            fallback = coord
        if require_ovation and coord.ovation_grid:
            return coord
        if not require_ovation and coord.data:
            return coord
    return fallback


def _convert_to_jpeg_sync(raw: bytes, fallback_ctype: str) -> tuple[bytes, str]:
    """Transcode WebP/PNG preview into standard RGB JPEG for Telegram/VK send_photo."""
    try:
        from PIL import Image  # noqa: PLC0415

        with Image.open(io.BytesIO(raw)) as img:
            rgb = img.convert("RGB")
            out = io.BytesIO()
            rgb.save(out, format="JPEG", quality=90)
            return out.getvalue(), "image/jpeg"
    except Exception:  # noqa: BLE001
        return raw, fallback_ctype


class XrasMediaProxyView(HomeAssistantView):
    """Authenticated proxy for live IKI RAN solar corona & aurora oval previews.

    Strictly enforces `requires_auth = True` (supports `async_sign_path` for
    short-lived Telegram/VK attachments without exposing unauthenticated endpoints).
    """

    url = f"{MEDIA_PROXY_URL_BASE}/{{kind}}"
    name = "api:xras_space_weather:media"
    requires_auth = True

    def __init__(self) -> None:
        """Initialize in-memory media cache."""
        self._cache: dict[tuple[str, bool], tuple[float, bytes, str]] = {}

    async def get(self, request: web.Request, kind: str) -> web.Response:
        """Serve proxied XRAS preview image (WebP for Lovelace, JPEG when `.jpg` requested)."""
        want_jpeg = kind.lower().endswith((".jpg", ".jpeg"))
        clean_kind = kind.split(".")[0]
        if clean_kind not in _ALLOWED_MEDIA_KINDS:
            return web.Response(status=404, text="Unknown media kind")

        hass: HomeAssistant = request.app["hass"]
        coordinator = _resolve_coordinator(hass, request.query.get("entry_id"))
        if coordinator is None or not coordinator.data:
            return web.Response(status=503, text="Space Weather data not ready")

        media_urls: dict[str, str] = coordinator.data.get("media_urls") or {}
        target_url = media_urls.get(clean_kind, "")
        if not target_url or not target_url.startswith(f"{URL_XRAS_HOST}/"):
            return web.Response(status=404, text="Media URL unavailable")

        now = time.monotonic()
        cache_key = (target_url, want_jpeg)
        cached = self._cache.get(cache_key)
        if cached and (now - cached[0]) < _MEDIA_CACHE_TTL_SECONDS:
            return web.Response(
                body=cached[1],
                content_type=cached[2],
                headers={"Cache-Control": "private, max-age=300"},
            )

        session = async_get_clientsession(hass)
        try:
            async with session.get(
                target_url,
                headers={"User-Agent": USER_AGENT},
                timeout=12,
            ) as resp:
                if resp.status != 200:
                    return web.Response(status=502, text="Upstream media unavailable")
                raw = await resp.read()
                if not raw or len(raw) > 5 * 1024 * 1024:
                    return web.Response(status=502, text="Invalid upstream payload")
                ctype = resp.headers.get("Content-Type", "image/webp").split(";")[0]
        except Exception as err:  # noqa: BLE001
            _LOGGER.debug("Failed to proxy XRAS media %s: %s", clean_kind, err)
            return web.Response(status=502, text="Upstream fetch error")

        if want_jpeg and ctype != "image/jpeg":
            raw, ctype = await hass.async_add_executor_job(
                _convert_to_jpeg_sync, raw, ctype
            )

        # Keep cache bounded
        if len(self._cache) >= 16:
            oldest_key = min(self._cache, key=lambda k: self._cache[k][0])
            self._cache.pop(oldest_key, None)
        self._cache[cache_key] = (now, raw, ctype)

        return web.Response(
            body=raw,
            content_type=ctype,
            headers={"Cache-Control": "private, max-age=300"},
        )


class XrasAuroraPointView(HomeAssistantView):
    """Authenticated endpoint returning exact aurora % for arbitrary card lat/lon."""

    url = AURORA_POINT_URL
    name = "api:xras_space_weather:aurora_point"
    requires_auth = True

    async def get(self, request: web.Request) -> web.Response:
        """Compute interpolated OVATION aurora probability for ?lat=..&lon=.."""
        try:
            lat = float(request.query.get("lat", ""))
            lon = float(request.query.get("lon", ""))
        except ValueError:
            return self.json({"error": "invalid_coordinates"}, status_code=400)

        if not (-90.0 <= lat <= 90.0 and -180.0 <= lon <= 360.0):
            return self.json({"error": "out_of_range"}, status_code=400)

        hass: HomeAssistant = request.app["hass"]
        coordinator = _resolve_coordinator(
            hass,
            request.query.get("entry_id"),
            require_ovation=True,
        )
        grid = coordinator.ovation_grid if coordinator else {}
        prob = interpolate_ovation_aurora(grid, lat, lon) if grid else 0.0
        elev, dark_sky = compute_solar_elevation(lat, lon)
        payload: dict[str, Any] = {
            "aurora_probability": round(prob),
            "aurora_probability_exact": prob,
            "solar_elevation": elev,
            "dark_sky": dark_sky,
            "grid_ready": bool(grid),
        }
        return self.json(payload)

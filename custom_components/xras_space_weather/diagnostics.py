"""Diagnostics support for Space Weather IKI RAN."""

from __future__ import annotations

from typing import Any

from homeassistant.components.diagnostics import async_redact_data
from homeassistant.core import HomeAssistant

from .models import XrasConfigEntry

TO_REDACT = {"latitude", "longitude", "location"}


async def async_get_config_entry_diagnostics(
    hass: HomeAssistant,
    entry: XrasConfigEntry,
) -> dict[str, Any]:
    """Return diagnostics for a config entry with private coordinates redacted."""
    runtime = entry.runtime_data
    coord = runtime.coordinator
    data = coord.data or {}

    summary_data = {
        k: v
        for k, v in data.items()
        if not k.endswith("_history") and not k.endswith("_array")
    }
    summary_data["history_lengths"] = {
        k: len(v)
        for k, v in data.items()
        if isinstance(v, list) and (k.endswith("_history") or k.endswith("_array"))
    }

    return {
        "entry": {
            "title": entry.title,
            "version": entry.version,
            "data": async_redact_data(dict(entry.data), TO_REDACT),
            "options": async_redact_data(dict(entry.options), TO_REDACT),
        },
        "location": {
            "mode": runtime.location.mode,
            "slug": runtime.location.slug,
            "city_alias": runtime.location.city_alias,
            "xras_id": runtime.location.xras_id,
            "time_zone": runtime.location.time_zone,
            "has_coordinates": runtime.location.latitude is not None,
        },
        "coordinator": {
            "last_update_success": coord.last_update_success,
            "update_interval_minutes": (
                coord.update_interval.total_seconds() / 60.0
                if coord.update_interval
                else None
            ),
            "ovation_points": len(coord.ovation_grid),
            "parsed_snapshot": async_redact_data(summary_data, TO_REDACT),
        },
    }

"""Runtime data models for Space Weather IKI RAN."""

from __future__ import annotations

from dataclasses import dataclass
from typing import TYPE_CHECKING

from homeassistant.config_entries import ConfigEntry

if TYPE_CHECKING:
    from .coordinator import XrasDataUpdateCoordinator


@dataclass
class XrasLocationConfig:
    """Resolved location configuration for a Space Weather entry."""

    mode: str
    slug: str
    city_alias: str
    xras_id: str
    display_name_ru: str
    display_name_en: str
    latitude: float | None
    longitude: float | None
    time_zone: str

    def display_name(self, is_ru: bool) -> str:
        """Return localized display name for the configured settlement."""
        return self.display_name_ru if is_ru else self.display_name_en


@dataclass
class XrasRuntimeData:
    """Runtime data stored in entry.runtime_data."""

    coordinator: XrasDataUpdateCoordinator
    location: XrasLocationConfig


type XrasConfigEntry = ConfigEntry[XrasRuntimeData]



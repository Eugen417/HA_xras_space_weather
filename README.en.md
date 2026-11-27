<div align="center">

<img src="custom_components/xras_space_weather/brand/icon@2x.png" alt="Space Weather IKI RAN" width="132" />

# Space Weather IKI RAN `v4.0.0`

[![Release](badges/release.svg)](https://github.com/Eugen417/HA_xras_space_weather/releases)
[![Home Assistant](badges/home_assistant.svg)](https://www.home-assistant.io/)
[![HACS](badges/hacs.svg)](https://hacs.xyz/)
[![Data](badges/iki_ran_api.svg)](https://xras.ru)
[![License](badges/license.svg)](LICENSE)

**🇷🇺 [Русская документация](README.md)** · **⚙️ [Cards & Automations Guide](docs/AUTOMATIONS_AND_CARDS.md)**

Comprehensive **Home Assistant 2026.9+** space weather suite powered by **IKI RAN (`xras.ru`)** and **NOAA OVATION-Prime (`1°×1°` global aurora oval)**. Includes **4 frosted-glass Lovelace cards + 1 header badge** inspired by *visionOS*, *Origami*, and *SmartPlex*, supporting **any town, village, or map coordinates on Earth**.

</div>

---

## ✨ Key Highlights in `v4.0.0`

- **Any Settlement on Earth (Not Limited to `xras.ru` Cities):**
  - Pick your **Home Assistant home coordinates**, drop a pin on **any village/dacha on the world map**, bind to a moving **`person.*` / `zone.*` entity**, or choose from the **399 IKI RAN cities**.
  - Exact zenith aurora probability (`%`) is bilinearly interpolated across the live `1°×1°` OVATION-Prime planetary grid, paired with astronomical `dark_sky` / `solar_elevation` checks.
- **Modular Frosted-Glass Frontend Suite (Zero External Dependencies, 9 Languages):**
  1. `custom:space-weather-card` — **All-in-One Suite** (`Tabs`, `Full Showcase`, or `Compact Strip`).
  2. `custom:space-weather-storms-card` — **Magnetic Storms & Forecast** with 6 live `.mp4` backgrounds (`normal`, `g1`–`g5`), 3-hour Kp bars, storm probabilities, and 24h / 27-day toggle.
  3. `custom:space-weather-solar-card` — **Solar Activity** with live plasma corona + 1-tap switch to live **SDO/AIA 171 Å** & **HMI** solar imagery via authenticated HA proxy, X-Ray flare class (`A/B/C/M/X`), `F10.7`, `Bz`/`Bt`, and active sunspots.
  4. `custom:space-weather-aurora-card` — **Aurora Borealis** with animated aurora curtains, per-card custom coordinates, planetary `AI` index, and live oval map toggle.
  5. `custom:space-weather-badge` — **Header Pill Badge** (`Kp · Solar · Aurora`) for Home Assistant Sections headers.
- **Zero External Python Dependencies:** pure Python 3.13 stdlib parser, typed `runtime_data`, `OptionsFlowWithReload`, `diagnostics` with coordinate redaction, and HACS `zip_release` packaging.
- **Ready-to-Use Blueprints & Voice Briefings:** built-in `xras_space_weather.get_briefing` & `xras_space_weather.announce_yandex_station` services plus automation blueprints for **Telegram Bot**, **VK Notify**, and **Yandex Station**.

---

## 📦 Installation

### Via HACS
1. Open **HACS → Integrations → Custom repositories**, add this repository with category **Integration**, and click **Download**.
2. Restart Home Assistant.
3. Go to **Settings → Devices & Services → Add Integration → Space Weather IKI RAN**.
4. Choose your location mode (**Home Assistant home**, **Custom map point**, or **IKI RAN directory**).

All 4 cards and the header badge are registered automatically without writing to `/config/www`.

---

## 📊 Entities Created

### Sensors (16)
| Entity Suffix | Unit / Type | Description |
|---|---|---|
| `kp_current` | `Kp` | Current planetary geomagnetic Kp index (midnight-safe) |
| `storm_level` | `enum` | Scale `calm`, `unsettled`, `g1`–`g5` |
| `kp_forecast_today` | `Kp` | Peak Kp expected today |
| `kp_forecast_tomorrow` | `Kp` | Peak Kp expected tomorrow |
| `kp_max_24h` | `Kp` | Rolling 24-hour peak Kp |
| `xras_storm_probability` | `%` | Probability of unsettled/storm geomagnetic activity today |
| `aurora_probability_local` | `%` | Exact zenith aurora probability at configured coordinates |
| `aurora_index_latest` | `AI` | Planetary aurora power index (`n_ai` / `s_ai`) |
| `solar_xray_class` | — | Live GOES/IKI X-Ray flare class (`A`, `B`, `C`, `M`, `X`) |
| `solar_flare_current_status` | — | Current solar flare activity level & 24h flare list |
| `solar_flare_last_info` | — | Latest recorded solar flare summary |
| `swv_current` | `km/s` | Real-time solar wind speed |
| `sw_bz` | `nT` | Interplanetary magnetic field `Bz` component |
| `f10_forecast_today` | `sfu` | 10.7 cm solar radio flux & sunspot region stats |
| `solar_xray_latest` | `W/m²` | Raw X-Ray flux *(disabled by default)* |
| `forecast27_max_kp` | `Kp` | 27-day long-range peak Kp *(disabled by default)* |

### Binary Alert Sensors (3)
- `binary_sensor.<slug>_magnetic_storm` — turns `on` when `Kp >= storm_kp_threshold` (default `5.0`).
- `binary_sensor.<slug>_aurora_watch` — turns `on` when local aurora `% >= aurora_prob_threshold` (default `15%`).
- `binary_sensor.<slug>_strong_solar_flare` — turns `on` on recent flares `>= flare_alert_class` (`C` / `M` / `X`).

---

**Data Sources:** [Laboratory of Solar Astronomy IKI RAN & ISTP SB RAS](https://xras.ru) · NOAA SWPC OVATION-Prime  
**Maintainer:** [@Eugen417](https://github.com/Eugen417)

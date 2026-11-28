<div align="center">

<img src="custom_components/xras_space_weather/brand/icon@2x.png" alt="Space Weather IKI RAN" width="132" />

# Space Weather IKI RAN `v4.1.0-beta.1`

[![Release](badges/release.svg)](https://github.com/Eugen417/HA_xras_space_weather/releases)
[![Home Assistant](badges/home_assistant.svg)](https://www.home-assistant.io/)
[![HACS](badges/hacs.svg)](https://hacs.xyz/)
[![Data](badges/iki_ran_api.svg)](https://xras.ru)
[![License](badges/license.svg)](LICENSE)

**🇷🇺 [Русская документация](README.md)** · **🔔 [Blueprints Catalog](blueprints/README.en.md)** · **⚙️ [Cards & Automations Guide](docs/AUTOMATIONS_AND_CARDS.en.md)** · **📂 [YAML Examples](examples/en/README.md)**

Comprehensive **Home Assistant 2026.9+** space weather suite powered by **IKI RAN (`xras.ru`)** and **NOAA OVATION-Prime (`1°×1°` global aurora oval)**. Includes **4 modular Lovelace cards + 1 header badge** with 3 surface styles (*Frosted Glass*, *Dark Acrylic*, *Theme Default*) and support for **any town, village, or map coordinates on Earth**.

</div>

<p align="center">
  <img width="48%" alt="All-in-One Space Weather Card" src="docs/images/card_all_ru.png" />
  &nbsp;
  <img width="48%" alt="Magnetic Storms Card" src="docs/images/card_storms_ru.png" />
</p>
<p align="center">
  <img width="48%" alt="Solar Activity Card" src="docs/images/card_solar_ru.png" />
  &nbsp;
  <img width="48%" alt="Aurora Borealis Card" src="docs/images/card_aurora_ru.png" />
</p>

---

## ✨ Key Highlights in `v4.1`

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

> ⚠️ **Upgrading from `v3.x`:**
> 1. Remove legacy `space-weather-card` instances from your dashboards and re-add the new `v4.x` cards.
> 2. Open **Settings → Dashboards → (⋮) → Resources** and delete any old entries referencing `space-weather-card.js` (`/api/xras_sw_static/...`, `/hacsfiles/...`, or `/local/...`).
> 3. Clear your browser cache (`Ctrl+F5` / `Cmd+Shift+R`) and Companion App frontend cache.

---

## 🔔 Ready-to-Import Blueprints

| Target | Blueprint | One-Click Import |
|---|---|---|
| **Telegram Bot (`2026.9+`)** | [`space_weather_telegram_alerts.yaml`](blueprints/automation/Eugen417/space_weather_telegram_alerts.yaml) | [![Import Blueprint](https://my.home-assistant.io/badges/blueprint_import.svg)](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https%3A%2F%2Fgithub.com%2FEugen417%2FHA_xras_space_weather%2Fblob%2Fmain%2Fblueprints%2Fautomation%2FEugen417%2Fspace_weather_telegram_alerts.yaml) |
| **VKontakte (`VK Notify`)** | [`space_weather_vk_alerts.yaml`](blueprints/automation/Eugen417/space_weather_vk_alerts.yaml) | [![Import Blueprint](https://my.home-assistant.io/badges/blueprint_import.svg)](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https%3A%2F%2Fgithub.com%2FEugen417%2FHA_xras_space_weather%2Fblob%2Fmain%2Fblueprints%2Fautomation%2FEugen417%2Fspace_weather_vk_alerts.yaml) |
| **Yandex Station (Alice TTS)** | [`space_weather_yandex_station_briefing.yaml`](blueprints/script/Eugen417/space_weather_yandex_station_briefing.yaml) | [![Import Blueprint](https://my.home-assistant.io/badges/blueprint_import.svg)](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https%3A%2F%2Fgithub.com%2FEugen417%2FHA_xras_space_weather%2Fblob%2Fmain%2Fblueprints%2Fscript%2FEugen417%2Fspace_weather_yandex_station_briefing.yaml) |

---

## 📊 Entities Created

### Sensors (18)
| Entity Suffix | Unit / Type | Description |
|---|---|---|
| `kp_current` | `Kp` | Current planetary geomagnetic Kp index (midnight-safe, `kp_notation` `2+`/`3-`) |
| `storm_level` | `enum` | Scale `calm`, `unsettled`, `g1`–`g5` |
| `kp_forecast_today` | `Kp` | Peak Kp expected today |
| `kp_forecast_tomorrow` | `Kp` | Peak Kp expected tomorrow |
| `kp_max_24h` | `Kp` | Rolling 24-hour peak Kp |
| `xras_storm_probability` | `%` | Probability of unsettled/storm geomagnetic activity today |
| `aurora_probability_local` | `%` | Exact zenith aurora probability at configured coordinates + 24h curve |
| `aurora_index_latest` | `AI` | Planetary aurora power index (`n_ai` / `s_ai`) |
| `solar_xray_class` | — | Live GOES/IKI X-Ray flare class (`A`, `B`, `C`, `M`, `X`) |
| `solar_flare_current_status` | — | Current solar flare activity level & 24h flare list |
| `solar_flare_last_info` | — | Latest recorded solar flare summary |
| `swv_current` | `km/s` | Real-time solar wind speed, `166k K` temperature, density, `Bt`/`Bz` & hourly curves |
| `sw_bz` | `nT` | Interplanetary magnetic field `Bz` component |
| `f10_forecast_today` | `sfu` | 10.7 cm solar radio flux |
| `sunspots_count` | — | Active sunspot region count + total area & top-5 regions |
| `forecast27_max_kp` | `Kp` | 27-day long-range peak Kp & forecast array |
| `telemetry_hub` | `Kp` | **Diagnostic JSON Hub** (`< 12 KB`) for external E-Ink / ESPHome / TRMNL displays |
| `solar_xray_latest` | `W/m²` | Raw X-Ray flux *(disabled by default)* |

### Binary Alert Sensors (3)
- `binary_sensor.<slug>_magnetic_storm` — turns `on` when `Kp >= storm_kp_threshold` (default `5.0`).
- `binary_sensor.<slug>_aurora_watch` — turns `on` when local aurora `% >= aurora_prob_threshold` (default `15%`).
- `binary_sensor.<slug>_strong_solar_flare` — turns `on` on recent flares `>= flare_alert_class` (`C` / `M` / `X`).

---

**Data Sources:** [Laboratory of Solar Astronomy IKI RAN & ISTP SB RAS](https://xras.ru) · NOAA SWPC OVATION-Prime  
**Maintainer:** [@Eugen417](https://github.com/Eugen417)

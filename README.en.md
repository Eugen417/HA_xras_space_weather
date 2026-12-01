<div align="center">

<img src="custom_components/xras_space_weather/brand/icon@2x.png" alt="Space Weather IKI RAN" width="132" />

# Space Weather IKI RAN `v4.2.0`

[![Release](badges/release.svg)](https://github.com/Eugen417/HA_xras_space_weather/releases)
[![Home Assistant](badges/home_assistant.svg)](https://www.home-assistant.io/)
[![HACS](badges/hacs.svg)](https://hacs.xyz/)
[![Data](badges/iki_ran_api.svg)](https://xras.ru)
[![License](badges/license.svg)](LICENSE)

**🇷🇺 [Русская документация](README.md)** · **🔔 [Blueprints Catalog](blueprints/README.en.md)** · **⚙️ [Cards & Automations Guide](docs/AUTOMATIONS_AND_CARDS.en.md)** · **📂 [YAML Examples](examples/en/README.md)**

Space weather integration for **Home Assistant (`2026.9+`)** using telemetry from **IKI RAN (`xras.ru`)** and the **NOAA OVATION-Prime** aurora oval model. Provides 4 modular Lovelace cards, a header badge, briefing services, and ready-to-import notification blueprints.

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

## ✨ Features

- **Location & Custom Display Name:**
  - Geomagnetic indices and storm forecasts are fetched from the selected (or automatically matched nearest) reference station in the `xras.ru` directory.
  - Both the integration options and individual cards let you customize the **displayed location name** (*e.g., "Home", "Country House", or your town*) and specify coordinates (HA home, map pin, or `person.*` / `zone.*` entity) to estimate local aurora oval probability and dark-sky conditions.
- **4 Resizable Dashboard Cards + Header Badge (`3–12` columns in HA Sections, 9 UI languages):**
  1. `custom:space-weather-card` — **All-in-One Card**: segmented tabs (*Storms / Solar / Aurora*), single-page layout, or compact strip.
  2. `custom:space-weather-storms-card` — **Magnetic Storms & Forecast**: 6 live `.mp4` backgrounds (`normal`, `g1`–`g5`), 3-hour Kp bars, storm probabilities, and `24h / 27d` toggle.
  3. `custom:space-weather-solar-card` — **Solar Activity**: animated corona + 1-tap toggle to live **SDO/AIA `171 Å`** & **`HMI`** sunspot imagery, foreground **Clean Frame (`👁`)** & fullscreen **HD Lightbox (`⤢`, `1024×1024` with `1×/2×` zoom)**, X-Ray flare class (`A/B/C/M/X`), `F10.7`, solar wind (`km/s`, `Bz`), and sunspots.
  4. `custom:space-weather-aurora-card` — **Aurora Borealis**: animated aurora curtains, IKI oval map toggle (with Clean Frame & fullscreen HD zoom), planetary `AI` index, and dark-sky indicator.
  5. `custom:space-weather-badge` — **Header Badge** (`Kp · Solar · Aurora`).
  - Three surface styles: **Frosted Glass** (`frosted`), **Dark Acrylic** (`tinted`), **Theme Default** (`theme`).
- **Briefing Services & Blueprints:** built-in `get_briefing`, `announce_yandex_station`, and `refresh` actions plus blueprints for **Telegram Bot**, **VK Notify**, and **Smart Speakers / Yandex Station**.

---

## 📦 Installation & Setup

[![Open your Home Assistant instance and open a repository in the Marketplace.](https://my.home-assistant.io/badges/marketplace_repository.svg)](https://my.home-assistant.io/redirect/marketplace_repository/?repository=HA_xras_space_weather&category=integration&owner=Eugen417)

1. Install the repository via **HACS → Integrations** and restart Home Assistant.
2. Go to **Settings → Devices & Services → Add Integration → Space Weather IKI RAN**.
3. Select a location mode (**Home Assistant home**, **Custom location & coordinates**, or **IKI RAN city directory**).
4. Open any dashboard editor — all 4 **Space Weather** cards and the header badge are registered automatically.

> ⚠️ **Upgrading from `v3.x`:**
> 1. Remove legacy `space-weather-card` instances from your dashboards and add the new `v4.x` cards.
> 2. Open **Settings → Dashboards → (⋮) → Resources** and remove old `space-weather-card.js` entries (`/api/xras_sw_static/...`, `/hacsfiles/...`, `/local/...`).
> 3. Clear your browser cache (`Ctrl+F5` / `Cmd+Shift+R`) and Companion App frontend cache.

---

## 📊 Entities, Attributes & Diagnostics

Each configured entry creates **18 sensors** and **3 binary alert sensors**:

<p align="center">
  <img width="840" alt="Space Weather Device & Sensors Overview" src="docs/images/device_sensors_ru.png" />
</p>

### 1. Magnetosphere & Storm Forecasts (`sensor.<slug>_*`)
| Entity Suffix | Unit | Description & Key Attributes |
|---|---|---|
| `kp_current` | `Kp` | Current geomagnetic `Kp` index. Attributes: `kp_notation` (`0`, `2+`, `3-`), `storm_level`, `status_text`, `history_3d`, `forecast_3d_array`, `forecast_month_next`. |
| `storm_level` | `enum` | Scale state: `calm` (*G0*), `unsettled` (*Kp 4*), `g1`–`g5`. |
| `kp_forecast_today` | `Kp` | Expected peak `Kp` today. |
| `kp_forecast_tomorrow` | `Kp` | Expected peak `Kp` tomorrow. |
| `kp_max_24h` | `Kp` | Rolling 24-hour peak `Kp` forecast. |
| `xras_storm_probability` | `%` | Combined unsettled/storm probability today. Attributes: `prob_today_list`, `prob_tomorrow_list` (`[quiet, unsettled, storm]`), `forecast_3d_array`. |
| `forecast27_max_kp` | `Kp` | 27-day peak `Kp` forecast. Attribute: `forecast_array`. |

### 2. Solar Activity, Wind & Sunspots (`sensor.<slug>_*`)
| Entity Suffix | Unit | Description & Key Attributes |
|---|---|---|
| `solar_xray_class` | — | Current solar X-Ray class (`A`, `B`, `C`, `M`, `X`, e.g. `B6.2` or `M1.4`). Attributes: `xray_flux`, `flares_items`, `sun_corona_proxy`, `sun_hmi_proxy`. |
| `solar_flare_current_status` | — | Solar flare activity level. Attributes: `flare_index`, `flare_summary`, `flares_list` (24h flares). |
| `solar_flare_last_info` | — | Summary of the latest recorded flare (class, timestamp, active region). |
| `f10_forecast_today` | `sfu` | 10.7 cm solar radio flux (`F10.7`). |
| `sunspots_count` | — | Active sunspot group count. Attributes: `sunspots_total_area`, `sunspots_list` (top-5 regions). |
| `swv_current` | `km/s` | Solar wind speed. Attributes: `sw_temp`, `sw_temp_formatted` (`166k K`), `sw_density`, `sw_bt`, `sw_bz`, and hourly history arrays. |
| `sw_bz` | `nT` | Interplanetary magnetic field `Bz` component (southward `-Bz` drives geomagnetic storms and auroras). |
| `solar_xray_latest` | `W/m²` | Raw X-Ray flux *(disabled by default)*. |

### 3. Aurora Borealis (`sensor.<slug>_*`)
| Entity Suffix | Unit | Description & Key Attributes |
|---|---|---|
| `aurora_probability_local` | `%` | Estimated zenith aurora probability from the OVATION grid at configured coordinates. Attributes: `dark_sky`, `solar_elevation`, 24-hour `history`, `aurora_map_proxy`. |
| `aurora_index_latest` | `AI` | Planetary aurora power index. Attributes: `north_index`, `south_index`, `time`. |

### 4. Binary Alert Sensors (`binary_sensor.<slug>_*`) & Diagnostics
- `magnetic_storm` — turns `on` when `Kp >= storm_kp_threshold` (default `5.0`).
- `aurora_watch` — turns `on` when local aurora `% >= aurora_prob_threshold` (default `15%`).
- `strong_solar_flare` — turns `on` on recent flares `>= flare_alert_class` (`C`, `M`, or `X`, default `M`).
- `sensor.<slug>_telemetry_hub` *(Diagnostics)* — consolidated `< 12 KB` JSON attribute hub for external **E-Ink / Inker / TRMNL / ESPHome** displays without manual `template:` sensors.

---

## 🔔 Ready-to-Import Blueprints

Catalog: **[`blueprints/README.en.md`](blueprints/README.en.md)** · YAML Examples: **[`examples/en/README.md`](examples/en/README.md)**.

| Target | Blueprint | One-Click Import |
|---|---|---|
| **Telegram Bot (`2026.9+`)** | [`space_weather_telegram_alerts_en.yaml`](blueprints/automation/Eugen417/space_weather_telegram_alerts_en.yaml) | [![Import Blueprint](https://my.home-assistant.io/badges/blueprint_import.svg)](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https%3A%2F%2Fgithub.com%2FEugen417%2FHA_xras_space_weather%2Fblob%2Fmain%2Fblueprints%2Fautomation%2FEugen417%2Fspace_weather_telegram_alerts_en.yaml) |
| **VKontakte (`VK Notify`)** | [`space_weather_vk_alerts_en.yaml`](blueprints/automation/Eugen417/space_weather_vk_alerts_en.yaml) | [![Import Blueprint](https://my.home-assistant.io/badges/blueprint_import.svg)](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https%3A%2F%2Fgithub.com%2FEugen417%2FHA_xras_space_weather%2Fblob%2Fmain%2Fblueprints%2Fautomation%2FEugen417%2Fspace_weather_vk_alerts_en.yaml) |
| **Smart Speaker / Yandex TTS** | [`space_weather_tts_briefing_en.yaml`](blueprints/script/Eugen417/space_weather_tts_briefing_en.yaml) | [![Import Blueprint](https://my.home-assistant.io/badges/blueprint_import.svg)](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https%3A%2F%2Fgithub.com%2FEugen417%2FHA_xras_space_weather%2Fblob%2Fmain%2Fblueprints%2Fscript%2FEugen417%2Fspace_weather_tts_briefing_en.yaml) |

---

**Data Sources:** [Laboratory of Solar Astronomy IKI RAN & ISTP SB RAS](https://xras.ru) · NOAA SWPC OVATION-Prime  
**Maintainer:** [@Eugen417](https://github.com/Eugen417)


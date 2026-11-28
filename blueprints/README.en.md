# 🔔 Home Assistant Blueprints Catalog

**🇷🇺 [Русская версия](README.md)** | **🇬🇧 English**

Ready-to-use **Home Assistant `2026.9+`** blueprints for instant geomagnetic storm, solar flare, and aurora alerts in **Telegram Bot** and **VK Notify**, plus spoken voice briefings on smart speakers.

---

## 1. Telegram Bot — Real-Time Alerts & Live Solar / Aurora Imagery

Sends alerts on magnetic storms (`binary_sensor.*_magnetic_storm`), elevated local aurora probability (`binary_sensor.*_aurora_watch`), strong solar flares (`binary_sensor.*_strong_solar_flare`), and daily scheduled briefings with interactive inline buttons for live SDO/AIA `171 Å` solar corona and aurora oval maps.

[![Import Blueprint](https://my.home-assistant.io/badges/blueprint_import.svg)](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https%3A%2F%2Fgithub.com%2FEugen417%2FHA_xras_space_weather%2Fblob%2Fmain%2Fblueprints%2Fautomation%2FEugen417%2Fspace_weather_telegram_alerts_en.yaml)

- 🇬🇧 English file: [`automation/Eugen417/space_weather_telegram_alerts_en.yaml`](automation/Eugen417/space_weather_telegram_alerts_en.yaml)
- 🇷🇺 Russian file: [`automation/Eugen417/space_weather_telegram_alerts.yaml`](automation/Eugen417/space_weather_telegram_alerts.yaml)

---

## 2. VKontakte (`VK Notify`) — Alerts, Inline Keyboard & Snackbars

Interactive notifications for VKontakte chats and group conversations via **[VK Notify](https://github.com/Eugen417/ha_vk_notify_plus)** without requiring `allowlist_external_dirs`.

[![Import Blueprint](https://my.home-assistant.io/badges/blueprint_import.svg)](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https%3A%2F%2Fgithub.com%2FEugen417%2FHA_xras_space_weather%2Fblob%2Fmain%2Fblueprints%2Fautomation%2FEugen417%2Fspace_weather_vk_alerts_en.yaml)

- 🇬🇧 English file: [`automation/Eugen417/space_weather_vk_alerts_en.yaml`](automation/Eugen417/space_weather_vk_alerts_en.yaml)
- 🇷🇺 Russian file: [`automation/Eugen417/space_weather_vk_alerts.yaml`](automation/Eugen417/space_weather_vk_alerts.yaml)

---

## 3. Smart Speaker / Yandex Station — Time-Aware Voice Briefing

Speaks a dynamic greeting and space weather summary tailored to morning, afternoon, evening, or night.

[![Import Blueprint](https://my.home-assistant.io/badges/blueprint_import.svg)](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https%3A%2F%2Fgithub.com%2FEugen417%2FHA_xras_space_weather%2Fblob%2Fmain%2Fblueprints%2Fscript%2FEugen417%2Fspace_weather_tts_briefing_en.yaml)

- 🇬🇧 English file: [`script/Eugen417/space_weather_tts_briefing_en.yaml`](script/Eugen417/space_weather_tts_briefing_en.yaml)
- 🇷🇺 Russian file: [`script/Eugen417/space_weather_yandex_station_briefing.yaml`](script/Eugen417/space_weather_yandex_station_briefing.yaml)

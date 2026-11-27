# 🔔 Чертежи автоматизаций и скриптов (Home Assistant Blueprints)

Готовые чертежи для **Home Assistant `2026.9+`** позволяют в пару кликов настроить уведомления о магнитных бурях, полярных сияниях и солнечных вспышках в **Telegram**, **ВКонтакте (`VK Notify`)**, а также голосовую сводку на **Яндекс Станции (Алисе)**.

---

## 1. Telegram Bot — Уведомления и интерактивные снимки Солнца / сияний

Отправляет мгновенные оповещения о начале магнитных бурь (`binary_sensor.*_magnetic_storm`), повышенной вероятности полярного сияния (`binary_sensor.*_aurora_watch`), вспышках класса `C/M/X` (`binary_sensor.*_strong_solar_flare`) и ежедневную сводку с инлайн-кнопками получения живых снимков короны Солнца `171 Å` и карты аврорального овала ИКИ РАН.

[![Open your Home Assistant instance and show the blueprint import dialog with a specific blueprint pre-filled.](https://my.home-assistant.io/badges/blueprint_import.svg)](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https%3A%2F%2Fgithub.com%2FEugen417%2FHA_xras_space_weather%2Fblob%2Fmain%2Fblueprints%2Fautomation%2FEugen417%2Fspace_weather_telegram_alerts.yaml)

- 📄 Файл чертежа: [`automation/Eugen417/space_weather_telegram_alerts.yaml`](automation/Eugen417/space_weather_telegram_alerts.yaml)

---

## 2. ВКонтакте (`VK Notify`) — Уведомления, инлайн-кнопки и снэкбары

Полный аналог для чатов и бесед ВКонтакте через интеграцию **[VK Notify](https://github.com/Eugen417/ha_vk_notify_plus)** со всплывающими снэкбарами и отправкой фото без настройки `allowlist_external_dirs`.

[![Open your Home Assistant instance and show the blueprint import dialog with a specific blueprint pre-filled.](https://my.home-assistant.io/badges/blueprint_import.svg)](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https%3A%2F%2Fgithub.com%2FEugen417%2FHA_xras_space_weather%2Fblob%2Fmain%2Fblueprints%2Fautomation%2FEugen417%2Fspace_weather_vk_alerts.yaml)

- 📄 Файл чертежа: [`automation/Eugen417/space_weather_vk_alerts.yaml`](automation/Eugen417/space_weather_vk_alerts.yaml)

---

## 3. Яндекс Станция (Алиса) — Голосовая сводка по времени суток

Скрипт озвучивания сводки космической погоды (`tts.yandex_station_say` или любой другой TTS-движок) с динамическим приветствием и прощанием (*утро / день / вечер / ночь*), регулировкой громкости и поддержкой любого названия населённого пункта.

[![Open your Home Assistant instance and show the blueprint import dialog with a specific blueprint pre-filled.](https://my.home-assistant.io/badges/blueprint_import.svg)](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https%3A%2F%2Fgithub.com%2FEugen417%2FHA_xras_space_weather%2Fblob%2Fmain%2Fblueprints%2Fscript%2FEugen417%2Fspace_weather_yandex_station_briefing.yaml)

- 📄 Файл чертежа: [`script/Eugen417/space_weather_yandex_station_briefing.yaml`](script/Eugen417/space_weather_yandex_station_briefing.yaml)

---

> 💡 **Локальная установка (при хранении репозитория приватно на локальном сервере Forgejo):**
> Пока репозиторий закрыт от внешнего интернета, скопируйте папку `blueprints/` из репозитория в каталог `/config/blueprints/` вашего Home Assistant и нажмите **Настройки → Автоматизации и сцены → Чертежи** (обновите страницу) — все 3 чертежа сразу появятся в списке! Как только репозиторий будет опубликован на GitHub, кнопки **Import Blueprint** выше начнут импортировать их в 1 клик.

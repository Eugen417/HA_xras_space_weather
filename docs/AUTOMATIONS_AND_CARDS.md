# Руководство по карточкам, геолокации и автоматизациям (`v4.1.1`)

**🇷🇺 Русский** | **🇬🇧 [English Version](AUTOMATIONS_AND_CARDS.en.md)**

<p align="center">
  <img width="48%" alt="Универсальная карточка Космическая погода" src="images/card_all_ru.png" />
  &nbsp;
  <img width="48%" alt="Карточка Магнитные бури" src="images/card_storms_ru.png" />
</p>
<p align="center">
  <img width="48%" alt="Карточка Солнечная активность" src="images/card_solar_ru.png" />
  &nbsp;
  <img width="48%" alt="Карточка Полярные сияния" src="images/card_aurora_ru.png" />
</p>

## 1. Кастомизация названия локации и координат в карточке

Любая из 4 карточек пакета (`space-weather-card`, `space-weather-storms-card`, `space-weather-solar-card`, `space-weather-aurora-card`) позволяет задать своё отображаемое название населённого пункта (геомагнитный прогноз при этом берётся от опорного города `xras.ru`, а координаты используются для оценки аврорального овала сияний и темноты неба):

- **`location_source: integration`** *(по умолчанию)* — берёт координаты и название из выбранной записи интеграции (поле `city` позволяет вписать любое отображаемое имя, например `Загородный дом`).
- **`location_source: ha_home`** — использует системные координаты и имя вашего дома из настроек Home Assistant.
- **`location_source: entity`** — оценивает вероятность сияния и темноту неба по координатам сущности `person.*`, `zone.*`, `device_tracker.*` или `weather.*`.
- **`location_source: custom`** — позволяет указать своё название локации и точку на карте прямо в визуальном редакторе карточки:

```yaml
type: custom:space-weather-aurora-card
city: "Териберка"
surface_style: frosted
location_source: custom
location:
  latitude: 69.1642
  longitude: 35.1436
live_background: true
```

---

## 2. Доступные языки интерфейса карточек (`language`)

Свойство `language` поддерживает `auto` (автоопределение языка Home Assistant) и ручной выбор одного из 9 встроенных языков:
`ru`, `en`, `uk`, `de`, `fr`, `es`, `it`, `pl`, `zh-Hans`.

---

## 3. Стили подложки (`surface_style`)

- `frosted` — **Матовое стекло** (полупрозрачная стеклянная подложка с тонким внутренним бликом `0.5px` и живым космическим фоном).
- `tinted` — **Тёмный акрил** (глубокий высококонтрастный акрил).
- `theme` — **Системная тема** (адаптируется под цвета выбранной темы Home Assistant).

---

## 4. Блюпринты и голосовые сводки

В папке [`blueprints/`](../blueprints/README.md) поставляются 3 готовых блюпринта под Home Assistant `2026.9+`:

1. **Telegram Bot** (`notify.telegram_bot_*`) — [`space_weather_telegram_alerts.yaml`](../blueprints/automation/Eugen417/space_weather_telegram_alerts.yaml)
   [![Import Blueprint](https://my.home-assistant.io/badges/blueprint_import.svg)](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https%3A%2F%2Fgithub.com%2FEugen417%2FHA_xras_space_weather%2Fblob%2Fmain%2Fblueprints%2Fautomation%2FEugen417%2Fspace_weather_telegram_alerts.yaml)
2. **ВКонтакте (`VK Notify`)** — [`space_weather_vk_alerts.yaml`](../blueprints/automation/Eugen417/space_weather_vk_alerts.yaml)
   [![Import Blueprint](https://my.home-assistant.io/badges/blueprint_import.svg)](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https%3A%2F%2Fgithub.com%2FEugen417%2FHA_xras_space_weather%2Fblob%2Fmain%2Fblueprints%2Fautomation%2FEugen417%2Fspace_weather_vk_alerts.yaml)
3. **Яндекс Станция (Алиса)** — [`space_weather_yandex_station_briefing.yaml`](../blueprints/script/Eugen417/space_weather_yandex_station_briefing.yaml)
   [![Import Blueprint](https://my.home-assistant.io/badges/blueprint_import.svg)](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https%3A%2F%2Fgithub.com%2FEugen417%2FHA_xras_space_weather%2Fblob%2Fmain%2Fblueprints%2Fscript%2FEugen417%2Fspace_weather_yandex_station_briefing.yaml)

Готовые YAML-примеры лежат в [`examples/yandex_station_briefing.yaml`](../examples/yandex_station_briefing.yaml) и [`examples/lovelace_showcase.yaml`](../examples/lovelace_showcase.yaml).

---

## 5. Интеграция с E-Ink экранами (Inker / TRMNL / ESPHome / Tessera)

Интеграция автоматически создаёт диагностическую сущность **`sensor.<slug>_telemetry_hub`**, содержащую единый сбалансированный JSON-пакет (`< 12 КБ`, с запасом под лимит БД Recorder HA) со всеми актуальными значениями, нотацией `kp_notation` (`2+` / `3-`), 3/27-дневными прогнозами, 24-часовой историей сияний, вспышками, пятнами и солнечным ветром — больше не нужно вручную собирать `template:` сенсор в `configuration.yaml`!

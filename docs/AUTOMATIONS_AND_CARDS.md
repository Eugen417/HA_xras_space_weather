# Руководство по карточкам, геолокации и автоматизациям (`v4.0.0`)

## 1. Настройка произвольного населённого пункта в карточке

Любая из 4 карточек пакета (`space-weather-card`, `space-weather-storms-card`, `space-weather-solar-card`, `space-weather-aurora-card`) позволяет переопределить населённый пункт независимо от списка городов `xras.ru`:

- **`location_source: integration`** *(по умолчанию)* — берёт координаты и название из выбранной записи интеграции (при этом поле `city` позволяет задать любое отображаемое имя, например `Загородный дом`).
- **`location_source: ha_home`** — автоматически использует системные координаты вашего дома из настроек Home Assistant.
- **`location_source: entity`** — следит за вероятностью полярного сияния и темнотой неба по координатам сущности `person.*`, `zone.*`, `device_tracker.*` или `weather.*`.
- **`location_source: custom`** — позволяет выбрать любую точку Земли на интерактивной карте прямо в визуальном редакторе карточки:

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

- `frosted` — полупрозрачное матовое стекло в духе **visionOS** и **SmartPlex** с тонким внутренним бликом `0.5px` и живым космическим фоном.
- `acrylic` — глубокий тёмный акрил повышенной контрастности.
- `origami` — чистая тактильная карточка в эстетике **Origami**, адаптирующаяся к системной теме Home Assistant.

---

## 4. Блюпринты и голосовые сводки

В папке `blueprints/` поставляются 3 готовых блюпринта под Home Assistant `2026.9+`:

1. **`blueprints/automation/Eugen417/space_weather_telegram_alerts.yaml`** — уведомления в **Telegram Bot** (`notify.telegram_bot_*`) о начале магнитной бури, вероятности полярного сияния, вспышках `C/M/X` и ежедневная сводка с инлайн-кнопками получения живых снимков короны Солнца `171 Å` и карты овала сияний.
2. **`blueprints/automation/Eugen417/space_weather_vk_alerts.yaml`** — аналогичный блюпринт для **ВКонтакте (`vk_notify`)** со всплывающими снэкбарами и инлайн-клавиатурой.
3. **`blueprints/script/Eugen417/space_weather_yandex_station_briefing.yaml`** — голосовой скрипт для **Яндекс Станции (Алисы)** с приветствием по времени суток (`Доброе утро / день / вечер / ночь`).

Готовые YAML-примеры лежат в [`examples/yandex_station_briefing.yaml`](../examples/yandex_station_briefing.yaml) и [`examples/lovelace_showcase.yaml`](../examples/lovelace_showcase.yaml).

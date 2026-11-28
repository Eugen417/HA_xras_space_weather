# Примеры конфигурации дашбордов и голосовых сводок

**🇷🇺 Русский** | **🇬🇧 [English Examples](en/README.md)**

В этой папке собраны готовые YAML-примеры для быстрой настройки карточек дашборда и голосовых оповещений:

1. **[`lovelace_showcase.yaml`](lovelace_showcase.yaml)** — примеры размещения всех **4 карточек** (`space-weather-card`, `space-weather-storms-card`, `space-weather-solar-card`, `space-weather-aurora-card`) и **мини-бейджа** `space-weather-badge` в Секциях Home Assistant, включая выбор стилей подложки (`frosted` — Матовое стекло, `tinted` — Тёмный акрил, `theme` — Системная тема) и кастомные координаты загородного дома.
2. **[`yandex_station_briefing.yaml`](yandex_station_briefing.yaml)** — два готовых сценария голосовой сводки космической погоды для **Яндекс Станции (Алисы)**:
   - лаконичный вызов встроенного сервиса `xras_space_weather.announce_yandex_station` в 1 шаг;
   - полностью кастомизируемый Jinja2-скрипт с приветствием по времени суток.

Готовые чертежи для импорта в 1 клик (Telegram Bot, VK Notify, Яндекс Станция) находятся в **[`../blueprints/README.md`](../blueprints/README.md)**.

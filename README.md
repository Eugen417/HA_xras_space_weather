<div align="center">

<img src="custom_components/xras_space_weather/brand/icon@2x.png" alt="Space Weather IKI RAN" width="132" />

# 🌌 Space Weather IKI RAN `v4.1.0-beta.1`

[![Release](badges/release.svg)](https://github.com/Eugen417/HA_xras_space_weather/releases)
[![Home Assistant](badges/home_assistant.svg)](https://www.home-assistant.io/)
[![HACS](badges/hacs.svg)](https://hacs.xyz/)
[![Data](badges/iki_ran_api.svg)](https://xras.ru)
[![License](badges/license.svg)](LICENSE)

**🇬🇧 [English Documentation](README.en.md)** · **🔔 [Каталог Blueprints](blueprints/README.md)** · **⚙️ [Гид по карточкам](docs/AUTOMATIONS_AND_CARDS.md)** · **📂 [Примеры YAML](examples/README.md)**

Премиальная интеграция космической погоды для **Home Assistant `2026.9+`** на базе телеметрии **Лаборатории солнечной астрономии ИКИ РАН и ИСЗФ СО РАН (`xras.ru`)** и глобальной модели аврорального овала **OVATION-Prime (`1°×1°`)**. Включает модульный пакет из **4 стеклянных карточек и мини-бейджа** (3 стиля подложки: *Матовое стекло*, *Тёмный акрил*, *Системная тема*) с поддержкой **любого населённого пункта на карте мира**.

</div>

<p align="center">
  <img width="48%" alt="Универсальная карточка Космическая погода" src="docs/images/card_all_ru.png" />
  &nbsp;
  <img width="48%" alt="Карточка Магнитные бури" src="docs/images/card_storms_ru.png" />
</p>
<p align="center">
  <img width="48%" alt="Карточка Солнечная активность" src="docs/images/card_solar_ru.png" />
  &nbsp;
  <img width="48%" alt="Карточка Полярные сияния" src="docs/images/card_aurora_ru.png" />
</p>

---

## ✨ Главные возможности `v4.1`

- **Любой населённый пункт Земли (не только 399 городов `xras.ru`):**
  - В мастере настройки интеграции и прямо в визуальном редакторе карточек можно выбрать **системную локацию дома HA**, поставить точку на **любой посёлок / деревню / дачу на интерактивной карте**, привязаться к координатам **`person.*` / `zone.*`** или выбрать опорный город ИКИ РАН.
  - Точная вероятность наблюдения полярного сияния в зените (`%`) вычисляется билинейной интерполяцией по живой сетке `1°×1°` OVATION-Prime вместе с расчётом высоты Солнца и темноты неба (`dark_sky`).
- **Модульный фронтенд-пакет в одном бандле (9 языков интерфейса, `3–12` колонок Секций HA):**
  1. `custom:space-weather-card` — **Универсальная карточка (All-in-One)**: режимы `Вкладки`, `Витрина` и `Мини-плашка` с автоматической сменой живого фона при переключении стихий.
  2. `custom:space-weather-storms-card` — **Магнитные бури и прогноз**: 6 живых видео-фонов (`normal.mp4`, `g1.mp4`–`g5.mp4`), 3-часовая гистограмма `Kp`, полоса вероятностей бурь и переключение горизонта `24 часа / 27 дней`.
  3. `custom:space-weather-solar-card` — **Солнечная активность**: живая плазменная корона Солнца + переключение в 1 клик на реальные телескопические снимки **SDO/AIA `171 Å`** и **`HMI`** через авторизованный прокси HA, рентгеновский класс вспышек (`A/B/C/M/X`), поток `F10.7`, солнечный ветер (`км/с`, `Bz` нТл) и пятна.
  4. `custom:space-weather-aurora-card` — **Полярные сияния**: живые переливающиеся завесы северного сияния, выбор своих координат на карте, планетарный индекс `AI`, индикатор тёмного неба и карта овала ИКИ РАН.
  5. `custom:space-weather-badge` — **Мини-бейдж в шапку дашборда** (`Kp · Солнце · Сияния`).
- **Инженерный стандарт HA `2026.9+ / 2026.11+`:**
  - `0` внешних Python-зависимостей (чистая стандартная библиотека Python 3.13), `0` записей в `/config/www`, авторизованные HTTP-представления с `async_sign_path`, защита от ночных `null` в `00:00–03:00` и поддержка любых часовых поясов (`h00..h23`).
  - Полная готовность под HACS Default / HA Marketplace (`zip_release: true`, `xras_space_weather.zip`).

---

## 🚀 Установка и настройка

1. Установите репозиторий через **HACS → Интеграции** и перезапустите Home Assistant.
2. Перейдите в **Настройки → Устройства и службы → Добавить интеграцию → Space Weather IKI RAN**.
3. Выберите удобный режим геопозиции:
   - **Домашняя локация Home Assistant** — автоматически подхватывает координаты вашего дома;
   - **Любой свой населённый пункт / точка на карте** — интерактивный выбор любой деревни, дачи или города на карте мира;
   - **Справочник ИКИ РАН** — выбор одного из 399 опорных городов `xras.ru`.
4. Все 4 карточки и мини-бейдж регистрируются автоматически — откройте редактор дашборда и выберите нужную карточку **Космическая погода** в визуальном каталоге.

> ⚠️ **ВАЖНО при обновлении со старых версий (`v3.x` и ниже):**
> 1. **Удалите старые карточки** `space-weather-card` прежнего образца со своих дашбордов и добавьте обновлённые карточки из визуального каталога.
> 2. Перейдите в **Настройки → Панели управления → три точки (⋮) → Ресурсы** и **удалите все старые записи** вида `/api/xras_sw_static/space-weather-card.js?...`, `/hacsfiles/.../space-weather-card.js` или `/local/.../space-weather-card.js` *(в `v4.x` пакет карточек подключается автоматически без засорения раздела «Ресурсы»)*.
> 3. **Очистите кэш фронтенда:** нажмите `Ctrl+F5` (`Cmd+Shift+R` на macOS) в браузере, а в приложении Home Assistant Companion выполните *Настройки → Приложение Companion → Отладка → Сбросить кэш фронтенда*.

---

## 📊 Датчики и бинарные триггеры

### Сенсоры (`sensor.<slug>_*`, 18 сущностей)
| Сенсор | Ед. | Назначение |
|---|---|---|
| `kp_current` | `Kp` | Текущий геомагнитный индекс `Kp` (без ночных провалов в `00:00`, балл `2+`/`3-` в `kp_notation`) |
| `storm_level` | `enum` | Уровень по шкале `calm` (`G0`), `unsettled` (`Kp 4`), `g1`–`g5` |
| `kp_forecast_today` | `Kp` | Ожидаемый максимум `Kp` на сегодня |
| `kp_forecast_tomorrow` | `Kp` | Прогноз максимума `Kp` на завтра |
| `kp_max_24h` | `Kp` | Скользящий пик `Kp` на ближайшие 24 часа |
| `xras_storm_probability` | `%` | Вероятность геомагнитных возмущений / бури сегодня |
| `aurora_probability_local` | `%` | Вероятность полярного сияния в зените для вашей точки + `dark_sky` и 24ч кривая |
| `aurora_index_latest` | `AI` | Планетарный индекс мощности полярных сияний |
| `solar_xray_class` | — | Наглядный класс рентгеновского излучения Солнца (`A/B/C/M/X`, например `C3.9`) |
| `solar_flare_current_status` | — | Статус вспышечной активности и список вспышек за 24 часа |
| `solar_flare_last_info` | — | Сводка о последней зарегистрированной вспышке |
| `swv_current` | `km/s` | Скорость солнечного ветра + температура `166k K`, плотность, `Bt`/`Bz` и часовые графики |
| `sw_bz` | `nT` | Межпланетная компонента магнитного поля `Bz` (южный `-Bz` усиливает сияния) |
| `f10_forecast_today` | `sfu` | Индекс радиоизлучения Солнца `F10.7` |
| `sunspots_count` | — | Активные области солнечных пятен + суммарная площадь и ТОП-5 групп |
| `forecast27_max_kp` | `Kp` | Долгосрочный пик `Kp` и массив прогноза на 27 дней |
| `telemetry_hub` | `Kp` | **Диагностический JSON-хаб** для внешних экранов (*Inker / TRMNL / ESPHome / Tessera*) — все метрики и графики `< 12 КБ` в одной сущности без ручных `template:` сенсоров |
| `solar_xray_latest` | `W/m²` | Сырой поток рентгеновского излучения *(выключен по умолчанию)* |

### Бинарные сенсоры для автоматизаций (`binary_sensor.<slug>_*`)
- `magnetic_storm` — включается при `Kp >= storm_kp_threshold` (по умолчанию `5.0`, настраивается в **Параметрах** интеграции).
- `aurora_watch` — включается при вероятности сияния `>= aurora_prob_threshold` (по умолчанию `15%`).
- `strong_solar_flare` — включается при вспышках класса `>= flare_alert_class` (`C`, `M` или `X`).

---

## 🔔 Готовые Blueprints (Telegram, ВКонтакте, Яндекс Станция)

Подробное описание и локальная установка: **[`blueprints/README.md`](blueprints/README.md)**.

| Назначение | Чертёж | Быстрый импорт в Home Assistant |
|---|---|---|
| **Telegram Bot (`2026.9+`)** — бури, сияния, вспышки + инлайн-кнопки снимков `171 Å` и овала | [`space_weather_telegram_alerts.yaml`](blueprints/automation/Eugen417/space_weather_telegram_alerts.yaml) | [![Import Blueprint](https://my.home-assistant.io/badges/blueprint_import.svg)](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https%3A%2F%2Fgithub.com%2FEugen417%2FHA_xras_space_weather%2Fblob%2Fmain%2Fblueprints%2Fautomation%2FEugen417%2Fspace_weather_telegram_alerts.yaml) |
| **ВКонтакте (`VK Notify`)** — алерты, инлайн-клавиатура ВК и снэкбары | [`space_weather_vk_alerts.yaml`](blueprints/automation/Eugen417/space_weather_vk_alerts.yaml) | [![Import Blueprint](https://my.home-assistant.io/badges/blueprint_import.svg)](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https%3A%2F%2Fgithub.com%2FEugen417%2FHA_xras_space_weather%2Fblob%2Fmain%2Fblueprints%2Fautomation%2FEugen417%2Fspace_weather_vk_alerts.yaml) |
| **Яндекс Станция (Алиса)** — голосовая сводка с приветствием по времени суток | [`space_weather_yandex_station_briefing.yaml`](blueprints/script/Eugen417/space_weather_yandex_station_briefing.yaml) | [![Import Blueprint](https://my.home-assistant.io/badges/blueprint_import.svg)](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https%3A%2F%2Fgithub.com%2FEugen417%2FHA_xras_space_weather%2Fblob%2Fmain%2Fblueprints%2Fscript%2FEugen417%2Fspace_weather_yandex_station_briefing.yaml) |

- Готовые YAML-скрипты для Яндекс Станции: [`examples/yandex_station_briefing.yaml`](examples/yandex_station_briefing.yaml).

---

**Источники данных:** [Лаборатория солнечной астрономии ИКИ РАН и ИСЗФ СО РАН](https://xras.ru) · NOAA SWPC OVATION-Prime  
**Разработчик:** [@Eugen417](https://github.com/Eugen417)


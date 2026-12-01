<div align="center">

<img src="custom_components/xras_space_weather/brand/icon@2x.png" alt="Space Weather IKI RAN" width="132" />

# 🌌 Space Weather IKI RAN `v4.2.0`

[![Release](badges/release.svg)](https://github.com/Eugen417/HA_xras_space_weather/releases)
[![Home Assistant](badges/home_assistant.svg)](https://www.home-assistant.io/)
[![HACS](badges/hacs.svg)](https://hacs.xyz/)
[![Data](badges/iki_ran_api.svg)](https://xras.ru)
[![License](badges/license.svg)](LICENSE)

**🇬🇧 [English Documentation](README.en.md)** · **🔔 [Каталог Blueprints](blueprints/README.md)** · **⚙️ [Гид по карточкам](docs/AUTOMATIONS_AND_CARDS.md)** · **📂 [Примеры YAML](examples/README.md)**

Интеграция космической погоды для **Home Assistant (`2026.9+`)** на основе данных **Лаборатории солнечной астрономии ИКИ РАН и ИСЗФ СО РАН (`xras.ru`)** и модели аврорального овала **NOAA OVATION-Prime**. Включает 4 настраиваемые карточки дашборда, мини-бейдж, сервисы сводки и готовые блюпринты уведомлений.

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

## ✨ Возможности

- **Настройка локации и своего названия:**
  - Данные по геомагнитной обстановке и прогнозам бурь загружаются для выбранного (или автоматически подобранного ближайшего по часовому поясу и расстоянию) опорного города из справочника `xras.ru`.
  - В настройках интеграции и в каждой карточке можно задать **своё отображаемое название локации** (*например, «Дом», «Дача» или название вашего посёлка*), а также указать координаты (системный дом HA, точка на карте или сущность `person.*` / `zone.*`) для оценки вероятности сияний по сетке аврорального овала и расчёта темноты неба.
- **Пакет из 4 карточек и мини-бейджа (`3–12` колонок в Секциях HA, 9 языков интерфейса):**
  1. `custom:space-weather-card` — **Универсальная карточка**: вкладки *Бури / Солнце / Сияния*, единый экран или компактная строка.
  2. `custom:space-weather-storms-card` — **Магнитные бури и прогноз**: 6 видео-фонов (`normal.mp4`, `g1.mp4`–`g5.mp4`), 3-часовая гистограмма `Kp`, вероятности бурь и переключение `24 часа / 27 дней`.
  3. `custom:space-weather-solar-card` — **Солнечная активность**: анимация короны, переключение на актуальные снимки Солнца **SDO/AIA `171 Å`** и пятен **`HMI`**, режим **«Чистый кадр» (`👁`)** без перекрытия плашками и полноэкранный **HD-просмотрщик (`⤢`, `1024×1024` с зумом `1×/2×`)**, рентгеновский класс (`A/B/C/M/X`), поток `F10.7`, солнечный ветер (`км/с`, `Bz`) и пятна.
  4. `custom:space-weather-aurora-card` — **Полярные сияния**: анимация сияния, карта овала ИКИ РАН (с режимом «Чистый кадр» и полноэкранным HD-зумом), планетарный индекс `AI` и индикатор темноты неба.
  5. `custom:space-weather-badge` — **Мини-бейдж** в верхнюю панель дашборда (`Kp · Солнце · Сияния`).
  - Три стиля подложки: **Матовое стекло** (`frosted`), **Тёмный акрил** (`tinted`), **Системная тема** (`theme`).
- **Голосовые сводки и уведомления:** сервисы `get_briefing`, `announce_yandex_station`, `refresh` и готовые чертежи автоматизаций для **Telegram Bot**, **ВКонтакте (`VK Notify`)** и **Яндекс Станции**.

---

## 🚀 Установка и настройка

[![Open your Home Assistant instance and open a repository in the Marketplace.](https://my.home-assistant.io/badges/marketplace_repository.svg)](https://my.home-assistant.io/redirect/marketplace_repository/?repository=HA_xras_space_weather&category=integration&owner=Eugen417)

1. Установите интеграцию через **HACS → Интеграции** и перезапустите Home Assistant.
2. Перейдите в **Настройки → Устройства и службы → Добавить интеграцию → Space Weather IKI RAN**.
3. Выберите режим локации:
   - **Домашняя локация Home Assistant** — подставляет координаты и название вашего дома из настроек HA;
   - **Своя локация и координаты** — позволяет задать отображаемое название и точку на карте;
   - **Справочник ИКИ РАН** — выбор одного из 399 опорных городов `xras.ru`.
4. Откройте редактор дашборда — карточки **Космическая погода** и бейдж уже доступны в списке карточек.

> ⚠️ **При обновлении со старых версий (`v3.x` и ниже):**
> 1. Удалите старые карточки `space-weather-card` со своих дашбордов и добавьте новые из визуального каталога.
> 2. Откройте **Настройки → Панели управления → (⋮) → Ресурсы** и удалите старые записи `space-weather-card.js` (`/api/xras_sw_static/...`, `/hacsfiles/...`, `/local/...`).
> 3. Очистите кэш браузера (`Ctrl+F5` / `Cmd+Shift+R`) и кэш фронтенда в мобильном приложении Companion.

---

## 📊 Датчики, атрибуты и диагностика

Для каждой локации создаётся устройство с **18 сенсорами** и **3 бинарными сенсорами** для автоматизаций:

<p align="center">
  <img width="840" alt="Карточка службы и датчики Space Weather IKI RAN" src="docs/images/device_sensors_ru.png" />
</p>

### 1. Магнитосфера и прогнозы бурь (`sensor.<slug>_*`)
| Сенсор | Ед. | Описание и ключевые атрибуты |
|---|---|---|
| `kp_current` | `Kp` | Текущий индекс `Kp`. Атрибуты: `kp_notation` (`0`, `2+`, `3-`), `storm_level`, `status_text`, `history_3d`, `forecast_3d_array`, `forecast_month_next`. |
| `storm_level` | `enum` | Текстовый уровень активности: `calm` (*Спокойно G0*), `unsettled` (*Возмущения Kp 4*), `g1`–`g5`. |
| `kp_forecast_today` | `Kp` | Ожидаемый максимум `Kp` на текущие сутки. |
| `kp_forecast_tomorrow` | `Kp` | Ожидаемый максимум `Kp` на завтра. |
| `kp_max_24h` | `Kp` | Максимальный прогнозируемый `Kp` на ближайшие 24 часа. |
| `xras_storm_probability` | `%` | Суммарная вероятность возмущений и бури сегодня. Атрибуты: `prob_today_list` и `prob_tomorrow_list` (`[спокойно, возмущения, буря]`), `forecast_3d_array`. |
| `forecast27_max_kp` | `Kp` | Пик прогноза `Kp` на 27 дней. Атрибут: `forecast_array` (посуточный массив). |

### 2. Солнечная активность, ветер и пятна (`sensor.<slug>_*`)
| Сенсор | Ед. | Описание и ключевые атрибуты |
|---|---|---|
| `solar_xray_class` | — | Текущий рентгеновский класс излучения Солнца (`A`, `B`, `C`, `M`, `X`, например `B6.2` или `M1.4`). Атрибуты: `xray_flux`, `flares_items`, `sun_corona_proxy`, `sun_hmi_proxy`. |
| `solar_flare_current_status` | — | Статус вспышечной активности. Атрибуты: `flare_index`, `flare_summary`, `flares_list` (последние вспышки за 24 ч). |
| `solar_flare_last_info` | — | Краткая строка о последней зарегистрированной вспышке (класс, время и активная область). |
| `f10_forecast_today` | `sfu` | Индекс радиоизлучения Солнца на длине волны 10.7 см (`F10.7`). |
| `sunspots_count` | — | Число активных групп солнечных пятен. Атрибуты: `sunspots_total_area`, `sunspots_list` (ТОП-5 областей с площадью и магнитным типом). |
| `swv_current` | `km/s` | Скорость солнечного ветра. Атрибуты: `sw_temp`, `sw_temp_formatted` (`166k K`), `sw_density`, `sw_bt`, `sw_bz` и часовые массивы истории (`sw_history_v`, `sw_history_bz` и др.). |
| `sw_bz` | `nT` | Межпланетная компонента магнитного поля `Bz` (отрицательный южный `Bz` способствует геомагнитным бурям и сияниям). |
| `solar_xray_latest` | `W/m²` | Сырой поток рентгеновского излучения *(по умолчанию выключен в реестре объектов)*. |

### 3. Полярные сияния (`sensor.<slug>_*`)
| Сенсор | Ед. | Описание и ключевые атрибуты |
|---|---|---|
| `aurora_probability_local` | `%` | Оценка вероятности сияния в зените по сетке овала OVATION для заданных координат. Атрибуты: `dark_sky` (достаточно ли темно для наблюдения), `solar_elevation`, 24-часовая `history`, `aurora_map_proxy`. |
| `aurora_index_latest` | `AI` | Планетарный индекс активности полярных сияний. Атрибуты: `north_index`, `south_index`, `time`. |

### 4. Бинарные сенсоры (`binary_sensor.<slug>_*`) и Диагностика
- `magnetic_storm` — `on`, когда `Kp` достигает порога из настроек интеграции (по умолчанию `5.0`).
- `aurora_watch` — `on`, когда локальная вероятность сияния достигает заданного порога (по умолчанию `15%`).
- `strong_solar_flare` — `on`, если за сутки зафиксирована вспышка выбранного минимального класса (`C`, `M` или `X`, по умолчанию `M`).
- `sensor.<slug>_telemetry_hub` *(раздел «Диагностика»)* — собирает основные показатели и сжатые массивы графиков (`< 12 КБ`) в одной сущности для вывода на внешние экраны (*Inker / TRMNL / ESPHome / Tessera*) без создания дополнительных `template:` сенсоров.

---

## 🔔 Готовые Blueprints (Telegram, ВКонтакте, Яндекс Станция)

Подробное описание: **[`blueprints/README.md`](blueprints/README.md)** · Примеры YAML: **[`examples/README.md`](examples/README.md)**.

| Назначение | Чертёж | Импорт в Home Assistant |
|---|---|---|
| **Telegram Bot (`2026.9+`)** — бури, сияния, вспышки + кнопки снимков `171 Å` и овала | [`space_weather_telegram_alerts.yaml`](blueprints/automation/Eugen417/space_weather_telegram_alerts.yaml) | [![Import Blueprint](https://my.home-assistant.io/badges/blueprint_import.svg)](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https%3A%2F%2Fgithub.com%2FEugen417%2FHA_xras_space_weather%2Fblob%2Fmain%2Fblueprints%2Fautomation%2FEugen417%2Fspace_weather_telegram_alerts.yaml) |
| **ВКонтакте (`VK Notify`)** — оповещения, инлайн-кнопки ВК и снэкбары | [`space_weather_vk_alerts.yaml`](blueprints/automation/Eugen417/space_weather_vk_alerts.yaml) | [![Import Blueprint](https://my.home-assistant.io/badges/blueprint_import.svg)](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https%3A%2F%2Fgithub.com%2FEugen417%2FHA_xras_space_weather%2Fblob%2Fmain%2Fblueprints%2Fautomation%2FEugen417%2Fspace_weather_vk_alerts.yaml) |
| **Яндекс Станция (Алиса)** — голосовая сводка по времени суток | [`space_weather_yandex_station_briefing.yaml`](blueprints/script/Eugen417/space_weather_yandex_station_briefing.yaml) | [![Import Blueprint](https://my.home-assistant.io/badges/blueprint_import.svg)](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https%3A%2F%2Fgithub.com%2FEugen417%2FHA_xras_space_weather%2Fblob%2Fmain%2Fblueprints%2Fscript%2FEugen417%2Fspace_weather_yandex_station_briefing.yaml) |

---

**Источники данных:** [Лаборатория солнечной астрономии ИКИ РАН и ИСЗФ СО РАН](https://xras.ru) · NOAA SWPC OVATION-Prime  
**Разработчик:** [@Eugen417](https://github.com/Eugen417)


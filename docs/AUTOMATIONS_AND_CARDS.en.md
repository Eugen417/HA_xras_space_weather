# Cards, Geolocation & Automations Guide (`v4.2.0`)

**🇷🇺 [Русская версия](AUTOMATIONS_AND_CARDS.md)** | **🇬🇧 English**

---

## 1. Modular Dashboard Cards Suite

The bundled frontend module automatically registers **4 resizable Lovelace cards (`3–12` columns in Home Assistant Sections) + 1 header badge** without writing files to `/config/www`:

1. **`custom:space-weather-card` (`Space Weather: All-in-One`)** — combines magnetic storms, solar activity, and local aurora into a single card with 3 layout modes (`Segmented Tabs`, `Full Showcase`, `Compact Strip`) and automatic live background switching per tab.
2. **`custom:space-weather-storms-card` (`Space Weather: Magnetic Storms`)** — 6 live `.mp4` geomagnetic backgrounds (`normal.mp4`, `g1.mp4`–`g5.mp4`), 3-hour Kp bars, storm probability distribution, and a `24 Hours / 27 Days` forecast toggle.
3. **`custom:space-weather-solar-card` (`Space Weather: Solar Activity`)** — live animated solar plasma corona + 1-tap toggle to live **SDO/AIA `171 Å`** and **`HMI`** sunspot imagery via authenticated HA proxy, foreground **Clean Frame (`👁`)** & Top-Layer fullscreen **HD Lightbox (`⤢`, `1024×1024` with `1×/2×` zoom & pan)**, X-Ray flare class (`A/B/C/M/X`), `F10.7` radio flux, solar wind (`km/s`, `Bz` nT), sunspot count, and recent flares.
4. **`custom:space-weather-aurora-card` (`Space Weather: Aurora Borealis`)** — animated aurora curtains, local aurora oval probability (`%`) for custom coordinates, astronomical `dark_sky` / solar elevation badge, planetary `AI` index, and live oval map toggle with Clean Frame & HD Lightbox.
5. **`custom:space-weather-badge` (`Space Weather: Header Badge`)** — compact header pill (`Kp · Solar · Aurora`, `Kp`, `Aurora %`, or `Solar X-Ray`).

<p align="center">
  <img width="48%" alt="All-in-One Space Weather Card" src="images/card_all_ru.png" />
  &nbsp;
  <img width="48%" alt="Magnetic Storms Card" src="images/card_storms_ru.png" />
</p>
<p align="center">
  <img width="48%" alt="Solar Activity Card" src="images/card_solar_ru.png" />
  &nbsp;
  <img width="48%" alt="Aurora Borealis Card" src="images/card_aurora_ru.png" />
</p>

---

## 2. Custom Location Name & Coordinates in Cards

Every card allows customizing the displayed location name (geomagnetic forecasts come from the reference `xras.ru` city, while coordinates are used to estimate local aurora oval visibility and dark-sky status):

- **`location_source: integration`** *(default)* — uses the configured integration entry (you can still set `city` to display a custom location label).
- **`location_source: ha_home`** — uses Home Assistant's system home coordinates and name.
- **`location_source: entity`** — tracks coordinates from any `person.*`, `zone.*`, `device_tracker.*`, or `weather.*` entity.
- **`location_source: custom`** — set a custom location label and map coordinates directly in the card's visual editor:

```yaml
type: custom:space-weather-aurora-card
city: "Teriberka"
surface_style: frosted
location_source: custom
location:
  latitude: 69.1642
  longitude: 35.1436
live_background: true
```

---

## 3. Surface Styles & Multi-Language Support

- **`surface_style`:**
  - `frosted` — **Frosted Glass** (translucent glass surface with inner `0.5px` rim highlight and live cosmic backdrop);
  - `tinted` — **Dark Acrylic** (deep high-contrast dark acrylic);
  - `theme` — **Theme Default** (adapts cleanly to your active Home Assistant theme).
- **`language`:** `auto` (follows Home Assistant language) or manual override across **9 built-in languages**: `en`, `ru`, `uk`, `de`, `fr`, `es`, `it`, `pl`, `zh-Hans`.

---

## 4. Blueprints, Services & External Display Hub

- **Blueprints (`2026.9+`):** see **[`../blueprints/README.en.md`](../blueprints/README.en.md)** for one-click import buttons for **Telegram Bot**, **VK Notify**, and **Smart Speaker / Yandex Station TTS**.
- **YAML Examples:** ready-to-paste examples are available in **[`../examples/en/README.md`](../examples/en/README.md)**.
- **External Display Telemetry Hub (`sensor.<slug>_telemetry_hub`):** diagnostic entity providing a unified `< 12 KB` JSON attribute bundle (`kp_notation`, 3/27-day forecasts, 24h aurora curve, flares, sunspots, solar wind) for **E-Ink / Inker / TRMNL / ESPHome** displays without custom `template:` sensors.

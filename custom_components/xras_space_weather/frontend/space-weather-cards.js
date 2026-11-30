/**
 * Space Weather IKI RAN — Lovelace Cards & Header Badge v4.1.4-beta.1
 *
 * Registers 4 resizable Lovelace cards + 1 header badge:
 *   1. custom:space-weather-card         (All-in-One Card)
 *   2. custom:space-weather-storms-card  (Magnetic Storms & Kp Forecast)
 *   3. custom:space-weather-solar-card   (Solar Activity, Flares & Wind)
 *   4. custom:space-weather-aurora-card  (Aurora Borealis & Custom Location)
 *   5. custom:space-weather-badge        (Compact Header Badge)
 */

console.info(
  "%c 🌌 SPACE-WEATHER-SUITE %c v4.1.4-beta.1 ",
  "color:#fff;background:#151824;font-weight:700;padding:2px 6px;border-radius:4px 0 0 4px;",
  "color:#111;background:#38ef7d;font-weight:700;padding:2px 6px;border-radius:0 4px 4px 0;"
);

const MEDIA_BLOB_CACHE = new Map();
const MEDIA_INFLIGHT = new Map();
const AURORA_POINT_CACHE = new Map();
const STATIC_MEDIA_BASE = "/api/xras_space_weather/static/media";

function escapeHtml(val) {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

async function fetchAuthBlobUrl(hass, path) {
  if (!hass || !path) return "";
  const bucket = Math.floor(Date.now() / 300000);
  const key = `${path}@${bucket}`;
  if (MEDIA_BLOB_CACHE.has(key)) return MEDIA_BLOB_CACHE.get(key);
  if (MEDIA_INFLIGHT.has(key)) return MEDIA_INFLIGHT.get(key);

  const p = (async () => {
    try {
      const resp = hass.fetchWithAuth
        ? await hass.fetchWithAuth(path)
        : await fetch(path, { credentials: "same-origin" });
      if (!resp || !resp.ok) return "";
      const blob = await resp.blob();
      if (!blob || !blob.size) return "";
      const url = URL.createObjectURL(blob);
      MEDIA_BLOB_CACHE.set(key, url);
      while (MEDIA_BLOB_CACHE.size > 24) {
        const oldest = MEDIA_BLOB_CACHE.keys().next().value;
        const oldUrl = MEDIA_BLOB_CACHE.get(oldest);
        MEDIA_BLOB_CACHE.delete(oldest);
        if (oldUrl?.startsWith("blob:")) {
          try { URL.revokeObjectURL(oldUrl); } catch (_e) {}
        }
      }
      return url;
    } catch (_err) {
      return "";
    } finally {
      MEDIA_INFLIGHT.delete(key);
    }
  })();
  MEDIA_INFLIGHT.set(key, p);
  return p;
}

async function fetchCustomAuroraPoint(hass, lat, lon) {
  if (!hass || lat == null || lon == null || isNaN(lat) || isNaN(lon)) return null;
  const rLat = Number(lat).toFixed(2);
  const rLon = Number(lon).toFixed(2);
  const bucket = Math.floor(Date.now() / 300000);
  const key = `${rLat},${rLon}@${bucket}`;
  if (AURORA_POINT_CACHE.has(key)) return AURORA_POINT_CACHE.get(key);

  const path = `/api/xras_space_weather/aurora_point?lat=${encodeURIComponent(rLat)}&lon=${encodeURIComponent(rLon)}`;
  try {
    const resp = hass.fetchWithAuth
      ? await hass.fetchWithAuth(path)
      : await fetch(path, { credentials: "same-origin" });
    if (!resp || !resp.ok) return null;
    const data = await resp.json();
    AURORA_POINT_CACHE.set(key, data);
    if (AURORA_POINT_CACHE.size > 48) {
      AURORA_POINT_CACHE.delete(AURORA_POINT_CACHE.keys().next().value);
    }
    return data;
  } catch (_err) {
    return null;
  }
}

const I18N = {
  ru: {
    nativeName: "Русский",
    cardAll: "Космическая погода: Универсальная",
    descAll: "Сводная карточка магнитных бурь, солнечной активности и полярных сияний",
    cardStorms: "Космическая погода: Магнитные бури",
    descStorms: "Живой видео-фон G1–G5, почасовой индекс Kp и прогноз магнитных бурь на 3/27 дней",
    cardSolar: "Космическая погода: Солнечная активность",
    descSolar: "Корона Солнца 171Å / HMI, класс вспышек, солнечный ветер Bz и активные пятна",
    cardAurora: "Космическая погода: Полярные сияния",
    descAurora: "Анимированное сияние, вероятность для любого населённого пункта и контроль темноты неба",
    badgeName: "Космическая погода: Мини-бейдж",
    badgeDesc: "Компактная пилюля Kp, вспышек и сияний в шапку дашборда",
    secSummary: "Сводка",
    secStorms: "Бури",
    secSolar: "Солнце",
    secAurora: "Сияния",
    calm: "Спокойно (G0)",
    unsettled: "Возмущения (Kp 4)",
    g1: "Слабая буря (G1)",
    g2: "Умеренная буря (G2)",
    g3: "Сильная буря (G3)",
    g4: "Очень сильная (G4)",
    g5: "Экстремальная (G5)",
    now: "Сейчас",
    todayMax: "Макс. сегодня",
    tomorrow: "Завтра",
    max24h: "Пик 24ч",
    stormProb: "Вероятность бури",
    probCalm: "Спокойно",
    probDisturb: "Возмущ.",
    probStorm: "Буря",
    view24h: "24 часа",
    view27d: "27 дней",
    peak27: "пик",
    xrayClass: "Рентген",
    radioF10: "Поток F10.7",
    solarWind: "Солн. ветер",
    fieldBz: "Поле Bz",
    sunspots: "Пятна",
    groupsUnit: "обл.",
    recentFlares: "Последние вспышки",
    noFlares: "Сильных вспышек за сутки нет",
    auroraZenith: "Сияние в зените",
    auroraIndex: "Планетарный индекс AI",
    darkSkyYes: "Тёмное небо · видно",
    darkSkyNo: "Светло ({0}°)",
    sunViewAnim: "Плазма",
    sunView171: "171 Å",
    sunViewHmi: "HMI",
    auroraViewAnim: "Аврора",
    auroraViewMap: "Овал ИКИ",
    refresh: "Обновить данные",
    fold: "Свернуть / развернуть",
    locDefault: "Локация",
    kmPerSec: "км/с",
    nTesla: "нТл",
    sfuUnit: "сфу",
    edDevice: "Базовый сенсор Kp (автовыбор, если пусто)",
    edTitle: "Свой заголовок карточки (необязательно)",
    edCity: "Название населённого пункта (необязательно)",
    edLocSource: "Источник координат для полярного сияния",
    edLocIntegration: "Из настроек интеграции",
    edLocHaHome: "Системный дом Home Assistant",
    edLocEntity: "Сущность с координатами (person / zone)",
    edLocCustom: "Точка на карте",
    edLocEntityPick: "Сущность геопозиции",
    edLocMap: "Точка вашего населённого пункта на карте",
    edSurface: "Стиль подложки",
    edSurfFrosted: "Матовое стекло",
    edSurfTinted: "Тёмный акрил",
    edSurfTheme: "Системная тема",
    edLayout: "Режим компоновки",
    edLayTabs: "Вкладки (компактно)",
    edLayShowcase: "Витрина (всё на одном экране)",
    edLayCompact: "Мини-плашка",
    edLang: "Язык карточки",
    edLiveBg: "Живой анимированный / видео фон",
    edFolded: "Сворачивать при открытии",
    edBadgeMode: "Режим мини-бейджа"
  },
  en: {
    nativeName: "English",
    cardAll: "Space Weather: All-in-One",
    descAll: "Combined card for magnetic storms, solar activity & aurora with live backgrounds",
    cardStorms: "Space Weather: Magnetic Storms",
    descStorms: "Live G1–G5 video background, 3-hour Kp bars & 3/27-day storm forecast",
    cardSolar: "Space Weather: Solar Activity",
    descSolar: "171Å / HMI solar corona, X-Ray flare class, Bz solar wind & active sunspots",
    cardAurora: "Space Weather: Aurora Borealis",
    descAurora: "Animated aurora curtain, exact probability for any settlement & dark-sky check",
    badgeName: "Space Weather: Header Badge",
    badgeDesc: "Compact Kp, X-Ray & aurora pill badge for dashboard headers",
    secSummary: "Summary",
    secStorms: "Storms",
    secSolar: "Solar",
    secAurora: "Aurora",
    calm: "Quiet (G0)",
    unsettled: "Unsettled (Kp 4)",
    g1: "Minor Storm (G1)",
    g2: "Moderate Storm (G2)",
    g3: "Strong Storm (G3)",
    g4: "Severe Storm (G4)",
    g5: "Extreme Storm (G5)",
    now: "Now",
    todayMax: "Max Today",
    tomorrow: "Tomorrow",
    max24h: "24h Peak",
    stormProb: "Storm Probability",
    probCalm: "Quiet",
    probDisturb: "Unsettl.",
    probStorm: "Storm",
    view24h: "24 Hours",
    view27d: "27 Days",
    peak27: "max",
    xrayClass: "X-Ray",
    radioF10: "F10.7 Flux",
    solarWind: "Solar Wind",
    fieldBz: "IMF Bz",
    sunspots: "Sunspots",
    groupsUnit: "reg.",
    recentFlares: "Recent Solar Flares",
    noFlares: "No strong flares in the last 24h",
    auroraZenith: "Zenith Aurora",
    auroraIndex: "Planetary AI Index",
    darkSkyYes: "Dark sky · visible",
    darkSkyNo: "Daylight ({0}°)",
    sunViewAnim: "Corona",
    sunView171: "171 Å",
    sunViewHmi: "HMI",
    auroraViewAnim: "Aurora",
    auroraViewMap: "Oval Map",
    refresh: "Refresh telemetry",
    fold: "Fold / unfold",
    locDefault: "Location",
    kmPerSec: "km/s",
    nTesla: "nT",
    sfuUnit: "sfu",
    edDevice: "Source Kp entity (auto-detected if empty)",
    edTitle: "Custom card title (optional)",
    edCity: "Custom settlement name (optional)",
    edLocSource: "Location source for aurora calculation",
    edLocIntegration: "Integration device location",
    edLocHaHome: "Home Assistant home coordinates",
    edLocEntity: "Location entity (person / zone)",
    edLocCustom: "Custom point on map",
    edLocEntityPick: "Location entity",
    edLocMap: "Pick your settlement on map",
    edSurface: "Surface style",
    edSurfFrosted: "Frosted Glass",
    edSurfTinted: "Dark Acrylic",
    edSurfTheme: "Theme Default",
    edLayout: "Card layout",
    edLayTabs: "Segmented Tabs",
    edLayShowcase: "Full Showcase (single page)",
    edLayCompact: "Compact Strip",
    edLang: "Card language",
    edLiveBg: "Enable live animated / video background",
    edFolded: "Start collapsed",
    edBadgeMode: "Badge metric mode"
  },
  uk: { nativeName: "Українська", secSummary: "Зведення", secStorms: "Бурі", secSolar: "Сонце", secAurora: "Сяйво", calm: "Спокійно (G0)", unsettled: "Збурення (Kp 4)", g1: "Слабка буря (G1)", g2: "Помірна буря (G2)", g3: "Сильна буря (G3)", g4: "Дуже сильна (G4)", g5: "Екстремальна (G5)", now: "Зараз", todayMax: "Макс. сьогодні", tomorrow: "Завтра", stormProb: "Ймовірність бурі", solarWind: "Сонячний вітер", auroraZenith: "Полярне сяйво", darkSkyYes: "Темне небо · видно" },
  de: { nativeName: "Deutsch", secSummary: "Übersicht", secStorms: "Stürme", secSolar: "Sonne", secAurora: "Polarlicht", calm: "Ruhig (G0)", unsettled: "Unruhig (Kp 4)", g1: "Schwacher Sturm (G1)", g2: "Mäßiger Sturm (G2)", g3: "Starker Sturm (G3)", g4: "Schwerer Sturm (G4)", g5: "Extremer Sturm (G5)", now: "Jetzt", todayMax: "Max. heute", tomorrow: "Morgen", stormProb: "Sturmwahrscheinlichkeit", solarWind: "Sonnenwind", auroraZenith: "Polarlicht Zenit", darkSkyYes: "Dunkler Himmel · sichtbar" },
  fr: { nativeName: "Français", secSummary: "Résumé", secStorms: "Tempêtes", secSolar: "Soleil", secAurora: "Aurores", calm: "Calme (G0)", unsettled: "Agité (Kp 4)", g1: "Tempête mineure (G1)", g2: "Modérée (G2)", g3: "Forte (G3)", g4: "Sévère (G4)", g5: "Extrême (G5)", now: "Maintenant", todayMax: "Max. aujourd'hui", tomorrow: "Demain", stormProb: "Probabilité d'orage", solarWind: "Vent solaire", auroraZenith: "Aurore au zénith", darkSkyYes: "Ciel sombre · visible" },
  es: { nativeName: "Español", secSummary: "Resumen", secStorms: "Tormentas", secSolar: "Sol", secAurora: "Auroras", calm: "Calma (G0)", unsettled: "Inestable (Kp 4)", g1: "Tormenta menor (G1)", g2: "Moderada (G2)", g3: "Fuerte (G3)", g4: "Severa (G4)", g5: "Extrema (G5)", now: "Ahora", todayMax: "Máx. hoy", tomorrow: "Mañana", stormProb: "Probabilidad de tormenta", solarWind: "Viento solar", auroraZenith: "Aurora cenital", darkSkyYes: "Cielo oscuro · visible" },
  it: { nativeName: "Italiano", secSummary: "Riepilogo", secStorms: "Tempeste", secSolar: "Sole", secAurora: "Aurore", calm: "Calmo (G0)", unsettled: "Instabile (Kp 4)", g1: "Tempesta minore (G1)", g2: "Moderata (G2)", g3: "Forte (G3)", g4: "Severa (G4)", g5: "Estrema (G5)", now: "Ora", todayMax: "Max oggi", tomorrow: "Domani", stormProb: "Probabilità tempesta", solarWind: "Vento solare", auroraZenith: "Aurora allo zenit", darkSkyYes: "Cielo buio · visibile" },
  pl: { nativeName: "Polski", secSummary: "Podsumowanie", secStorms: "Burze", secSolar: "Słońce", secAurora: "Zorza", calm: "Spokojnie (G0)", unsettled: "Zaburzenia (Kp 4)", g1: "Słaba burza (G1)", g2: "Umiarkowana (G2)", g3: "Silna (G3)", g4: "Bardzo silna (G4)", g5: "Ekstremalna (G5)", now: "Teraz", todayMax: "Maks. dziś", tomorrow: "Jutro", stormProb: "Prawdopodobieństwo burzy", solarWind: "Wiatr słoneczny", auroraZenith: "Zorza w zenicie", darkSkyYes: "Ciemne niebo · widoczna" },
  "zh-Hans": { nativeName: "简体中文", secSummary: "概览", secStorms: "磁暴", secSolar: "太阳", secAurora: "极光", calm: "平静 (G0)", unsettled: "扰动 (Kp 4)", g1: "弱磁暴 (G1)", g2: "中等磁暴 (G2)", g3: "强磁暴 (G3)", g4: "严重磁暴 (G4)", g5: "极强磁暴 (G5)", now: "当前", todayMax: "今日峰值", tomorrow: "明日", stormProb: "磁暴概率", solarWind: "太阳风", auroraZenith: "天顶极光", darkSkyYes: "夜空晴暗 · 可见" }
};
function resolveLang(hass, cfgLang) {
  if (cfgLang && cfgLang !== "auto" && I18N[cfgLang]) return cfgLang;
  const haEl = typeof document !== "undefined" ? document.querySelector("home-assistant") : null;
  const raw = String(
    hass?.language ||
      hass?.locale?.language ||
      haEl?.hass?.language ||
      (typeof navigator !== "undefined" ? navigator.language : "en") ||
      "en"
  );
  if (raw.toLowerCase().startsWith("zh")) return "zh-Hans";
  const short = raw.slice(0, 2).toLowerCase();
  return I18N[short] ? short : "en";
}

function tr(lang, key, ...args) {
  const str = I18N[lang]?.[key] ?? I18N.en[key] ?? key;
  return args.reduce((acc, v, idx) => acc.replace(`{${idx}}`, String(v ?? "")), str);
}

function findPrimaryKpEntity(hass, configuredEntity) {
  const states = hass?.states;
  if (!states) return "";
  if (configuredEntity && states[configuredEntity]) return configuredEntity;
  for (const [eid, st] of Object.entries(states)) {
    if (eid.startsWith("sensor.") && eid.endsWith("_kp_current") && st?.attributes?.location_slug) {
      return eid;
    }
  }
  for (const eid of Object.keys(states)) {
    if (eid.startsWith("sensor.") && eid.includes("kp_current")) return eid;
  }
  return "";
}

function resolveXrasBundle(hass, config) {
  const states = hass?.states || {};
  const kpId = findPrimaryKpEntity(hass, config?.entity || config?.entity_kp_current);
  const kpObj = kpId ? states[kpId] : null;
  const slug = kpObj?.attributes?.location_slug || kpObj?.attributes?.city_alias || "";
  const entryId = kpObj?.attributes?.entry_id || "";

  const pick = (suffix) => {
    const legacyCfg = config?.[`entity_${suffix}`];
    if (legacyCfg && states[legacyCfg]) return states[legacyCfg];
    if (slug && states[`sensor.${slug}_${suffix}`]) return states[`sensor.${slug}_${suffix}`];
    for (const [eid, st] of Object.entries(states)) {
      if (!eid.startsWith("sensor.")) continue;
      if (entryId && st?.attributes?.entry_id === entryId && eid.endsWith(`_${suffix}`)) return st;
    }
    for (const [eid, st] of Object.entries(states)) {
      if (eid.startsWith("sensor.") && eid.endsWith(`_${suffix}`)) return st;
    }
    return null;
  };

  return {
    entryId,
    slug,
    kp: kpObj || pick("kp_current"),
    kpToday: pick("kp_forecast_today"),
    kpTmrw: pick("kp_forecast_tomorrow"),
    kp24h: pick("kp_max_24h"),
    kp27: pick("forecast27_max_kp"),
    stormProb: pick("xras_storm_probability"),
    auroraProb: pick("aurora_probability_local"),
    auroraIdx: pick("aurora_index_latest"),
    xrayClass: pick("solar_xray_class"),
    flareStatus: pick("solar_flare_current_status"),
    flareLast: pick("solar_flare_last_info"),
    f10: pick("f10_forecast_today"),
    sunspots: pick("sunspots_count"),
    swv: pick("swv_current"),
    swBz: pick("sw_bz"),
  };
}

function openMoreInfo(node, entityId) {
  if (!node || !entityId) return;
  node.dispatchEvent(
    new CustomEvent("hass-more-info", {
      detail: { entityId },
      bubbles: true,
      composed: true,
    })
  );
}

function kpColor(kpVal) {
  const n = parseFloat(kpVal);
  if (isNaN(n) || n < 4) return "#32d74b";
  if (n < 5) return "#ffd60a";
  if (n < 6) return "#ff9f0a";
  if (n < 7) return "#ff6b22";
  if (n < 8) return "#ff3b30";
  return "#bf5af2";
}

function kpVideoUrl(kpVal) {
  const n = parseFloat(kpVal);
  if (isNaN(n) || n < 5) return `${STATIC_MEDIA_BASE}/normal.mp4`;
  if (n >= 9) return `${STATIC_MEDIA_BASE}/g5.mp4`;
  if (n >= 8) return `${STATIC_MEDIA_BASE}/g4.mp4`;
  if (n >= 7) return `${STATIC_MEDIA_BASE}/g3.mp4`;
  if (n >= 6) return `${STATIC_MEDIA_BASE}/g2.mp4`;
  return `${STATIC_MEDIA_BASE}/g1.mp4`;
}

function kpLabel(lang, kpVal) {
  const n = parseFloat(kpVal);
  if (isNaN(n) || n < 4) return tr(lang, "calm");
  if (n < 5) return tr(lang, "unsettled");
  if (n < 6) return tr(lang, "g1");
  if (n < 7) return tr(lang, "g2");
  if (n < 8) return tr(lang, "g3");
  if (n < 9) return tr(lang, "g4");
  return tr(lang, "g5");
}

const SUITE_STYLES = `
  :host {
    display: block;
    height: 100%;
    --sw-radius: var(--ha-card-border-radius, 22px);
    --sw-rim: 0.5px 0.5px 1px 0px rgba(255, 255, 255, 0.38) inset,
              -0.5px -0.5px 1px 0px rgba(255, 255, 255, 0.10) inset;
    --sw-pill-bg: rgba(255, 255, 255, 0.13);
    --sw-pill-hover: rgba(255, 255, 255, 0.23);
    --sw-tile-bg: rgba(16, 18, 28, 0.46);
    --sw-accent: #38ef7d;
  }
  ha-card.sw-card {
    position: relative;
    overflow: hidden;
    height: 100%;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    border-radius: var(--sw-radius);
    background: var(--ha-card-background, rgba(18, 20, 30, 0.58));
    backdrop-filter: var(--ha-card-backdrop-filter, blur(22px) saturate(1.48));
    -webkit-backdrop-filter: var(--ha-card-backdrop-filter, blur(22px) saturate(1.48));
    box-shadow: var(--ha-card-box-shadow, var(--sw-rim), 0 10px 28px rgba(0, 0, 0, 0.22));
    border: var(--ha-card-border-width, 0px) solid var(--ha-card-border-color, rgba(255,255,255,0.14));
    color: #f5f5f7;
    padding: 12px 14px;
    transition: padding 0.24s cubic-bezier(0.22, 1, 0.36, 1);
  }
  ha-card.sw-card.surface-tinted,
  ha-card.sw-card.surface-acrylic {
    background: rgba(10, 12, 20, 0.82);
    backdrop-filter: blur(28px) saturate(1.65);
    -webkit-backdrop-filter: blur(28px) saturate(1.65);
  }
  ha-card.sw-card.surface-theme,
  ha-card.sw-card.surface-origami {
    background: var(--ha-card-background, var(--card-background-color, #1c1d24));
    color: var(--primary-text-color, #f5f5f7);
    --sw-tile-bg: color-mix(in srgb, var(--primary-text-color, #fff) 7%, transparent);
    --sw-pill-bg: color-mix(in srgb, var(--primary-text-color, #fff) 10%, transparent);
    --sw-pill-hover: color-mix(in srgb, var(--primary-text-color, #fff) 18%, transparent);
  }
  ha-card.sw-card.is-folded {
    padding: 9px 14px;
    justify-content: center;
  }

  /* Live Ambient Stage */
  .sw-stage {
    position: absolute;
    inset: 0;
    overflow: hidden;
    pointer-events: none;
    z-index: 0;
    border-radius: inherit;
  }
  .sw-stage::after {
    content: "";
    position: absolute;
    inset: 0;
    background: linear-gradient(
      180deg,
      rgba(9, 11, 18, 0.34) 0%,
      rgba(9, 11, 18, 0.56) 48%,
      rgba(9, 11, 18, 0.84) 100%
    );
  }
  ha-card.sw-card.surface-theme .sw-stage,
  ha-card.sw-card.surface-origami .sw-stage { opacity: 0.22; }
  .sw-bg-video, .sw-bg-img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    opacity: 0.78;
    transition: opacity 0.45s ease;
  }
  .sw-bg-img { object-fit: contain; background: radial-gradient(circle, #180c04 0%, #05060b 78%); opacity: 0.9; }

  /* Procedural Solar Corona */
  .sw-bg-solar {
    position: absolute;
    inset: -20%;
    background:
      radial-gradient(circle at 82% 22%, var(--solar-core, rgba(255, 186, 56, 0.82)) 0%, var(--solar-corona, rgba(255, 94, 0, 0.36)) 26%, rgba(12, 10, 20, 0.94) 66%),
      radial-gradient(circle at 20% 80%, rgba(255, 115, 0, 0.16), transparent 55%);
    animation: sw-solar-pulse 7s ease-in-out infinite alternate;
  }
  @keyframes sw-solar-pulse {
    0% { transform: scale(1) rotate(0deg); filter: saturate(1.1); }
    100% { transform: scale(1.07) rotate(2deg); filter: saturate(1.38); }
  }

  /* Procedural Aurora Borealis Curtain */
  .sw-bg-aurora {
    position: absolute;
    inset: 0;
    background: linear-gradient(180deg, #050814 0%, #091526 60%, #070b14 100%);
  }
  .sw-aurora-ribbon {
    position: absolute;
    inset: -35% -20%;
    background:
      radial-gradient(ellipse 65% 38% at 30% 28%, rgba(48, 255, 148, var(--aurora-alpha, 0.45)), transparent 70%),
      radial-gradient(ellipse 60% 34% at 72% 36%, rgba(0, 212, 255, calc(var(--aurora-alpha, 0.45) * 0.85)), transparent 72%),
      radial-gradient(ellipse 55% 30% at 52% 18%, rgba(182, 68, 255, calc(var(--aurora-alpha, 0.45) * 0.65)), transparent 75%);
    filter: blur(22px) saturate(1.4);
    animation: sw-aurora-wave 9s ease-in-out infinite alternate;
  }
  @keyframes sw-aurora-wave {
    0% { transform: translate3d(-4%, -2%, 0) skewX(-6deg) scaleY(0.95); }
    100% { transform: translate3d(5%, 3%, 0) skewX(7deg) scaleY(1.12); }
  }

  /* Header & Controls */
  .sw-head {
    position: relative;
    z-index: 2;
    display: flex;
    align-items: center;
    gap: 9px;
    min-height: 32px;
  }
  .sw-icon-orb {
    width: 32px;
    height: 32px;
    border-radius: 999px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    background: color-mix(in srgb, var(--sw-accent) 28%, rgba(255,255,255,0.14));
    box-shadow: var(--sw-rim);
    color: #fff;
    cursor: pointer;
  }
  .sw-icon-orb ha-icon { --mdc-icon-size: 18px; }
  .sw-titles { flex: 1; min-width: 0; cursor: pointer; }
  .sw-title {
    font-size: 13.5px;
    font-weight: 600;
    letter-spacing: -0.01em;
    line-height: 1.2;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .sw-sub {
    font-size: 11px;
    opacity: 0.76;
    display: flex;
    align-items: center;
    gap: 5px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    margin-top: 1px;
  }
  .sw-dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    flex-shrink: 0;
    box-shadow: 0 0 6px currentColor;
  }
  .sw-controls { display: flex; align-items: center; gap: 5px; flex-shrink: 0; }
  .sw-pill {
    appearance: none;
    border: none;
    outline: none;
    height: 27px;
    border-radius: 999px;
    background: var(--sw-pill-bg);
    box-shadow: var(--sw-rim);
    color: inherit;
    font-family: inherit;
    font-size: 11px;
    font-weight: 600;
    padding: 0 9px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
    cursor: pointer;
    backdrop-filter: blur(10px);
    -webkit-backdrop-filter: blur(10px);
    transition: background 0.16s ease, transform 0.14s ease;
  }
  .sw-pill.icon-only { width: 27px; padding: 0; }
  .sw-pill ha-icon { --mdc-icon-size: 15px; }
  .sw-pill:hover { background: var(--sw-pill-hover); }
  .sw-pill:active { transform: scale(0.93); }
  .sw-pill.active {
    background: color-mix(in srgb, var(--sw-accent) 34%, rgba(255,255,255,0.18));
    color: #fff;
  }
  .sw-pill.spinning ha-icon { animation: sw-spin 0.7s linear infinite; }
  @keyframes sw-spin { to { transform: rotate(360deg); } }

  /* Collapsible Body */
  .sw-fold {
    position: relative;
    z-index: 2;
    display: grid;
    grid-template-rows: 1fr;
    flex: 1;
    min-height: 0;
    margin-top: 10px;
    opacity: 1;
    transition: grid-template-rows 0.26s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.2s ease, margin-top 0.22s ease;
  }
  .sw-fold.folded {
    grid-template-rows: 0fr;
    margin-top: 0;
    opacity: 0;
    pointer-events: none;
  }
  .sw-fold-inner {
    overflow: hidden;
    display: flex;
    flex-direction: column;
    gap: 9px;
    min-height: 0;
  }

  /* Segmented Tabs */
  .sw-seg {
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: 1fr;
    gap: 4px;
    padding: 3px;
    border-radius: 999px;
    background: rgba(10, 12, 20, 0.42);
    box-shadow: var(--sw-rim);
    backdrop-filter: blur(12px);
    -webkit-backdrop-filter: blur(12px);
  }
  .sw-seg-btn {
    border: none;
    background: transparent;
    color: rgba(245, 245, 247, 0.72);
    font-family: inherit;
    font-size: 11.5px;
    font-weight: 600;
    height: 26px;
    border-radius: 999px;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
    transition: background 0.18s ease, color 0.18s ease;
  }
  .sw-seg-btn ha-icon { --mdc-icon-size: 14px; }
  .sw-seg-btn.active {
    background: rgba(255, 255, 255, 0.20);
    box-shadow: var(--sw-rim);
    color: #fff;
  }

  /* Hero Metric Overlay */
  .sw-hero {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 10px;
    padding: 4px 2px 2px;
    cursor: pointer;
  }
  .sw-hero-big {
    font-size: 36px;
    font-weight: 700;
    line-height: 0.98;
    letter-spacing: -0.03em;
    text-shadow: 0 2px 12px rgba(0, 0, 0, 0.45);
  }
  .sw-hero-unit { font-size: 14px; font-weight: 600; opacity: 0.78; margin-left: 3px; }
  .sw-hero-chip {
    padding: 4px 10px;
    border-radius: 999px;
    font-size: 11.5px;
    font-weight: 600;
    background: rgba(12, 14, 22, 0.56);
    box-shadow: var(--sw-rim);
    backdrop-filter: blur(10px);
    -webkit-backdrop-filter: blur(10px);
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  /* Glass Metric Grid */
  .sw-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(98px, 1fr));
    gap: 7px;
  }
  .sw-stat {
    padding: 8px 10px;
    border-radius: 14px;
    background: var(--sw-tile-bg);
    box-shadow: var(--sw-rim);
    backdrop-filter: blur(12px);
    -webkit-backdrop-filter: blur(12px);
    cursor: pointer;
    transition: transform 0.15s ease, background 0.15s ease;
  }
  .sw-stat:hover { transform: translateY(-1px); background: rgba(255, 255, 255, 0.13); }
  .sw-stat-lbl { font-size: 10.5px; opacity: 0.72; line-height: 1.2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .sw-stat-val { font-size: 15px; font-weight: 700; margin-top: 2px; line-height: 1.2; }

  /* Kp Bar Chart & Storm Probabilities */
  .sw-chart-box {
    padding: 9px 10px 7px;
    border-radius: 14px;
    background: var(--sw-tile-bg);
    box-shadow: var(--sw-rim);
    backdrop-filter: blur(12px);
    -webkit-backdrop-filter: blur(12px);
  }
  .sw-chart-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 6px;
    font-size: 11px;
    font-weight: 600;
    opacity: 0.86;
    margin-bottom: 7px;
  }
  .sw-hz-readout {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    min-width: 0;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .sw-bars {
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: minmax(0, 1fr);
    gap: 4px;
    height: 54px;
    align-items: end;
  }
  .sw-bars.is-27d {
    gap: 2px;
    height: 60px;
  }
  .sw-bar-col { display: flex; flex-direction: column; align-items: center; height: 100%; justify-content: flex-end; gap: 3px; min-width: 0; }
  .sw-bars.is-27d .sw-bar-col { cursor: pointer; user-select: none; -webkit-tap-highlight-color: transparent; }
  .sw-bar-fill { width: 100%; max-width: 18px; border-radius: 5px 5px 2px 2px; min-height: 4px; transition: height 0.3s ease; }
  .sw-bars.is-27d .sw-bar-fill {
    max-width: 12px;
    border-radius: 3px 3px 1px 1px;
    opacity: 0.88;
    transition: height 0.3s ease, opacity 0.14s ease, transform 0.14s ease, box-shadow 0.14s ease;
  }
  .sw-bars.is-27d .sw-bar-col:hover .sw-bar-fill,
  .sw-bars.is-27d .sw-bar-col.is-sel .sw-bar-fill {
    opacity: 1;
    transform: scaleY(1.05);
    box-shadow: 0 0 8px rgba(255, 255, 255, 0.45);
  }
  .sw-bar-lbl { font-size: 9px; opacity: 0.68; line-height: 1; }
  .sw-bars.is-27d .sw-bar-lbl {
    width: 0;
    height: 9px;
    display: flex;
    justify-content: center;
    font-size: 8.5px;
    white-space: nowrap;
    overflow: visible;
  }
  .sw-bars.is-27d .sw-bar-col.is-sel .sw-bar-lbl { opacity: 1; font-weight: 700; }
  .sw-prob-bar { display: flex; height: 7px; border-radius: 999px; overflow: hidden; background: rgba(255,255,255,0.08); margin-top: 5px; }
  .sw-prob-legend { display: flex; justify-content: space-between; font-size: 10px; opacity: 0.8; margin-top: 4px; gap: 6px; flex-wrap: wrap; }
  .sw-list { display: flex; flex-direction: column; gap: 5px; }
  .sw-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 6px 10px;
    border-radius: 11px;
    background: var(--sw-tile-bg);
    box-shadow: var(--sw-rim);
    font-size: 11.5px;
  }
  .sw-tag {
    padding: 1px 7px;
    border-radius: 999px;
    font-weight: 700;
    font-size: 10.5px;
    background: rgba(255, 255, 255, 0.15);
  }
`;
function extractHourlyBars(forecast3d, history3d) {
  const out = [];
  const src = Array.isArray(forecast3d) && forecast3d.length ? forecast3d.slice().reverse() : history3d || [];
  for (const day of src.slice(0, 2)) {
    if (!day || typeof day !== "object") continue;
    const keys = Object.keys(day).filter((k) => /^h\d{2}$/.test(k)).sort();
    for (const k of keys) {
      const v = parseFloat(String(day[k]).replace(",", "."));
      if (!isNaN(v) && v >= 0 && v < 15) {
        out.push({ lbl: k.slice(1), val: v });
      }
    }
  }
  return out.slice(0, 8);
}

function formatShortDayLabel(isoDate, lang) {
  const raw = String(isoDate || "").slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    try {
      const dt = new Date(`${raw}T12:00:00Z`);
      if (!isNaN(dt.getTime())) {
        const locTag = lang === "zh-Hans" ? "zh-CN" : lang || "en";
        return new Intl.DateTimeFormat(locTag, {
          day: "numeric",
          month: "short",
          timeZone: "UTC",
        }).format(dt);
      }
    } catch (_e) {}
    return `${raw.slice(8, 10)}.${raw.slice(5, 7)}`;
  }
  return raw;
}

function extract27DayBars(rawList, refIsoDate) {
  if (!Array.isArray(rawList) || !rawList.length) return [];
  const valid = rawList
    .filter((d) => d && typeof d === "object" && d.time)
    .slice()
    .sort((a, b) => String(a.time || "").localeCompare(String(b.time || "")));
  const ref = String(refIsoDate || "").slice(0, 10);
  const fromToday = /^\d{4}-\d{2}-\d{2}$/.test(ref)
    ? valid.filter((d) => String(d.time || "").slice(0, 10) >= ref)
    : valid;
  const days = (fromToday.length >= 20 ? fromToday : valid).slice(0, 27);
  const total = days.length;
  return days.map((d, idx) => {
    const date = String(d.time || "").slice(0, 10);
    const parsed = parseFloat(String(d.max_kp ?? "").replace(",", "."));
    const val = !isNaN(parsed) && parsed >= 0 ? parsed : 0;
    const showLbl = idx === total - 1 || (idx % 3 === 0 && total - 1 - idx >= 2);
    return {
      idx,
      date,
      lbl: date.slice(8, 10),
      showLbl,
      val,
    };
  });
}

class SpaceWeatherBaseGlassCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._config = {};
    this._hass = null;
    this._folded = false;
    this._spinning = false;
    this._activeTab = "summary";
    this._forecastHorizon = "24h";
    this._selected27Idx = null;
    this._sunMediaMode = "anim"; // anim | 171 | hmi
    this._auroraMediaMode = "anim"; // anim | map
    this._customPoint = null;
    this._lastPointKey = "";
    this._lastSig = "";
  }

  get lang() {
    return resolveLang(this._hass, this._config.language);
  }

  setConfig(config) {
    if (!config) throw new Error("Invalid configuration");
    const legacyLayout = config.layout === "classic" ? "showcase" : config.layout;
    this._config = {
      surface_style: "frosted",
      layout: legacyLayout || "tabs",
      location_source: "integration",
      live_background: true,
      start_folded: false,
      language: "auto",
      ...config,
    };
    this._folded = Boolean(this._config.start_folded);
    this._lastSig = "";
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
    const b = resolveXrasBundle(hass, this._config);
    const locEnt = this._config.location_entity ? hass?.states?.[this._config.location_entity] : null;
    const sig = [
      b.kp?.state,
      b.kp?.last_updated,
      b.auroraProb?.state,
      b.xrayClass?.state,
      b.flareStatus?.state,
      b.swv?.state,
      locEnt?.state,
      locEnt?.attributes?.latitude,
      locEnt?.attributes?.longitude,
      hass?.language,
    ].join("|");
    if (sig !== this._lastSig) {
      this._lastSig = sig;
      this._refreshCustomLocation(b);
      this._render();
    }
  }

  _resolveEffectiveLocation(bundle) {
    const src = this._config.location_source || "integration";
    const isRu = this.lang === "ru" || this.lang === "uk";
    const kpAttrs = bundle.kp?.attributes || bundle.auroraProb?.attributes || {};
    let name =
      this._config.city ||
      (isRu ? kpAttrs.location_name : kpAttrs.location_name_en || kpAttrs.location_name) ||
      tr(this.lang, "locDefault");
    let lat = null;
    let lon = null;
    let usesPointApi = false;

    if (src === "ha_home" && this._hass?.config) {
      lat = Number(this._hass.config.latitude);
      lon = Number(this._hass.config.longitude);
      name = this._config.city || this._hass.config.location_name || name;
      usesPointApi = true;
    } else if (src === "entity" && this._config.location_entity) {
      const st = this._hass?.states?.[this._config.location_entity];
      if (st?.attributes?.latitude != null && st?.attributes?.longitude != null) {
        lat = Number(st.attributes.latitude);
        lon = Number(st.attributes.longitude);
        name = this._config.city || st.attributes.friendly_name || name;
        usesPointApi = true;
      }
    } else if (src === "custom" && this._config.location) {
      lat = Number(this._config.location.latitude);
      lon = Number(this._config.location.longitude);
      usesPointApi = !isNaN(lat) && !isNaN(lon);
    }
    return { name, lat, lon, usesPointApi };
  }

  async _refreshCustomLocation(bundle) {
    const loc = this._resolveEffectiveLocation(bundle);
    if (!loc.usesPointApi || loc.lat == null || loc.lon == null || isNaN(loc.lat) || isNaN(loc.lon)) {
      this._customPoint = null;
      return;
    }
    const key = `${loc.lat.toFixed(2)},${loc.lon.toFixed(2)}`;
    if (key === this._lastPointKey && this._customPoint) return;
    this._lastPointKey = key;
    const res = await fetchCustomAuroraPoint(this._hass, loc.lat, loc.lon);
    if (res) {
      this._customPoint = res;
      this._render();
    }
  }

  _renderStage(domainFocus, bundle, auroraPct) {
    if (this._config.live_background === false) return "";
    if (domainFocus === "storms") {
      const vUrl = kpVideoUrl(bundle.kp?.state);
      return `<div class="sw-stage">
        <video class="sw-bg-video" src="${vUrl}" autoplay loop muted playsinline webkit-playsinline disablePictureInPicture></video>
      </div>`;
    }
    if (domainFocus === "solar") {
      const xCls = String(bundle.xrayClass?.state || "B").toUpperCase();
      const core = xCls.startsWith("X") ? "rgba(255,68,220,0.88)" : xCls.startsWith("M") ? "rgba(255,75,43,0.88)" : "rgba(255,190,52,0.82)";
      const cor = xCls.startsWith("X") ? "rgba(180,30,255,0.45)" : xCls.startsWith("M") ? "rgba(255,60,0,0.44)" : "rgba(255,105,0,0.34)";
      const showImg = this._sunMediaMode === "171" || this._sunMediaMode === "hmi";
      return `<div class="sw-stage" style="--solar-core:${core};--solar-corona:${cor};">
        <div class="sw-bg-solar"></div>
        ${showImg ? `<img class="sw-bg-img" data-auth-img="${this._sunMediaMode}" alt="Sun" />` : ""}
      </div>`;
    }
    const alpha = Math.min(0.88, Math.max(0.28, 0.28 + (Number(auroraPct) || 0) / 115)).toFixed(2);
    const showMap = this._auroraMediaMode === "map";
    return `<div class="sw-stage" style="--aurora-alpha:${alpha};">
      <div class="sw-bg-aurora"><div class="sw-aurora-ribbon"></div></div>
      ${showMap ? `<img class="sw-bg-img" data-auth-img="aurora" alt="Aurora Oval" />` : ""}
    </div>`;
  }

  _renderStormsBody(b, lang) {
    const kpVal = b.kp?.state && b.kp.state !== "unavailable" ? Number(b.kp.state).toFixed(2) : "—";
    const kpTd = b.kpToday?.state && b.kpToday.state !== "unavailable" ? Number(b.kpToday.state).toFixed(1) : "—";
    const kpTm = b.kpTmrw?.state && b.kpTmrw.state !== "unavailable" ? Number(b.kpTmrw.state).toFixed(1) : "—";
    const kp24 = b.kp24h?.state && b.kp24h.state !== "unavailable" ? Number(b.kp24h.state).toFixed(1) : kpTd;
    const col = kpColor(b.kp?.state);
    const attrs = b.kp?.attributes || {};
    const pToday = Array.isArray(attrs.prob_today_list) ? attrs.prob_today_list : [100, 0, 0];

    const is27d = this._forecastHorizon === "27d";
    let chartBars = [];
    let chartHeadLeftHtml = `<span>${escapeHtml(tr(lang, "stormProb"))}</span>`;
    if (is27d) {
      const raw27 = Array.isArray(attrs.forecast_month_next)
        ? attrs.forecast_month_next
        : Array.isArray(b.kp27?.attributes?.forecast_array)
          ? b.kp27.attributes.forecast_array
          : [];
      chartBars = extract27DayBars(raw27, attrs.updated_at);
      if (chartBars.length) {
        const max27 = chartBars.reduce((acc, it) => Math.max(acc, it.val), 0);
        const max27Col = kpColor(max27);
        const defaultText = `${tr(lang, "view27d")} · ${tr(lang, "peak27")} ${max27.toFixed(1)} Kp`;
        const selBar =
          this._selected27Idx != null && chartBars[this._selected27Idx]
            ? chartBars[this._selected27Idx]
            : null;
        const initCol = selBar ? kpColor(selBar.val) : max27Col;
        const initText = selBar
          ? `${formatShortDayLabel(selBar.date, lang)} · ${selBar.val.toFixed(1)} Kp`
          : defaultText;
        chartHeadLeftHtml = `<span class="sw-hz-readout" data-default-text="${escapeHtml(defaultText)}" data-default-col="${max27Col}"><span class="sw-dot" style="color:${initCol};background:${initCol};"></span><span class="sw-hz-text">${escapeHtml(initText)}</span></span>`;
      }
    } else {
      chartBars = extractHourlyBars(attrs.forecast_3d_array, attrs.history_3d);
    }

    const barsHtml = chartBars.length
      ? `<div class="sw-bars ${is27d ? "is-27d" : ""}">
          ${chartBars
            .map((it) => {
              const hPct = Math.max(8, Math.min(100, (it.val / 9) * 100));
              const bCol = kpColor(it.val);
              if (is27d) {
                const dayFull = formatShortDayLabel(it.date, lang);
                const isSel = this._selected27Idx === it.idx;
                return `<div class="sw-bar-col ${isSel ? "is-sel" : ""}" data-bar-idx="${it.idx}" data-bar-label="${escapeHtml(`${dayFull} · ${it.val.toFixed(1)} Kp`)}" data-bar-col="${bCol}" title="${escapeHtml(`${dayFull}: Kp ${it.val.toFixed(1)}`)}">
                  <div class="sw-bar-fill" style="height:${hPct}%;background:${bCol};"></div>
                  <div class="sw-bar-lbl">${it.showLbl ? escapeHtml(it.lbl) : ""}</div>
                </div>`;
              }
              return `<div class="sw-bar-col" title="Kp ${it.val.toFixed(1)}">
                <div class="sw-bar-fill" style="height:${hPct}%;background:${bCol};"></div>
                <div class="sw-bar-lbl">${escapeHtml(it.lbl)}</div>
              </div>`;
            })
            .join("")}
        </div>`
      : "";

    return `
      <div class="sw-hero" data-more="${escapeHtml(b.kp?.entity_id || "")}">
        <div>
          <span class="sw-hero-big">${escapeHtml(kpVal)}</span><span class="sw-hero-unit">Kp</span>
        </div>
        <div class="sw-hero-chip">
          <span class="sw-dot" style="color:${col};background:${col};"></span>
          ${escapeHtml(kpLabel(lang, b.kp?.state))}
        </div>
      </div>
      <div class="sw-grid">
        <div class="sw-stat" data-more="${escapeHtml(b.kpToday?.entity_id || "")}">
          <div class="sw-stat-lbl">${escapeHtml(tr(lang, "todayMax"))}</div>
          <div class="sw-stat-val" style="color:${kpColor(kpTd)}">${escapeHtml(kpTd)} Kp</div>
        </div>
        <div class="sw-stat" data-more="${escapeHtml(b.kpTmrw?.entity_id || "")}">
          <div class="sw-stat-lbl">${escapeHtml(tr(lang, "tomorrow"))}</div>
          <div class="sw-stat-val" style="color:${kpColor(kpTm)}">${escapeHtml(kpTm)} Kp</div>
        </div>
        <div class="sw-stat" data-more="${escapeHtml(b.kp24h?.entity_id || "")}">
          <div class="sw-stat-lbl">${escapeHtml(tr(lang, "max24h"))}</div>
          <div class="sw-stat-val">${escapeHtml(kp24)} Kp</div>
        </div>
      </div>
      <div class="sw-chart-box">
        <div class="sw-chart-head">
          ${chartHeadLeftHtml}
          <div style="display:flex;gap:4px;flex-shrink:0;">
            <button class="sw-pill ${this._forecastHorizon === "24h" ? "active" : ""}" data-hz="24h" style="height:21px;font-size:10px;">${escapeHtml(tr(lang, "view24h"))}</button>
            <button class="sw-pill ${this._forecastHorizon === "27d" ? "active" : ""}" data-hz="27d" style="height:21px;font-size:10px;">${escapeHtml(tr(lang, "view27d"))}</button>
          </div>
        </div>
        ${barsHtml}
        <div class="sw-prob-bar">
          <div style="width:${pToday[0]}%;background:#32d74b;"></div>
          <div style="width:${pToday[1]}%;background:#ffd60a;"></div>
          <div style="width:${pToday[2]}%;background:#ff453a;"></div>
        </div>
        <div class="sw-prob-legend">
          <span>🟢 ${escapeHtml(tr(lang, "probCalm"))} ${pToday[0]}%</span>
          <span>🟡 ${escapeHtml(tr(lang, "probDisturb"))} ${pToday[1]}%</span>
          <span>🔴 ${escapeHtml(tr(lang, "probStorm"))} ${pToday[2]}%</span>
        </div>
      </div>
    `;
  }

  _renderSolarBody(b, lang) {
    const xCls = b.xrayClass?.state && b.xrayClass.state !== "unavailable" ? b.xrayClass.state : "—";
    const f10Val = b.f10?.state && b.f10.state !== "unavailable" ? Math.round(Number(b.f10.state)) : "—";
    const swvVal = b.swv?.state && b.swv.state !== "unavailable" ? Math.round(Number(b.swv.state)) : "—";
    const bzRaw = b.swBz?.state && b.swBz.state !== "unavailable" ? Number(b.swBz.state) : null;
    const bzVal = bzRaw !== null && !isNaN(bzRaw) ? `${bzRaw > 0 ? "+" : ""}${bzRaw.toFixed(1)}` : "—";
    const bzCol = bzRaw !== null && bzRaw <= -5 ? "#ff453a" : bzRaw !== null && bzRaw < 0 ? "#ffd60a" : "#38ef7d";
    const spots =
      b.sunspots?.state && b.sunspots.state !== "unavailable"
        ? Math.round(Number(b.sunspots.state))
        : (b.f10?.attributes?.sunspots_total_groups ?? 0);
    const flares = Array.isArray(b.flareStatus?.attributes?.flares_items)
      ? b.flareStatus.attributes.flares_items.slice(0, 3)
      : [];

    return `
      <div class="sw-hero" data-more="${escapeHtml(b.xrayClass?.entity_id || b.flareStatus?.entity_id || "")}">
        <div>
          <span class="sw-hero-big">${escapeHtml(xCls)}</span><span class="sw-hero-unit">${escapeHtml(tr(lang, "xrayClass"))}</span>
        </div>
        <div style="display:flex;gap:4px;align-items:center;">
          <button class="sw-pill ${this._sunMediaMode === "anim" ? "active" : ""}" data-sun-m="anim">${escapeHtml(tr(lang, "sunViewAnim"))}</button>
          <button class="sw-pill ${this._sunMediaMode === "171" ? "active" : ""}" data-sun-m="171">${escapeHtml(tr(lang, "sunView171"))}</button>
          <button class="sw-pill ${this._sunMediaMode === "hmi" ? "active" : ""}" data-sun-m="hmi">${escapeHtml(tr(lang, "sunViewHmi"))}</button>
        </div>
      </div>
      <div class="sw-grid">
        <div class="sw-stat" data-more="${escapeHtml(b.swv?.entity_id || "")}">
          <div class="sw-stat-lbl">${escapeHtml(tr(lang, "solarWind"))}</div>
          <div class="sw-stat-val">${escapeHtml(swvVal)} <small>${escapeHtml(tr(lang, "kmPerSec"))}</small></div>
        </div>
        <div class="sw-stat" data-more="${escapeHtml(b.swBz?.entity_id || "")}">
          <div class="sw-stat-lbl">${escapeHtml(tr(lang, "fieldBz"))}</div>
          <div class="sw-stat-val" style="color:${bzCol}">${escapeHtml(bzVal)} <small>${escapeHtml(tr(lang, "nTesla"))}</small></div>
        </div>
        <div class="sw-stat" data-more="${escapeHtml(b.sunspots?.entity_id || b.f10?.entity_id || "")}">
          <div class="sw-stat-lbl">${escapeHtml(tr(lang, "radioF10"))} · ${escapeHtml(tr(lang, "sunspots"))}</div>
          <div class="sw-stat-val">${escapeHtml(f10Val)} · ${escapeHtml(spots)} ${escapeHtml(tr(lang, "groupsUnit"))}</div>
        </div>
      </div>
      <div class="sw-list">
        ${
          flares.length
            ? flares
                .map(
                  (f) => `<div class="sw-row">
                    <span><span class="sw-tag">${escapeHtml(f.cls)}</span> &nbsp;${escapeHtml(f.time)}</span>
                    <span style="opacity:0.76;">AR ${escapeHtml(f.reg)}</span>
                  </div>`
                )
                .join("")
            : `<div class="sw-row"><span style="opacity:0.78;">${escapeHtml(b.flareLast?.state || tr(lang, "noFlares"))}</span></div>`
        }
      </div>
    `;
  }

  _renderAuroraBody(b, lang, effAuroraPct, effDarkSky, effSolarElev) {
    const aiVal =
      b.auroraIdx?.state && b.auroraIdx.state !== "unavailable"
        ? Number(b.auroraIdx.state).toFixed(2)
        : "—";
    const bzRaw = b.swBz?.state && b.swBz.state !== "unavailable" ? Number(b.swBz.state) : null;
    const bzVal = bzRaw !== null && !isNaN(bzRaw) ? `${bzRaw > 0 ? "+" : ""}${bzRaw.toFixed(1)}` : "—";
    const hist = Array.isArray(b.auroraProb?.attributes?.history)
      ? b.auroraProb.attributes.history.slice(0, 12).reverse()
      : [];
    const skyLabel = effDarkSky
      ? `🌙 ${tr(lang, "darkSkyYes")}`
      : `☀️ ${tr(lang, "darkSkyNo", effSolarElev != null ? Math.round(effSolarElev) : 0)}`;

    const barsHtml = hist.length
      ? `<div class="sw-chart-box">
          <div class="sw-chart-head">
            <span>${escapeHtml(tr(lang, "auroraIndex"))}</span>
            <div style="display:flex;gap:4px;">
              <button class="sw-pill ${this._auroraMediaMode === "anim" ? "active" : ""}" data-aur-m="anim" style="height:21px;font-size:10px;">${escapeHtml(tr(lang, "auroraViewAnim"))}</button>
              <button class="sw-pill ${this._auroraMediaMode === "map" ? "active" : ""}" data-aur-m="map" style="height:21px;font-size:10px;">${escapeHtml(tr(lang, "auroraViewMap"))}</button>
            </div>
          </div>
          <div class="sw-bars">
            ${hist
              .map((h) => {
                const v = parseFloat(h.n_ai ?? h.ai ?? 0) || 0;
                const pct = Math.max(8, Math.min(100, (v / 6) * 100));
                const col = v >= 3 ? "#bf5af2" : v >= 1.5 ? "#38ef7d" : "#00d4ff";
                const tm = String(h.time || "").slice(11, 16);
                return `<div class="sw-bar-col" title="AI ${v.toFixed(2)}">
                  <div class="sw-bar-fill" style="height:${pct}%;background:${col};"></div>
                  <div class="sw-bar-lbl">${escapeHtml(tm)}</div>
                </div>`;
              })
              .join("")}
          </div>
        </div>`
      : "";

    return `
      <div class="sw-hero" data-more="${escapeHtml(b.auroraProb?.entity_id || "")}">
        <div>
          <span class="sw-hero-big">${escapeHtml(effAuroraPct)}</span><span class="sw-hero-unit">%</span>
        </div>
        <div class="sw-hero-chip">${escapeHtml(skyLabel)}</div>
      </div>
      <div class="sw-grid">
        <div class="sw-stat" data-more="${escapeHtml(b.auroraIdx?.entity_id || "")}">
          <div class="sw-stat-lbl">${escapeHtml(tr(lang, "auroraIndex"))}</div>
          <div class="sw-stat-val" style="color:#38ef7d">${escapeHtml(aiVal)} AI</div>
        </div>
        <div class="sw-stat" data-more="${escapeHtml(b.swBz?.entity_id || "")}">
          <div class="sw-stat-lbl">${escapeHtml(tr(lang, "fieldBz"))}</div>
          <div class="sw-stat-val">${escapeHtml(bzVal)} <small>${escapeHtml(tr(lang, "nTesla"))}</small></div>
        </div>
        <div class="sw-stat" data-more="${escapeHtml(b.kp?.entity_id || "")}">
          <div class="sw-stat-lbl">${escapeHtml(tr(lang, "now"))} Kp</div>
          <div class="sw-stat-val">${escapeHtml(b.kp?.state && b.kp.state !== "unavailable" ? Number(b.kp.state).toFixed(1) : "—")}</div>
        </div>
      </div>
      ${barsHtml}
    `;
  }

  async _handleRefresh(ev, entryId) {
    ev.stopPropagation();
    if (!this._hass || this._spinning) return;
    this._spinning = true;
    this._render();
    try {
      const data = entryId ? { entry_id: entryId } : {};
      await this._hass.callService("xras_space_weather", "refresh", data);
    } catch (_e) {
      // ignore
    } finally {
      setTimeout(() => {
        this._spinning = false;
        this._render();
      }, 480);
    }
  }

  _hydrateAuthImages(bundle) {
    if (!this._hass || !this.shadowRoot) return;
    const imgEl = this.shadowRoot.querySelector("img[data-auth-img]");
    if (!imgEl) return;
    const kind = imgEl.getAttribute("data-auth-img");
    const solarAttrs = bundle.xrayClass?.attributes || bundle.flareStatus?.attributes || {};
    const auroraAttrs = bundle.auroraProb?.attributes || {};
    const path =
      kind === "171"
        ? solarAttrs.sun_corona_proxy || "/api/xras_space_weather/media/sun_corona.webp"
        : kind === "hmi"
          ? solarAttrs.sun_hmi_proxy || "/api/xras_space_weather/media/sun_hmi.webp"
          : auroraAttrs.aurora_map_proxy || "/api/xras_space_weather/media/aurora_map.webp";
    fetchAuthBlobUrl(this._hass, path).then((blobUrl) => {
      if (blobUrl && imgEl.isConnected) {
        imgEl.src = blobUrl;
      }
    });
  }

  _render() {
    if (!this.shadowRoot) return;
    const lang = this.lang;
    const b = resolveXrasBundle(this._hass, this._config);
    const loc = this._resolveEffectiveLocation(b);

    const baseAurPct =
      b.auroraProb?.state && b.auroraProb.state !== "unavailable"
        ? Math.round(Number(b.auroraProb.state))
        : 0;
    const effAuroraPct =
      this._customPoint?.aurora_probability != null ? this._customPoint.aurora_probability : baseAurPct;
    const effDarkSky =
      this._customPoint?.dark_sky != null
        ? Boolean(this._customPoint.dark_sky)
        : Boolean(b.auroraProb?.attributes?.dark_sky);
    const effSolarElev =
      this._customPoint?.solar_elevation != null
        ? this._customPoint.solar_elevation
        : b.auroraProb?.attributes?.solar_elevation;

    const kind = this.cardDomain || "all";
    const activeStage =
      kind !== "all"
        ? kind
        : this._activeTab === "solar"
          ? "solar"
          : this._activeTab === "aurora"
            ? "aurora"
            : "storms";

    const accentMap = { storms: kpColor(b.kp?.state), solar: "#ff9f0a", aurora: "#38ef7d" };
    const accent = accentMap[activeStage] || "#38ef7d";
    const iconMap = { storms: "mdi:magnet-on", solar: "mdi:white-balance-sunny", aurora: "mdi:aurora" };
    const headIcon = kind === "all" ? "mdi:earth" : iconMap[kind];

    const defaultTitle =
      kind === "storms"
        ? tr(lang, "secStorms")
        : kind === "solar"
          ? tr(lang, "secSolar")
          : kind === "aurora"
            ? tr(lang, "secAurora")
            : loc.name;
    const title = this._config.title || (kind === "all" ? loc.name : `${defaultTitle} · ${loc.name}`);

    const kpShort = b.kp?.state && b.kp.state !== "unavailable" ? `Kp ${Number(b.kp.state).toFixed(1)}` : "Kp —";
    const xShort = b.xrayClass?.state && b.xrayClass.state !== "unavailable" ? b.xrayClass.state : "—";
    const subText = `${kpShort} · ☀️ ${xShort} · 🌌 ${effAuroraPct}%`;
    const isCompactStrip = kind === "all" && this._config.layout === "compact";
    const folded = this._folded || isCompactStrip;

    let bodyHtml = "";
    if (kind === "storms") {
      bodyHtml = this._renderStormsBody(b, lang);
    } else if (kind === "solar") {
      bodyHtml = this._renderSolarBody(b, lang);
    } else if (kind === "aurora") {
      bodyHtml = this._renderAuroraBody(b, lang, effAuroraPct, effDarkSky, effSolarElev);
    } else if (this._config.layout === "showcase") {
      bodyHtml = `
        ${this._renderStormsBody(b, lang)}
        ${this._renderSolarBody(b, lang)}
        ${this._renderAuroraBody(b, lang, effAuroraPct, effDarkSky, effSolarElev)}
      `;
    } else {
      const tab = ["storms", "solar", "aurora"].includes(this._activeTab) ? this._activeTab : "storms";
      const tabBody =
        tab === "solar"
          ? this._renderSolarBody(b, lang)
          : tab === "aurora"
            ? this._renderAuroraBody(b, lang, effAuroraPct, effDarkSky, effSolarElev)
            : this._renderStormsBody(b, lang);
      bodyHtml = `
        <div class="sw-seg">
          <button class="sw-seg-btn ${tab === "storms" ? "active" : ""}" data-tab="storms"><ha-icon icon="mdi:magnet"></ha-icon>${escapeHtml(tr(lang, "secStorms"))}</button>
          <button class="sw-seg-btn ${tab === "solar" ? "active" : ""}" data-tab="solar"><ha-icon icon="mdi:white-balance-sunny"></ha-icon>${escapeHtml(tr(lang, "secSolar"))}</button>
          <button class="sw-seg-btn ${tab === "aurora" ? "active" : ""}" data-tab="aurora"><ha-icon icon="mdi:aurora"></ha-icon>${escapeHtml(tr(lang, "secAurora"))}</button>
        </div>
        ${tabBody}
      `;
    }

    const rawSurf = this._config.surface_style;
    const surf =
      rawSurf === "acrylic"
        ? "tinted"
        : rawSurf === "origami"
          ? "theme"
          : ["frosted", "tinted", "theme"].includes(rawSurf)
            ? rawSurf
            : "frosted";

    this.style.setProperty("--sw-accent", accent);
    this.shadowRoot.innerHTML = `
      <style>${SUITE_STYLES}</style>
      <ha-card class="sw-card surface-${surf} ${folded ? "is-folded" : ""}">
        ${this._renderStage(activeStage, b, effAuroraPct)}
        <div class="sw-head">
          <div class="sw-icon-orb" data-fold="1"><ha-icon icon="${headIcon}"></ha-icon></div>
          <div class="sw-titles" data-fold="1">
            <div class="sw-title">${escapeHtml(title)}</div>
            <div class="sw-sub"><span class="sw-dot" style="color:${accent};background:${accent};"></span>${escapeHtml(subText)}</div>
          </div>
          <div class="sw-controls">
            <button class="sw-pill icon-only ${this._spinning ? "spinning" : ""}" data-refresh="1" title="${escapeHtml(tr(lang, "refresh"))}">
              <ha-icon icon="mdi:refresh"></ha-icon>
            </button>
            ${
              isCompactStrip
                ? ""
                : `<button class="sw-pill icon-only" data-fold="1" title="${escapeHtml(tr(lang, "fold"))}">
                    <ha-icon icon="${folded ? "mdi:chevron-down" : "mdi:chevron-up"}"></ha-icon>
                  </button>`
            }
          </div>
        </div>
        <div class="sw-fold ${folded ? "folded" : ""}">
          <div class="sw-fold-inner">${bodyHtml}</div>
        </div>
      </ha-card>
    `;
    this._bindInteractions(b, isCompactStrip);
    this._hydrateAuthImages(b);
  }

  _bindInteractions(b, isCompactStrip) {
    this.shadowRoot.querySelectorAll("[data-fold]").forEach((el) => {
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        if (isCompactStrip) return;
        this._folded = !this._folded;
        this._render();
      });
    });
    const refBtn = this.shadowRoot.querySelector("[data-refresh]");
    if (refBtn) refBtn.addEventListener("click", (e) => this._handleRefresh(e, b.entryId));

    this.shadowRoot.querySelectorAll("[data-tab]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        this._activeTab = btn.getAttribute("data-tab");
        this._render();
      });
    });
    this.shadowRoot.querySelectorAll("[data-hz]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const nextHz = btn.getAttribute("data-hz");
        if (this._forecastHorizon !== nextHz) {
          this._forecastHorizon = nextHz;
          this._selected27Idx = null;
          this._render();
        }
      });
    });
    this.shadowRoot.querySelectorAll(".sw-chart-box").forEach((box) => {
      const barsWrap = box.querySelector(".sw-bars.is-27d");
      const readout = box.querySelector(".sw-hz-readout");
      if (!barsWrap || !readout) return;
      const dotEl = readout.querySelector(".sw-dot");
      const txtEl = readout.querySelector(".sw-hz-text");
      const cols = Array.from(barsWrap.querySelectorAll(".sw-bar-col[data-bar-idx]"));
      const applyPreview = (idx) => {
        const activeCol = idx != null ? cols.find((c) => Number(c.dataset.barIdx) === idx) : null;
        cols.forEach((c) => c.classList.toggle("is-sel", c === activeCol));
        if (activeCol && dotEl && txtEl) {
          const c = activeCol.dataset.barCol || "#32d74b";
          dotEl.style.color = c;
          dotEl.style.background = c;
          txtEl.textContent = activeCol.dataset.barLabel || "";
        } else if (dotEl && txtEl) {
          const defCol = readout.dataset.defaultCol || "#32d74b";
          dotEl.style.color = defCol;
          dotEl.style.background = defCol;
          txtEl.textContent = readout.dataset.defaultText || "";
        }
      };
      cols.forEach((colEl) => {
        const idx = Number(colEl.dataset.barIdx);
        colEl.addEventListener("pointerenter", (e) => {
          if (e.pointerType === "mouse") applyPreview(idx);
        });
        colEl.addEventListener("click", (e) => {
          e.stopPropagation();
          this._selected27Idx = this._selected27Idx === idx ? null : idx;
          applyPreview(this._selected27Idx);
        });
      });
      barsWrap.addEventListener("pointerleave", (e) => {
        if (e.pointerType === "mouse") applyPreview(this._selected27Idx);
      });
    });
    this.shadowRoot.querySelectorAll("[data-sun-m]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        this._sunMediaMode = btn.getAttribute("data-sun-m");
        this._render();
      });
    });
    this.shadowRoot.querySelectorAll("[data-aur-m]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        this._auroraMediaMode = btn.getAttribute("data-aur-m");
        this._render();
      });
    });
    this.shadowRoot.querySelectorAll("[data-more]").forEach((el) => {
      el.addEventListener("click", (e) => {
        if (e.target.closest("button")) return;
        const eid = el.getAttribute("data-more");
        if (eid) openMoreInfo(this, eid);
      });
    });
  }

  getCardSize() {
    return this._folded ? 1 : this.cardDomain === "all" && this._config.layout === "showcase" ? 7 : 4;
  }

  getGridOptions() {
    return {
      columns: 6,
      min_columns: 3,
      max_columns: 12,
      min_rows: 1,
    };
  }
}

function buildCardConfigForm(cardDomain) {
  const lang = resolveLang(null, "auto");
  const langOpts = [
    { value: "auto", label: lang === "ru" ? "Авто (язык Home Assistant)" : "Auto (Home Assistant)" },
    ...Object.entries(I18N).map(([k, v]) => ({ value: k, label: `${v.nativeName} (${k})` })),
  ];

  const labels = {
    entity: tr(lang, "edDevice"),
    title: tr(lang, "edTitle"),
    city: tr(lang, "edCity"),
    location_source: tr(lang, "edLocSource"),
    location_entity: tr(lang, "edLocEntityPick"),
    location: tr(lang, "edLocMap"),
    surface_style: tr(lang, "edSurface"),
    layout: tr(lang, "edLayout"),
    language: tr(lang, "edLang"),
    live_background: tr(lang, "edLiveBg"),
    start_folded: tr(lang, "edFolded"),
  };

  const schema = [
    {
      name: "entity",
      selector: { entity: { integration: "xras_space_weather", domain: ["sensor"] } },
    },
    { name: "title", selector: { text: {} } },
    { name: "city", selector: { text: {} } },
    {
      name: "location_source",
      selector: {
        select: {
          mode: "dropdown",
          options: [
            { value: "integration", label: tr(lang, "edLocIntegration") },
            { value: "ha_home", label: tr(lang, "edLocHaHome") },
            { value: "entity", label: tr(lang, "edLocEntity") },
            { value: "custom", label: tr(lang, "edLocCustom") },
          ],
        },
      },
    },
    {
      name: "location_entity",
      selector: { entity: { domain: ["zone", "person", "device_tracker", "weather"] } },
    },
    { name: "location", selector: { location: { radius: false } } },
    {
      name: "surface_style",
      selector: {
        select: {
          mode: "dropdown",
          options: [
            { value: "frosted", label: tr(lang, "edSurfFrosted") },
            { value: "tinted", label: tr(lang, "edSurfTinted") },
            { value: "theme", label: tr(lang, "edSurfTheme") },
          ],
        },
      },
    },
  ];

  if (cardDomain === "all") {
    schema.push({
      name: "layout",
      selector: {
        select: {
          mode: "dropdown",
          options: [
            { value: "tabs", label: tr(lang, "edLayTabs") },
            { value: "showcase", label: tr(lang, "edLayShowcase") },
            { value: "compact", label: tr(lang, "edLayCompact") },
          ],
        },
      },
    });
  }

  schema.push(
    { name: "language", selector: { select: { mode: "dropdown", options: langOpts } } },
    { name: "live_background", selector: { boolean: {} } },
    { name: "start_folded", selector: { boolean: {} } }
  );

  return {
    schema,
    computeLabel: (s) => labels[s.name] || s.name,
  };
}

class SpaceWeatherCard extends SpaceWeatherBaseGlassCard {
  get cardDomain() { return "all"; }
  static getStubConfig(hass) {
    return { entity: findPrimaryKpEntity(hass, ""), surface_style: "frosted", layout: "tabs", live_background: true };
  }
  static getConfigForm() { return buildCardConfigForm("all"); }
}

class SpaceWeatherStormsCard extends SpaceWeatherBaseGlassCard {
  get cardDomain() { return "storms"; }
  static getStubConfig(hass) {
    return { entity: findPrimaryKpEntity(hass, ""), surface_style: "frosted", live_background: true };
  }
  static getConfigForm() { return buildCardConfigForm("storms"); }
}

class SpaceWeatherSolarCard extends SpaceWeatherBaseGlassCard {
  get cardDomain() { return "solar"; }
  static getStubConfig(hass) {
    return { entity: findPrimaryKpEntity(hass, ""), surface_style: "frosted", live_background: true };
  }
  static getConfigForm() { return buildCardConfigForm("solar"); }
}

class SpaceWeatherAuroraCard extends SpaceWeatherBaseGlassCard {
  get cardDomain() { return "aurora"; }
  static getStubConfig(hass) {
    return { entity: findPrimaryKpEntity(hass, ""), surface_style: "frosted", location_source: "integration", live_background: true };
  }
  static getConfigForm() { return buildCardConfigForm("aurora"); }
}

class SpaceWeatherBadge extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._config = { badge_mode: "combo" };
    this._hass = null;
  }

  setConfig(config) {
    this._config = { badge_mode: "combo", language: "auto", ...config };
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
    this._render();
  }

  static getStubConfig(hass) {
    return { type: "custom:space-weather-badge", entity: findPrimaryKpEntity(hass, ""), badge_mode: "combo" };
  }

  static getConfigForm() {
    const lang = resolveLang(null, "auto");
    return {
      schema: [
        { name: "entity", selector: { entity: { integration: "xras_space_weather", domain: ["sensor"] } } },
        {
          name: "badge_mode",
          selector: {
            select: {
              mode: "dropdown",
              options: [
                { value: "combo", label: "Kp · Solar · Aurora" },
                { value: "kp", label: "Kp & Storm Level" },
                { value: "aurora", label: "Aurora %" },
                { value: "solar", label: "Solar X-Ray" },
              ],
            },
          },
        },
      ],
      computeLabel: (s) => (s.name === "badge_mode" ? tr(lang, "edBadgeMode") : tr(lang, "edDevice")),
    };
  }

  _render() {
    if (!this.shadowRoot) return;
    const b = resolveXrasBundle(this._hass, this._config);
    const kp = b.kp?.state && b.kp.state !== "unavailable" ? Number(b.kp.state).toFixed(1) : "—";
    const aur = b.auroraProb?.state && b.auroraProb.state !== "unavailable" ? Math.round(Number(b.auroraProb.state)) : 0;
    const xr = b.xrayClass?.state && b.xrayClass.state !== "unavailable" ? b.xrayClass.state : "—";
    const col = kpColor(b.kp?.state);
    const mode = this._config.badge_mode || "combo";

    let text = `Kp ${kp} · ☀️ ${xr} · 🌌 ${aur}%`;
    let icon = "mdi:earth";
    if (mode === "kp") { text = `Kp ${kp}`; icon = "mdi:magnet-on"; }
    else if (mode === "aurora") { text = `${aur}%`; icon = "mdi:aurora"; }
    else if (mode === "solar") { text = `${xr}`; icon = "mdi:white-balance-sunny"; }

    this.shadowRoot.innerHTML = `
      <style>
        .sw-b {
          display: inline-flex; align-items: center; gap: 6px;
          height: 32px; padding: 0 11px; border-radius: 999px;
          background: var(--ha-card-background, rgba(20,22,32,0.68));
          backdrop-filter: blur(18px) saturate(1.4);
          -webkit-backdrop-filter: blur(18px) saturate(1.4);
          box-shadow: 0.5px 0.5px 1px rgba(255,255,255,0.36) inset, 0 2px 8px rgba(0,0,0,0.18);
          color: var(--primary-text-color, #f5f5f7);
          font-size: 12px; font-weight: 600; cursor: pointer; user-select: none;
        }
        .sw-b ha-icon { --mdc-icon-size: 16px; color: ${col}; }
      </style>
      <div class="sw-b"><ha-icon icon="${icon}"></ha-icon><span>${escapeHtml(text)}</span></div>
    `;
    const root = this.shadowRoot.querySelector(".sw-b");
    if (root) {
      root.addEventListener("click", () => {
        const target = mode === "aurora" ? b.auroraProb?.entity_id : mode === "solar" ? b.xrayClass?.entity_id : b.kp?.entity_id;
        if (target) openMoreInfo(this, target);
      });
    }
  }
}

const ELEMENTS = [
  ["space-weather-card", SpaceWeatherCard, "cardAll", "descAll"],
  ["space-weather-storms-card", SpaceWeatherStormsCard, "cardStorms", "descStorms"],
  ["space-weather-solar-card", SpaceWeatherSolarCard, "cardSolar", "descSolar"],
  ["space-weather-aurora-card", SpaceWeatherAuroraCard, "cardAurora", "descAurora"],
];

window.customCards = window.customCards || [];
for (const [tag, cls, nameKey, descKey] of ELEMENTS) {
  if (!customElements.get(tag)) customElements.define(tag, cls);
  if (!window.customCards.some((c) => c.type === tag)) {
    window.customCards.push({
      type: tag,
      get name() { return tr(resolveLang(null, "auto"), nameKey); },
      get description() { return tr(resolveLang(null, "auto"), descKey); },
      preview: true,
    });
  }
}

if (!customElements.get("space-weather-badge")) {
  customElements.define("space-weather-badge", SpaceWeatherBadge);
}
window.customBadges = window.customBadges || [];
if (!window.customBadges.some((b) => b.type === "space-weather-badge")) {
  window.customBadges.push({
    type: "space-weather-badge",
    get name() { return tr(resolveLang(null, "auto"), "badgeName"); },
    get description() { return tr(resolveLang(null, "auto"), "badgeDesc"); },
    preview: true,
  });
}



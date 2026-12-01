/**
 * Space Weather IKI RAN — Lovelace Cards, Media Lightbox & Header Badge v4.2.0-beta.1
 *
 * Registers 4 resizable Lovelace cards + 1 header badge + 1 Top-Layer HD media dialog:
 *   1. custom:space-weather-card         (All-in-One Card)
 *   2. custom:space-weather-storms-card  (Magnetic Storms & Kp Forecast)
 *   3. custom:space-weather-solar-card   (Solar Activity, Flares & Wind)
 *   4. custom:space-weather-aurora-card  (Aurora Borealis & Custom Location)
 *   5. custom:space-weather-badge        (Compact Header Badge)
 *   6. dialog-space-weather-media        (Top-Layer HD Viewer for 171Å / HMI / Aurora Oval)
 */

const SUITE_VERSION = "4.2.0-beta.1";
const BADGE_THROTTLE_MS = 1200;
const MEDIA_BLOB_CACHE = new Map();
const MEDIA_INFLIGHT = new Map();
const AURORA_POINT_CACHE = new Map();
const STATIC_MEDIA_BASE = "/api/xras_space_weather/static/media";
let LAST_DISCOVERED_KP = { entityId: "", slug: "" };

function escapeHtml(val) {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function createConstructableSheet(cssText) {
  try {
    if (typeof CSSStyleSheet !== "undefined" && "replaceSync" in CSSStyleSheet.prototype) {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(cssText);
      return sheet;
    }
  } catch (_e) {}
  return null;
}

function adoptStyles(shadowRoot, sheetInstance, cssText) {
  if (!shadowRoot) return;
  if (sheetInstance && "adoptedStyleSheets" in shadowRoot) {
    if (!shadowRoot.adoptedStyleSheets.includes(sheetInstance)) {
      shadowRoot.adoptedStyleSheets = [sheetInstance];
    }
    return;
  }
  if (!shadowRoot.querySelector("style[data-sw-sheet]")) {
    const st = document.createElement("style");
    st.setAttribute("data-sw-sheet", "1");
    st.textContent = cssText;
    shadowRoot.prepend(st);
  }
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
      while (MEDIA_BLOB_CACHE.size > 32) {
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
    edBadgeMode: "Режим мини-бейджа",
    peekClean: "Чистый кадр (скрыть плашки)",
    peekMetrics: "К данным",
    openHd: "На весь экран (HD)",
    media171Title: "Корона Солнца · SDO/AIA 171 Å",
    mediaHmiTitle: "Солнечные пятна · SDO/HMI",
    mediaAuroraTitle: "Авроральный овал · ИКИ РАН",
    mediaLoading: "Загрузка HD-снимка…",
    mediaUnavailable: "Снимок временно недоступен",
    zoomToggle: "Масштаб 1× / 2×",
    closeViewer: "Закрыть просмотр"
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
    edBadgeMode: "Badge metric mode",
    peekClean: "Clean frame (hide overlays)",
    peekMetrics: "Back to data",
    openHd: "Fullscreen HD",
    media171Title: "Solar Corona · SDO/AIA 171 Å",
    mediaHmiTitle: "Sunspots · SDO/HMI",
    mediaAuroraTitle: "Aurora Oval · IKI RAN",
    mediaLoading: "Loading HD image…",
    mediaUnavailable: "Image temporarily unavailable",
    zoomToggle: "Zoom 1× / 2×",
    closeViewer: "Close viewer"
  },
  uk: {
    nativeName: "Українська",
    cardAll: "Космічна погода: Універсальна",
    descAll: "Зведена картка магнітних бур, сонячної активності та полярних сяйв",
    cardStorms: "Космічна погода: Магнітні бурі",
    descStorms: "Живий відео-фон G1–G5, 3-годинний індекс Kp і прогноз бур на 3/27 днів",
    cardSolar: "Космічна погода: Сонячна активність",
    descSolar: "Корона Сонця 171Å / HMI, клас спалахів, сонячний вітер Bz та плями",
    cardAurora: "Космічна погода: Полярне сяйво",
    descAurora: "Анімоване сяйво, ймовірність для будь-якого населеного пункту і контроль темряви неба",
    badgeName: "Космічна погода: Міні-бейдж",
    badgeDesc: "Компактна пігулка Kp, спалахів і сяйв у шапку дашборда",
    secSummary: "Зведення",
    secStorms: "Бурі",
    secSolar: "Сонце",
    secAurora: "Сяйво",
    calm: "Спокійно (G0)",
    unsettled: "Збурення (Kp 4)",
    g1: "Слабка буря (G1)",
    g2: "Помірна буря (G2)",
    g3: "Сильна буря (G3)",
    g4: "Дуже сильна (G4)",
    g5: "Екстремальна (G5)",
    now: "Зараз",
    todayMax: "Макс. сьогодні",
    tomorrow: "Завтра",
    max24h: "Пік 24г",
    stormProb: "Ймовірність бурі",
    probCalm: "Спокійно",
    probDisturb: "Збур.",
    probStorm: "Буря",
    view24h: "24 години",
    view27d: "27 днів",
    peak27: "пік",
    xrayClass: "Рентген",
    radioF10: "Потік F10.7",
    solarWind: "Сонячний вітер",
    fieldBz: "Поле Bz",
    sunspots: "Плями",
    groupsUnit: "обл.",
    recentFlares: "Останні спалахи",
    noFlares: "Сильних спалахів за добу немає",
    auroraZenith: "Полярне сяйво",
    auroraIndex: "Планетарний індекс AI",
    darkSkyYes: "Темне небо · видно",
    darkSkyNo: "Світло ({0}°)",
    sunViewAnim: "Плазма",
    sunView171: "171 Å",
    sunViewHmi: "HMI",
    auroraViewAnim: "Аврора",
    auroraViewMap: "Овал ІКД",
    refresh: "Оновити дані",
    fold: "Згорнути / розгорнути",
    locDefault: "Локація",
    kmPerSec: "км/с",
    nTesla: "нТл",
    sfuUnit: "сфу",
    edDevice: "Базовий сенсор Kp (автовибір, якщо порожньо)",
    edTitle: "Власний заголовок картки (необов'язково)",
    edCity: "Назва населеного пункту (необов'язково)",
    edLocSource: "Джерело координат для полярного сяйва",
    edLocIntegration: "З налаштувань інтеграції",
    edLocHaHome: "Системний дім Home Assistant",
    edLocEntity: "Сутність з координатами (person / zone)",
    edLocCustom: "Точка на карті",
    edLocEntityPick: "Сутність геопозиції",
    edLocMap: "Точка населеного пункту на карті",
    edSurface: "Стиль підкладки",
    edSurfFrosted: "Матове скло",
    edSurfTinted: "Темний акрил",
    edSurfTheme: "Системна тема",
    edLayout: "Режим компонування",
    edLayTabs: "Вкладки (компактно)",
    edLayShowcase: "Вітрина (все на одному екрані)",
    edLayCompact: "Міні-плашка",
    edLang: "Мова картки",
    edLiveBg: "Живий анімований / відео фон",
    edFolded: "Згортати під час відкриття",
    edBadgeMode: "Режим міні-бейджа",
    peekClean: "Чистий кадр (сховати плашки)",
    peekMetrics: "До даних",
    openHd: "На весь екран (HD)",
    media171Title: "Корона Сонця · SDO/AIA 171 Å",
    mediaHmiTitle: "Сонячні плями · SDO/HMI",
    mediaAuroraTitle: "Авроральний овал · ІКД РАН",
    mediaLoading: "Завантаження HD-знімка…",
    mediaUnavailable: "Знімок тимчасово недоступний",
    zoomToggle: "Масштаб 1× / 2×",
    closeViewer: "Закрити перегляд"
  },
  de: {
    nativeName: "Deutsch",
    cardAll: "Weltraumwetter: Komplett",
    descAll: "Kombinierte Karte für Magnetstürme, Sonnenaktivität & Polarlicht",
    cardStorms: "Weltraumwetter: Magnetstürme",
    descStorms: "Live G1–G5 Videohintergrund, 3h-Kp-Balken & 3/27-Tage-Prognose",
    cardSolar: "Weltraumwetter: Sonnenaktivität",
    descSolar: "171Å / HMI Sonnenkorona, Röntgenklasse, Bz-Sonnenwind & Sonnenflecken",
    cardAurora: "Weltraumwetter: Polarlicht",
    descAurora: "Animiertes Polarlicht, Wahrscheinlichkeit für jeden Ort & Nachthimmel-Check",
    badgeName: "Weltraumwetter: Header-Badge",
    badgeDesc: "Kompakte Kp-, Röntgen- & Polarlicht-Pille für Dashboard-Kopfzeilen",
    secSummary: "Übersicht",
    secStorms: "Stürme",
    secSolar: "Sonne",
    secAurora: "Polarlicht",
    calm: "Ruhig (G0)",
    unsettled: "Unruhig (Kp 4)",
    g1: "Schwacher Sturm (G1)",
    g2: "Mäßiger Sturm (G2)",
    g3: "Starker Sturm (G3)",
    g4: "Schwerer Sturm (G4)",
    g5: "Extremer Sturm (G5)",
    now: "Jetzt",
    todayMax: "Max. heute",
    tomorrow: "Morgen",
    max24h: "24h-Spitze",
    stormProb: "Sturmwahrscheinlichkeit",
    probCalm: "Ruhig",
    probDisturb: "Unruhig",
    probStorm: "Sturm",
    view24h: "24 Std.",
    view27d: "27 Tage",
    peak27: "Max.",
    xrayClass: "Röntgen",
    radioF10: "F10.7-Fluss",
    solarWind: "Sonnenwind",
    fieldBz: "IMF Bz",
    sunspots: "Flecken",
    groupsUnit: "Reg.",
    recentFlares: "Letzte Sonneneruptionen",
    noFlares: "Keine starken Eruptionen in 24h",
    auroraZenith: "Polarlicht Zenit",
    auroraIndex: "Planetarer AI-Index",
    darkSkyYes: "Dunkler Himmel · sichtbar",
    darkSkyNo: "Taghell ({0}°)",
    sunViewAnim: "Korona",
    sunView171: "171 Å",
    sunViewHmi: "HMI",
    auroraViewAnim: "Aurora",
    auroraViewMap: "Oval-Karte",
    refresh: "Daten aktualisieren",
    fold: "Ein- / ausklappen",
    locDefault: "Standort",
    kmPerSec: "km/s",
    nTesla: "nT",
    sfuUnit: "sfu",
    edDevice: "Kp-Quellsensor (automatisch, falls leer)",
    edTitle: "Eigener Kartentitel (optional)",
    edCity: "Eigener Ortsname (optional)",
    edLocSource: "Standortquelle für Polarlicht",
    edLocIntegration: "Standort der Integration",
    edLocHaHome: "Home Assistant Zuhause",
    edLocEntity: "Standort-Entität (person / zone)",
    edLocCustom: "Punkt auf der Karte",
    edLocEntityPick: "Standort-Entität",
    edLocMap: "Ort auf der Karte wählen",
    edSurface: "Oberflächenstil",
    edSurfFrosted: "Milchglas",
    edSurfTinted: "Dunkles Acryl",
    edSurfTheme: "System-Theme",
    edLayout: "Kartenlayout",
    edLayTabs: "Tabs (kompakt)",
    edLayShowcase: "Vollansicht (eine Seite)",
    edLayCompact: "Kompaktleiste",
    edLang: "Kartensprache",
    edLiveBg: "Animierter / Video-Hintergrund",
    edFolded: "Eingeklappt starten",
    edBadgeMode: "Badge-Modus",
    peekClean: "Reines Bild (Overlays ausblenden)",
    peekMetrics: "Zu den Daten",
    openHd: "Vollbild (HD)",
    media171Title: "Sonnenkorona · SDO/AIA 171 Å",
    mediaHmiTitle: "Sonnenflecken · SDO/HMI",
    mediaAuroraTitle: "Polarlicht-Oval · IKI RAN",
    mediaLoading: "HD-Bild wird geladen…",
    mediaUnavailable: "Bild vorübergehend nicht verfügbar",
    zoomToggle: "Zoom 1× / 2×",
    closeViewer: "Ansicht schließen"
  },
  fr: {
    nativeName: "Français",
    cardAll: "Météo spatiale : Tout-en-un",
    descAll: "Carte combinée pour orages magnétiques, activité solaire et aurores",
    cardStorms: "Météo spatiale : Orages magnétiques",
    descStorms: "Fond vidéo G1–G5, barres Kp 3h et prévisions à 3/27 jours",
    cardSolar: "Météo spatiale : Activité solaire",
    descSolar: "Couronne 171Å / HMI, classe RX, vent solaire Bz et taches actives",
    cardAurora: "Météo spatiale : Aurores boréales",
    descAurora: "Rideau d'aurore animé, probabilité locale et contrôle du ciel nocturne",
    badgeName: "Météo spatiale : Badge",
    badgeDesc: "Pilule compacte Kp, éruptions et aurores pour l'en-tête",
    secSummary: "Résumé",
    secStorms: "Tempêtes",
    secSolar: "Soleil",
    secAurora: "Aurores",
    calm: "Calme (G0)",
    unsettled: "Agité (Kp 4)",
    g1: "Tempête mineure (G1)",
    g2: "Modérée (G2)",
    g3: "Forte (G3)",
    g4: "Sévère (G4)",
    g5: "Extrême (G5)",
    now: "Maintenant",
    todayMax: "Max. aujourd'hui",
    tomorrow: "Demain",
    max24h: "Pic 24h",
    stormProb: "Probabilité d'orage",
    probCalm: "Calme",
    probDisturb: "Agité",
    probStorm: "Orage",
    view24h: "24 heures",
    view27d: "27 jours",
    peak27: "max",
    xrayClass: "Rayons X",
    radioF10: "Flux F10.7",
    solarWind: "Vent solaire",
    fieldBz: "Champ Bz",
    sunspots: "Taches",
    groupsUnit: "rég.",
    recentFlares: "Éruptions récentes",
    noFlares: "Aucune forte éruption en 24h",
    auroraZenith: "Aurore au zénith",
    auroraIndex: "Indice planétaire AI",
    darkSkyYes: "Ciel sombre · visible",
    darkSkyNo: "Jour ({0}°)",
    sunViewAnim: "Couronne",
    sunView171: "171 Å",
    sunViewHmi: "HMI",
    auroraViewAnim: "Aurore",
    auroraViewMap: "Carte ovale",
    refresh: "Actualiser",
    fold: "Plier / déplier",
    locDefault: "Lieu",
    kmPerSec: "km/s",
    nTesla: "nT",
    sfuUnit: "sfu",
    edDevice: "Entité Kp source (auto si vide)",
    edTitle: "Titre personnalisé (optionnel)",
    edCity: "Nom de localité personnalisé (optionnel)",
    edLocSource: "Source de coordonnées pour l'aurore",
    edLocIntegration: "Emplacement de l'intégration",
    edLocHaHome: "Domicile Home Assistant",
    edLocEntity: "Entité de localisation (person / zone)",
    edLocCustom: "Point sur la carte",
    edLocEntityPick: "Entité de localisation",
    edLocMap: "Choisir votre localité sur la carte",
    edSurface: "Style de surface",
    edSurfFrosted: "Verre dépoli",
    edSurfTinted: "Acrylique sombre",
    edSurfTheme: "Thème système",
    edLayout: "Disposition",
    edLayTabs: "Onglets",
    edLayShowcase: "Vitrine complète",
    edLayCompact: "Bandeau compact",
    edLang: "Langue de la carte",
    edLiveBg: "Fond animé / vidéo en direct",
    edFolded: "Démarrer replié",
    edBadgeMode: "Mode du badge",
    peekClean: "Vue nette (masquer les tuiles)",
    peekMetrics: "Aux données",
    openHd: "Plein écran (HD)",
    media171Title: "Couronne solaire · SDO/AIA 171 Å",
    mediaHmiTitle: "Taches solaires · SDO/HMI",
    mediaAuroraTitle: "Ovale auroral · IKI RAN",
    mediaLoading: "Chargement de l'image HD…",
    mediaUnavailable: "Image temporairement indisponible",
    zoomToggle: "Zoom 1× / 2×",
    closeViewer: "Fermer l'aperçu"
  },
  es: {
    nativeName: "Español",
    cardAll: "Clima espacial: Todo en uno",
    descAll: "Tarjeta combinada de tormentas magnéticas, actividad solar y auroras",
    cardStorms: "Clima espacial: Tormentas magnéticas",
    descStorms: "Fondo de vídeo G1–G5, barras Kp 3h y pronóstico de 3/27 días",
    cardSolar: "Clima espacial: Actividad solar",
    descSolar: "Corona 171Å / HMI, clase de rayos X, viento solar Bz y manchas",
    cardAurora: "Clima espacial: Aurora boreal",
    descAurora: "Cortina de aurora animada, probabilidad local y control de cielo oscuro",
    badgeName: "Clima espacial: Insignia",
    badgeDesc: "Píldora compacta de Kp, llamaradas y auroras para el encabezado",
    secSummary: "Resumen",
    secStorms: "Tormentas",
    secSolar: "Sol",
    secAurora: "Auroras",
    calm: "Calma (G0)",
    unsettled: "Inestable (Kp 4)",
    g1: "Tormenta menor (G1)",
    g2: "Moderada (G2)",
    g3: "Fuerte (G3)",
    g4: "Severa (G4)",
    g5: "Extrema (G5)",
    now: "Ahora",
    todayMax: "Máx. hoy",
    tomorrow: "Mañana",
    max24h: "Pico 24h",
    stormProb: "Probabilidad de tormenta",
    probCalm: "Calma",
    probDisturb: "Inest.",
    probStorm: "Tormenta",
    view24h: "24 horas",
    view27d: "27 días",
    peak27: "máx",
    xrayClass: "Rayos X",
    radioF10: "Flujo F10.7",
    solarWind: "Viento solar",
    fieldBz: "Campo Bz",
    sunspots: "Manchas",
    groupsUnit: "reg.",
    recentFlares: "Llamaradas recientes",
    noFlares: "Sin llamaradas fuertes en 24h",
    auroraZenith: "Aurora cenital",
    auroraIndex: "Índice planetario AI",
    darkSkyYes: "Cielo oscuro · visible",
    darkSkyNo: "Luz diurna ({0}°)",
    sunViewAnim: "Corona",
    sunView171: "171 Å",
    sunViewHmi: "HMI",
    auroraViewAnim: "Aurora",
    auroraViewMap: "Mapa oval",
    refresh: "Actualizar datos",
    fold: "Plegar / desplegar",
    locDefault: "Ubicación",
    kmPerSec: "km/s",
    nTesla: "nT",
    sfuUnit: "sfu",
    edDevice: "Sensor Kp base (automático si vacío)",
    edTitle: "Título personalizado (opcional)",
    edCity: "Nombre de localidad (opcional)",
    edLocSource: "Fuente de ubicación para aurora",
    edLocIntegration: "Ubicación de la integración",
    edLocHaHome: "Hogar de Home Assistant",
    edLocEntity: "Entidad de ubicación (person / zone)",
    edLocCustom: "Punto en el mapa",
    edLocEntityPick: "Entidad de ubicación",
    edLocMap: "Elige tu localidad en el mapa",
    edSurface: "Estilo de superficie",
    edSurfFrosted: "Cristal esmerilado",
    edSurfTinted: "Acrílico oscuro",
    edSurfTheme: "Tema del sistema",
    edLayout: "Diseño de tarjeta",
    edLayTabs: "Pestañas",
    edLayShowcase: "Vista completa",
    edLayCompact: "Franja compacta",
    edLang: "Idioma de tarjeta",
    edLiveBg: "Fondo animado / vídeo en vivo",
    edFolded: "Iniciar plegada",
    edBadgeMode: "Modo de insignia",
    peekClean: "Vista limpia (ocultar paneles)",
    peekMetrics: "A los datos",
    openHd: "Pantalla completa (HD)",
    media171Title: "Corona solar · SDO/AIA 171 Å",
    mediaHmiTitle: "Manchas solares · SDO/HMI",
    mediaAuroraTitle: "Óvalo auroral · IKI RAN",
    mediaLoading: "Cargando imagen HD…",
    mediaUnavailable: "Imagen temporalmente no disponible",
    zoomToggle: "Zoom 1× / 2×",
    closeViewer: "Cerrar visor"
  },
  it: {
    nativeName: "Italiano",
    cardAll: "Meteo spaziale: Tutto in uno",
    descAll: "Scheda combinata per tempeste magnetiche, attività solare e aurore",
    cardStorms: "Meteo spaziale: Tempeste magnetiche",
    descStorms: "Sfondo video G1–G5, barre Kp 3h e previsioni a 3/27 giorni",
    cardSolar: "Meteo spaziale: Attività solare",
    descSolar: "Corona 171Å / HMI, classe raggi X, vento solare Bz e macchie",
    cardAurora: "Meteo spaziale: Aurora boreale",
    descAurora: "Aurora animata, probabilità locale e verifica cielo buio",
    badgeName: "Meteo spaziale: Badge",
    badgeDesc: "Pillola compatta Kp, brillamenti e aurore per l'intestazione",
    secSummary: "Riepilogo",
    secStorms: "Tempeste",
    secSolar: "Sole",
    secAurora: "Aurore",
    calm: "Calmo (G0)",
    unsettled: "Instabile (Kp 4)",
    g1: "Tempesta minore (G1)",
    g2: "Moderata (G2)",
    g3: "Forte (G3)",
    g4: "Severa (G4)",
    g5: "Estrema (G5)",
    now: "Ora",
    todayMax: "Max oggi",
    tomorrow: "Domani",
    max24h: "Picco 24h",
    stormProb: "Probabilità tempesta",
    probCalm: "Calmo",
    probDisturb: "Instab.",
    probStorm: "Tempesta",
    view24h: "24 ore",
    view27d: "27 giorni",
    peak27: "max",
    xrayClass: "Raggi X",
    radioF10: "Flusso F10.7",
    solarWind: "Vento solare",
    fieldBz: "Campo Bz",
    sunspots: "Macchie",
    groupsUnit: "reg.",
    recentFlares: "Brillamenti recenti",
    noFlares: "Nessun brillamento forte in 24h",
    auroraZenith: "Aurora allo zenit",
    auroraIndex: "Indice planetario AI",
    darkSkyYes: "Cielo buio · visibile",
    darkSkyNo: "Luce diurna ({0}°)",
    sunViewAnim: "Corona",
    sunView171: "171 Å",
    sunViewHmi: "HMI",
    auroraViewAnim: "Aurora",
    auroraViewMap: "Mappa ovale",
    refresh: "Aggiorna dati",
    fold: "Comprimi / espandi",
    locDefault: "Posizione",
    kmPerSec: "km/s",
    nTesla: "nT",
    sfuUnit: "sfu",
    edDevice: "Sensore Kp sorgente (auto se vuoto)",
    edTitle: "Titolo personalizzato (opzionale)",
    edCity: "Nome località (opzionale)",
    edLocSource: "Fonte posizione per aurora",
    edLocIntegration: "Posizione dell'integrazione",
    edLocHaHome: "Casa Home Assistant",
    edLocEntity: "Entità posizione (person / zone)",
    edLocCustom: "Punto sulla mappa",
    edLocEntityPick: "Entità posizione",
    edLocMap: "Scegli la località sulla mappa",
    edSurface: "Stile superficie",
    edSurfFrosted: "Vetro satinato",
    edSurfTinted: "Acrilico scuro",
    edSurfTheme: "Tema di sistema",
    edLayout: "Layout scheda",
    edLayTabs: "Schede",
    edLayShowcase: "Vetrina completa",
    edLayCompact: "Striscia compatta",
    edLang: "Lingua scheda",
    edLiveBg: "Sfondo animato / video live",
    edFolded: "Avvia compressa",
    edBadgeMode: "Modalità badge",
    peekClean: "Vista pulita (nascondi riquadri)",
    peekMetrics: "Ai dati",
    openHd: "Schermo intero (HD)",
    media171Title: "Corona solare · SDO/AIA 171 Å",
    mediaHmiTitle: "Macchie solari · SDO/HMI",
    mediaAuroraTitle: "Ovale aurorale · IKI RAN",
    mediaLoading: "Caricamento immagine HD…",
    mediaUnavailable: "Immagine temporaneamente non disponibile",
    zoomToggle: "Zoom 1× / 2×",
    closeViewer: "Chiudi anteprima"
  },
  pl: {
    nativeName: "Polski",
    cardAll: "Pogoda kosmiczna: Wszystko w jednym",
    descAll: "Karta zbiorcza burz magnetycznych, aktywności Słońca i zorzy",
    cardStorms: "Pogoda kosmiczna: Burze magnetyczne",
    descStorms: "Tło wideo G1–G5, słupki Kp 3h i prognoza na 3/27 dni",
    cardSolar: "Pogoda kosmiczna: Aktywność słoneczna",
    descSolar: "Korona 171Å / HMI, klasa rentgenowska, wiatr Bz i plamy",
    cardAurora: "Pogoda kosmiczna: Zorza polarna",
    descAurora: "Animowana zorza, lokalne prawdopodobieństwo i kontrola ciemnego nieba",
    badgeName: "Pogoda kosmiczna: Plakietka",
    badgeDesc: "Kompaktowa pigułka Kp, rozbłysków i zorzy do nagłówka",
    secSummary: "Podsumowanie",
    secStorms: "Burze",
    secSolar: "Słońce",
    secAurora: "Zorza",
    calm: "Spokojnie (G0)",
    unsettled: "Zaburzenia (Kp 4)",
    g1: "Słaba burza (G1)",
    g2: "Umiarkowana (G2)",
    g3: "Silna (G3)",
    g4: "Bardzo silna (G4)",
    g5: "Ekstremalna (G5)",
    now: "Teraz",
    todayMax: "Maks. dziś",
    tomorrow: "Jutro",
    max24h: "Szczyt 24h",
    stormProb: "Prawdopodobieństwo burzy",
    probCalm: "Spokój",
    probDisturb: "Zaburz.",
    probStorm: "Burza",
    view24h: "24 godz.",
    view27d: "27 dni",
    peak27: "szczyt",
    xrayClass: "Rentgen",
    radioF10: "Strumień F10.7",
    solarWind: "Wiatr słoneczny",
    fieldBz: "Pole Bz",
    sunspots: "Plamy",
    groupsUnit: "obsz.",
    recentFlares: "Ostatnie rozbłyski",
    noFlares: "Brak silnych rozbłysków w 24h",
    auroraZenith: "Zorza w zenicie",
    auroraIndex: "Planetarny indeks AI",
    darkSkyYes: "Ciemne niebo · widoczna",
    darkSkyNo: "Jasno ({0}°)",
    sunViewAnim: "Korona",
    sunView171: "171 Å",
    sunViewHmi: "HMI",
    auroraViewAnim: "Zorza",
    auroraViewMap: "Mapa owalu",
    refresh: "Odśwież dane",
    fold: "Zwiń / rozwiń",
    locDefault: "Lokalizacja",
    kmPerSec: "km/s",
    nTesla: "nT",
    sfuUnit: "sfu",
    edDevice: "Źródłowy sensor Kp (auto jeśli puste)",
    edTitle: "Własny tytuł karty (opcjonalnie)",
    edCity: "Własna nazwa miejscowości (opcjonalnie)",
    edLocSource: "Źródło lokalizacji dla zorzy",
    edLocIntegration: "Lokalizacja z integracji",
    edLocHaHome: "Dom Home Assistant",
    edLocEntity: "Encja lokalizacji (person / zone)",
    edLocCustom: "Punkt na mapie",
    edLocEntityPick: "Encja lokalizacji",
    edLocMap: "Wybierz miejscowość na mapie",
    edSurface: "Styl tła",
    edSurfFrosted: "Matowe szkło",
    edSurfTinted: "Ciemny akryl",
    edSurfTheme: "Motyw systemu",
    edLayout: "Układ karty",
    edLayTabs: "Karty (kompaktowo)",
    edLayShowcase: "Pełny widok",
    edLayCompact: "Kompaktowy pasek",
    edLang: "Język karty",
    edLiveBg: "Animowane / wideo tło na żywo",
    edFolded: "Domyślnie zwinięta",
    edBadgeMode: "Tryb plakietki",
    peekClean: "Czysty kadr (ukryj kafelki)",
    peekMetrics: "Do danych",
    openHd: "Pełny ekran (HD)",
    media171Title: "Korona słoneczna · SDO/AIA 171 Å",
    mediaHmiTitle: "Plamy słoneczne · SDO/HMI",
    mediaAuroraTitle: "Owal zorzowy · IKI RAN",
    mediaLoading: "Ładowanie obrazu HD…",
    mediaUnavailable: "Obraz tymczasowo niedostępny",
    zoomToggle: "Powiększenie 1× / 2×",
    closeViewer: "Zamknij podgląd"
  },
  "zh-Hans": {
    nativeName: "简体中文",
    cardAll: "空间天气：全能卡片",
    descAll: "集地磁暴、太阳活动与极光预报于一体的动态卡片",
    cardStorms: "空间天气：地磁暴",
    descStorms: "G1–G5 实时视频背景、3小时 Kp 柱状图与 3/27 天预报",
    cardSolar: "空间天气：太阳活动",
    descSolar: "171Å / HMI 日冕图像、X 射线耀斑等级、太阳风 Bz 与黑子群",
    cardAurora: "空间天气：极光预报",
    descAurora: "动态极光帷幕、任意地点天顶极光概率与夜空暗度检测",
    badgeName: "空间天气：顶部徽章",
    badgeDesc: "适用于面板顶栏的紧凑 Kp、耀斑与极光胶囊徽章",
    secSummary: "概览",
    secStorms: "磁暴",
    secSolar: "太阳",
    secAurora: "极光",
    calm: "平静 (G0)",
    unsettled: "扰动 (Kp 4)",
    g1: "弱磁暴 (G1)",
    g2: "中等磁暴 (G2)",
    g3: "强磁暴 (G3)",
    g4: "严重磁暴 (G4)",
    g5: "极强磁暴 (G5)",
    now: "当前",
    todayMax: "今日峰值",
    tomorrow: "明日",
    max24h: "24h峰值",
    stormProb: "磁暴概率",
    probCalm: "平静",
    probDisturb: "扰动",
    probStorm: "磁暴",
    view24h: "24小时",
    view27d: "27天",
    peak27: "峰值",
    xrayClass: "X射线",
    radioF10: "F10.7流量",
    solarWind: "太阳风",
    fieldBz: "磁场 Bz",
    sunspots: "太阳黑子",
    groupsUnit: "群",
    recentFlares: "近期太阳耀斑",
    noFlares: "过去24小时无强耀斑",
    auroraZenith: "天顶极光",
    auroraIndex: "行星极光指数 AI",
    darkSkyYes: "夜空晴暗 · 可见",
    darkSkyNo: "白昼 ({0}°)",
    sunViewAnim: "日冕动画",
    sunView171: "171 Å",
    sunViewHmi: "HMI",
    auroraViewAnim: "极光动画",
    auroraViewMap: "极光卵图",
    refresh: "刷新数据",
    fold: "折叠 / 展开",
    locDefault: "位置",
    kmPerSec: "km/s",
    nTesla: "nT",
    sfuUnit: "sfu",
    edDevice: "基础 Kp 实体（留空自动识别）",
    edTitle: "自定义卡片标题（可选）",
    edCity: "自定义地点名称（可选）",
    edLocSource: "极光计算坐标来源",
    edLocIntegration: "使用集成设备位置",
    edLocHaHome: "Home Assistant 家庭坐标",
    edLocEntity: "位置实体 (person / zone)",
    edLocCustom: "地图选点",
    edLocEntityPick: "位置实体",
    edLocMap: "在地图上选择您的地点",
    edSurface: "卡片表面材质",
    edSurfFrosted: "磨砂玻璃",
    edSurfTinted: "深色亚克力",
    edSurfTheme: "跟随系统主题",
    edLayout: "卡片布局",
    edLayTabs: "分段标签页",
    edLayShowcase: "单页全景展示",
    edLayCompact: "紧凑长条",
    edLang: "卡片语言",
    edLiveBg: "启用实时动画 / 视频背景",
    edFolded: "默认折叠",
    edBadgeMode: "徽章指标模式",
    peekClean: "纯净画面（隐藏遮挡面板）",
    peekMetrics: "返回数据",
    openHd: "全屏高清 (HD)",
    media171Title: "太阳日冕 · SDO/AIA 171 Å",
    mediaHmiTitle: "太阳黑子 · SDO/HMI",
    mediaAuroraTitle: "极光卵分布图 · IKI RAN",
    mediaLoading: "正在加载高清图像…",
    mediaUnavailable: "图像暂时不可用",
    zoomToggle: "缩放 1× / 2×",
    closeViewer: "关闭预览"
  }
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
  if (LAST_DISCOVERED_KP.entityId && states[LAST_DISCOVERED_KP.entityId]) {
    return LAST_DISCOVERED_KP.entityId;
  }
  for (const [eid, st] of Object.entries(states)) {
    if (eid.startsWith("sensor.") && eid.endsWith("_kp_current") && st?.attributes?.location_slug) {
      LAST_DISCOVERED_KP = {
        entityId: eid,
        slug: st.attributes.location_slug || st.attributes.city_alias || "",
      };
      return eid;
    }
  }
  for (const eid of Object.keys(states)) {
    if (eid.startsWith("sensor.") && eid.includes("kp_current")) {
      LAST_DISCOVERED_KP = { entityId: eid, slug: "" };
      return eid;
    }
  }
  return "";
}

function resolveXrasBundle(hass, config) {
  const states = hass?.states || {};
  const kpId = findPrimaryKpEntity(hass, config?.entity || config?.entity_kp_current);
  const kpObj = kpId ? states[kpId] : null;
  const slug =
    kpObj?.attributes?.location_slug ||
    kpObj?.attributes?.city_alias ||
    LAST_DISCOVERED_KP.slug ||
    "";
  const entryId = kpObj?.attributes?.entry_id || "";

  const pick = (suffix) => {
    const legacyCfg = config?.[`entity_${suffix}`];
    if (legacyCfg && states[legacyCfg]) return states[legacyCfg];
    if (slug) {
      const direct = states[`sensor.${slug}_${suffix}`];
      if (direct) return direct;
    }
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

function buildMediaProxyUrl(bundle, kind, wantHd = false) {
  const solarAttrs = bundle?.xrayClass?.attributes || bundle?.flareStatus?.attributes || {};
  const aurAttrs = bundle?.auroraProb?.attributes || {};
  const eidQ = bundle?.entryId ? `?entry_id=${encodeURIComponent(bundle.entryId)}` : "";
  let base = "";
  if (kind === "171") {
    base = solarAttrs.sun_corona_proxy || `/api/xras_space_weather/media/sun_corona.webp${eidQ}`;
  } else if (kind === "hmi") {
    base = solarAttrs.sun_hmi_proxy || `/api/xras_space_weather/media/sun_hmi.webp${eidQ}`;
  } else {
    base = aurAttrs.aurora_map_proxy || `/api/xras_space_weather/media/aurora_map.webp${eidQ}`;
  }
  if (!wantHd) return base;
  return base.includes("?") ? `${base}&hd=1` : `${base}?hd=1`;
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
  ha-card.sw-card.surface-theme {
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
  ha-card.sw-card.surface-theme .sw-stage { opacity: 0.22; }
  .sw-bg-video, .sw-bg-img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    opacity: 0.78;
    transition: opacity 0.45s ease;
  }
  .sw-bg-img {
    object-fit: contain;
    background: radial-gradient(circle, #180c04 0%, #05060b 78%);
    opacity: 0;
  }
  .sw-bg-img.is-loaded { opacity: 0.9; }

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

  /* Foreground Clean Frame Mode (Issue #6) */
  .sw-clean-view {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .sw-clean-canvas {
    position: relative;
    width: 100%;
    aspect-ratio: 1 / 1;
    max-height: 330px;
    min-height: 220px;
    border-radius: 16px;
    overflow: hidden;
    background: radial-gradient(circle at 50% 50%, #121524 0%, #05060b 82%);
    box-shadow: var(--sw-rim), 0 8px 22px rgba(0, 0, 0, 0.36);
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: zoom-in;
  }
  .sw-clean-img {
    position: relative;
    z-index: 1;
    width: 100%;
    height: 100%;
    object-fit: contain;
    opacity: 0;
    transition: opacity 0.32s ease, transform 0.22s ease;
  }
  .sw-clean-img.is-loaded { opacity: 1; }
  .sw-clean-canvas:hover .sw-clean-img.is-loaded { transform: scale(1.015); }
  .sw-img-spinner {
    position: absolute;
    width: 28px;
    height: 28px;
    border-radius: 50%;
    border: 2.5px solid rgba(255, 255, 255, 0.18);
    border-top-color: var(--sw-accent, #38ef7d);
    animation: sw-spin 0.75s linear infinite;
    z-index: 0;
  }
  .sw-img-spinner.is-hidden { display: none; }
  .sw-clean-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    flex-wrap: wrap;
    padding: 6px 9px;
    border-radius: 13px;
    background: var(--sw-tile-bg);
    box-shadow: var(--sw-rim);
    backdrop-filter: blur(12px);
    -webkit-backdrop-filter: blur(12px);
  }
  .sw-clean-meta {
    font-size: 11px;
    opacity: 0.86;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    max-width: 100%;
  }
`;

const SUITE_SHEET = createConstructableSheet(SUITE_STYLES);

const DIALOG_STYLES = `
  dialog.sw-dlg {
    padding: 0;
    border: none;
    outline: none;
    background: transparent;
    color: #f5f5f7;
    max-width: min(94vw, 760px);
    max-height: 92vh;
    width: min(94vw, 760px);
    margin: auto;
    overflow: visible;
  }
  dialog.sw-dlg::backdrop {
    background: rgba(4, 6, 12, 0.78);
    backdrop-filter: blur(14px) saturate(1.3);
    -webkit-backdrop-filter: blur(14px) saturate(1.3);
  }
  .sw-dlg-panel {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 12px 14px calc(12px + env(safe-area-inset-bottom, 0px));
    border-radius: 22px;
    background: rgba(14, 16, 26, 0.92);
    box-shadow: 0.5px 0.5px 1px 0px rgba(255,255,255,0.35) inset, 0 24px 64px rgba(0,0,0,0.65);
    border: 1px solid rgba(255, 255, 255, 0.14);
    max-height: 90vh;
    box-sizing: border-box;
  }
  .sw-dlg-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
  }
  .sw-dlg-tabs {
    display: inline-flex;
    gap: 4px;
    padding: 3px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.08);
  }
  .sw-dlg-btn {
    appearance: none;
    border: none;
    outline: none;
    height: 30px;
    padding: 0 11px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.10);
    color: #f5f5f7;
    font-family: inherit;
    font-size: 12px;
    font-weight: 600;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
    cursor: pointer;
    transition: background 0.16s ease, transform 0.12s ease;
  }
  .sw-dlg-btn.tab { background: transparent; color: rgba(245,245,247,0.74); }
  .sw-dlg-btn.tab.active { background: rgba(255,255,255,0.22); color: #fff; }
  .sw-dlg-btn:hover { background: rgba(255, 255, 255, 0.22); }
  .sw-dlg-btn:active { transform: scale(0.94); }
  .sw-dlg-btn.icon { width: 30px; padding: 0; }
  .sw-dlg-btn ha-icon { --mdc-icon-size: 16px; }
  .sw-dlg-viewport {
    position: relative;
    width: 100%;
    aspect-ratio: 1 / 1;
    max-height: min(68vh, 640px);
    border-radius: 16px;
    overflow: hidden;
    background: radial-gradient(circle at 50% 50%, #101322 0%, #04050a 85%);
    display: flex;
    align-items: center;
    justify-content: center;
    touch-action: none;
    user-select: none;
    cursor: zoom-in;
  }
  .sw-dlg-viewport.is-zoomed { cursor: grab; }
  .sw-dlg-viewport.is-dragging { cursor: grabbing; }
  .sw-dlg-img {
    width: 100%;
    height: 100%;
    object-fit: contain;
    opacity: 0;
    transform-origin: center center;
    transition: opacity 0.28s ease;
    pointer-events: none;
  }
  .sw-dlg-img.is-loaded { opacity: 1; }
  .sw-dlg-status {
    position: absolute;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    font-size: 12px;
    opacity: 0.82;
    pointer-events: none;
  }
  .sw-dlg-spinner {
    width: 30px;
    height: 30px;
    border-radius: 50%;
    border: 2.5px solid rgba(255, 255, 255, 0.18);
    border-top-color: #38ef7d;
    animation: sw-spin 0.75s linear infinite;
  }
  .sw-dlg-meta {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 8px 11px;
    border-radius: 14px;
    background: rgba(255, 255, 255, 0.06);
  }
  .sw-dlg-title { font-size: 13px; font-weight: 700; }
  .sw-dlg-chips { display: flex; flex-wrap: wrap; gap: 5px; font-size: 11px; }
  .sw-dlg-chip {
    padding: 2px 8px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.11);
    font-weight: 600;
  }
`;

const DIALOG_SHEET = createConstructableSheet(DIALOG_STYLES);

class SpaceWeatherMediaDialog extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._hass = null;
    this._bundle = null;
    this._lang = "ru";
    this._kind = "171";
    this._zoomed = false;
    this._panX = 0;
    this._panY = 0;
    this._drag = null;
    this._seq = 0;
    this._built = false;
  }

  _ensureDialogShell() {
    if (this._built) return;
    this._built = true;
    adoptStyles(this.shadowRoot, DIALOG_SHEET, DIALOG_STYLES);
    const dlg = document.createElement("dialog");
    dlg.className = "sw-dlg";
    dlg.innerHTML = DIALOG_MARKUP;
    this.shadowRoot.appendChild(dlg);
    bindDialogViewport(this, dlg);
  }

  showViewer(hass, bundle, kind, lang) {
    this._ensureDialogShell();
    this._hass = hass;
    this._bundle = bundle;
    this._lang = lang || "ru";
    const dlg = this.shadowRoot.querySelector("dialog.sw-dlg");
    if (dlg && !dlg.open) {
      if (typeof dlg.showModal === "function") dlg.showModal();
      else dlg.setAttribute("open", "");
    }
    this._setKind(["171", "hmi", "aurora"].includes(kind) ? kind : "171");
  }

  hideViewer() {
    const dlg = this.shadowRoot?.querySelector("dialog.sw-dlg");
    if (!dlg) return;
    if (typeof dlg.close === "function" && dlg.open) dlg.close();
    else dlg.removeAttribute("open");
  }

  _toggleZoom(force = null) {
    this._zoomed = typeof force === "boolean" ? force : !this._zoomed;
    if (!this._zoomed) { this._panX = 0; this._panY = 0; }
    this._applyTransform();
  }

  _applyTransform() {
    const dlg = this.shadowRoot?.querySelector("dialog.sw-dlg");
    if (!dlg) return;
    dlg.querySelector(".sw-dlg-viewport").classList.toggle("is-zoomed", this._zoomed);
    dlg.querySelector(".sw-dlg-ztxt").textContent = this._zoomed ? "2×" : "1×";
    dlg.querySelector("[data-dlg-zoom] ha-icon").setAttribute(
      "icon",
      this._zoomed ? "mdi:magnify-minus-outline" : "mdi:magnify-plus-outline"
    );
    dlg.querySelector(".sw-dlg-img").style.transform = this._zoomed
      ? `translate3d(${this._panX}px,${this._panY}px,0) scale(2.2)`
      : "none";
  }

  async _setKind(kind) {
    this._kind = kind;
    this._toggleZoom(false);
    const dlg = this.shadowRoot.querySelector("dialog.sw-dlg");
    const lang = this._lang;
    const b = this._bundle || {};
    dlg.querySelector('[data-dlg-kind="aurora"]').textContent = `🌌 ${tr(lang, "auroraViewMap")}`;
    dlg.querySelectorAll("[data-dlg-kind]").forEach((el) => {
      el.classList.toggle("active", el.getAttribute("data-dlg-kind") === kind);
    });
    dlg.querySelector("[data-dlg-zoom]").title = tr(lang, "zoomToggle");
    dlg.querySelector("[data-dlg-close]").title = tr(lang, "closeViewer");
    const tKey = kind === "171" ? "media171Title" : kind === "hmi" ? "mediaHmiTitle" : "mediaAuroraTitle";
    dlg.querySelector(".sw-dlg-title").textContent = tr(lang, tKey);
    dlg.querySelector(".sw-dlg-chips").innerHTML = buildDialogChipsHtml(b, kind, lang);

    const img = dlg.querySelector(".sw-dlg-img");
    const st = dlg.querySelector(".sw-dlg-status");
    const sp = dlg.querySelector(".sw-dlg-spinner");
    const tx = dlg.querySelector(".sw-dlg-stxt");
    img.classList.remove("is-loaded");
    img.removeAttribute("src");
    st.style.display = "flex";
    sp.style.display = "block";
    tx.textContent = tr(lang, "mediaLoading");

    const seq = ++this._seq;
    const blobUrl = await fetchAuthBlobUrl(this._hass, buildMediaProxyUrl(b, kind, true));
    if (seq !== this._seq) return;
    if (!blobUrl) { sp.style.display = "none"; tx.textContent = tr(lang, "mediaUnavailable"); return; }
    img.onload = () => { if (seq === this._seq) { st.style.display = "none"; img.classList.add("is-loaded"); } };
    img.src = blobUrl;
  }
}
const DIALOG_MARKUP = `<div class="sw-dlg-panel">
  <div class="sw-dlg-top">
    <div class="sw-dlg-tabs">
      <button class="sw-dlg-btn tab" data-dlg-kind="171">☀️ 171 Å</button>
      <button class="sw-dlg-btn tab" data-dlg-kind="hmi">⚫ HMI</button>
      <button class="sw-dlg-btn tab" data-dlg-kind="aurora"></button>
    </div>
    <div style="display:flex;gap:6px;align-items:center;">
      <button class="sw-dlg-btn" data-dlg-zoom="1"><ha-icon icon="mdi:magnify-plus-outline"></ha-icon><span class="sw-dlg-ztxt">1×</span></button>
      <button class="sw-dlg-btn icon" data-dlg-close="1"><ha-icon icon="mdi:close"></ha-icon></button>
    </div>
  </div>
  <div class="sw-dlg-viewport">
    <div class="sw-dlg-status"><div class="sw-dlg-spinner"></div><span class="sw-dlg-stxt"></span></div>
    <img class="sw-dlg-img" alt="Space Weather HD" />
  </div>
  <div class="sw-dlg-meta"><div class="sw-dlg-title"></div><div class="sw-dlg-chips"></div></div>
</div>`;

function bindDialogViewport(host, dlg) {
  dlg.addEventListener("click", (e) => {
    if (e.target === dlg || e.target.closest("[data-dlg-close]")) return host.hideViewer();
    const kb = e.target.closest("[data-dlg-kind]");
    if (kb) return host._setKind(kb.getAttribute("data-dlg-kind"));
    if (e.target.closest("[data-dlg-zoom]")) host._toggleZoom();
  });
  dlg.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      const order = ["171", "hmi", "aurora"];
      const i = order.indexOf(host._kind);
      host._setKind(order[(i + (e.key === "ArrowRight" ? 1 : 2)) % 3]);
    }
  });
  const vp = dlg.querySelector(".sw-dlg-viewport");
  vp.addEventListener("dblclick", (e) => { e.preventDefault(); host._toggleZoom(); });
  vp.addEventListener("wheel", (e) => {
    e.preventDefault();
    if (e.deltaY < 0 && !host._zoomed) host._toggleZoom(true);
    else if (e.deltaY > 0 && host._zoomed) host._toggleZoom(false);
  }, { passive: false });
  vp.addEventListener("pointerdown", (e) => {
    if (!host._zoomed) return;
    host._drag = { x: e.clientX - host._panX, y: e.clientY - host._panY };
    vp.classList.add("is-dragging");
    try { vp.setPointerCapture(e.pointerId); } catch (_err) {}
  });
  vp.addEventListener("pointermove", (e) => {
    if (!host._drag) return;
    host._panX = Math.max(-220, Math.min(220, e.clientX - host._drag.x));
    host._panY = Math.max(-220, Math.min(220, e.clientY - host._drag.y));
    host._applyTransform();
  });
  const stop = () => { host._drag = null; vp.classList.remove("is-dragging"); };
  vp.addEventListener("pointerup", stop);
  vp.addEventListener("pointercancel", stop);
}

function buildDialogChipsHtml(b, kind, lang) {
  const chips = [];
  if (kind === "171") {
    const xCls = b.xrayClass?.state && b.xrayClass.state !== "unavailable" ? b.xrayClass.state : "—";
    chips.push(`${tr(lang, "xrayClass")}: ${xCls}`);
    if (b.f10?.state && b.f10.state !== "unavailable") {
      chips.push(`${tr(lang, "radioF10")}: ${Math.round(Number(b.f10.state))} ${tr(lang, "sfuUnit")}`);
    }
    if (b.swv?.state && b.swv.state !== "unavailable") {
      chips.push(`${tr(lang, "solarWind")}: ${Math.round(Number(b.swv.state))} ${tr(lang, "kmPerSec")}`);
    }
    if (b.flareLast?.state) chips.push(b.flareLast.state);
  } else if (kind === "hmi") {
    const spA = b.sunspots?.attributes || b.f10?.attributes || {};
    const cnt =
      b.sunspots?.state && b.sunspots.state !== "unavailable"
        ? Math.round(Number(b.sunspots.state))
        : (spA.sunspots_total_groups ?? 0);
    chips.push(`${tr(lang, "sunspots")}: ${cnt} ${tr(lang, "groupsUnit")}`);
    for (const s of Array.isArray(spA.sunspots_items) ? spA.sunspots_items.slice(0, 5) : []) {
      const reg = s.reg || s.num || "";
      const mt = s.type || s.cls || "";
      if (reg) chips.push(`AR ${reg}${s.spots ? ` · ${s.spots}` : ""}${mt ? ` (${mt})` : ""}`);
    }
  } else {
    const pct = b.auroraProb?.state && b.auroraProb.state !== "unavailable" ? Math.round(Number(b.auroraProb.state)) : 0;
    const ai = b.auroraIdx?.state && b.auroraIdx.state !== "unavailable" ? Number(b.auroraIdx.state).toFixed(1) : "—";
    chips.push(`${tr(lang, "auroraZenith")}: ${pct}%`, `AI: ${ai}`);
    if (b.swBz?.state && b.swBz.state !== "unavailable") {
      const bz = Number(b.swBz.state);
      if (!isNaN(bz)) chips.push(`Bz: ${bz > 0 ? "+" : ""}${bz.toFixed(1)} ${tr(lang, "nTesla")}`);
    }
  }
  return chips.map((c) => `<span class="sw-dlg-chip">${escapeHtml(c)}</span>`).join("");
}

function openMediaLightbox(hass, bundle, kind, lang) {
  if (typeof document === "undefined" || !document.body) return null;
  let el = document.body.querySelector("dialog-space-weather-media");
  if (!el) {
    el = document.createElement("dialog-space-weather-media");
    document.body.appendChild(el);
  }
  el.showViewer(hass, bundle, kind, lang);
  return el;
}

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
    this._spinTimer = null;
    this._activeTab = "summary";
    this._forecastHorizon = "24h";
    this._selected27Idx = null;
    this._sunMediaMode = "anim"; // anim | 171 | hmi
    this._auroraMediaMode = "anim"; // anim | map
    this._cleanPreviewDomain = null; // null | "solar" | "aurora"
    this._customPoint = null;
    this._lastPointKey = "";
    this._lastStatesRef = null;
    this._lastLang = "";
    this._lastSig = "";
    this._lastStageKey = "";
    this._shellBuilt = false;
  }

  disconnectedCallback() {
    if (this._spinTimer) {
      clearTimeout(this._spinTimer);
      this._spinTimer = null;
    }
    this._spinning = false;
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
    this._lastStageKey = "";
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
    if (hass?.states && hass.states === this._lastStatesRef && hass.language === this._lastLang) {
      return;
    }
    this._lastStatesRef = hass?.states || null;
    this._lastLang = hass?.language || "";
    const b = resolveXrasBundle(hass, this._config);
    const locEnt = this._config.location_entity ? hass?.states?.[this._config.location_entity] : null;
    const sig = [
      b.kp?.state,
      b.kp?.last_updated,
      b.auroraProb?.state,
      b.xrayClass?.state,
      b.flareStatus?.state,
      b.sunspots?.state,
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

  _buildStageInner(domainFocus, bundle, auroraPct, suppressBgImg = false) {
    if (this._config.live_background === false) return { key: "off", style: "", html: "" };
    if (domainFocus === "storms") {
      const vUrl = kpVideoUrl(bundle.kp?.state);
      return {
        key: `storms:${vUrl}`,
        style: "",
        html: `<video class="sw-bg-video" src="${vUrl}" autoplay loop muted playsinline webkit-playsinline disablePictureInPicture></video>`,
      };
    }
    if (domainFocus === "solar") {
      const xCls = String(bundle.xrayClass?.state || "B").toUpperCase();
      const core = xCls.startsWith("X") ? "rgba(255,68,220,0.88)" : xCls.startsWith("M") ? "rgba(255,75,43,0.88)" : "rgba(255,190,52,0.82)";
      const cor = xCls.startsWith("X") ? "rgba(180,30,255,0.45)" : xCls.startsWith("M") ? "rgba(255,60,0,0.44)" : "rgba(255,105,0,0.34)";
      const showImg = !suppressBgImg && (this._sunMediaMode === "171" || this._sunMediaMode === "hmi");
      return {
        key: `solar:${xCls[0] || "B"}:${showImg ? this._sunMediaMode : "anim"}`,
        style: `--solar-core:${core};--solar-corona:${cor};`,
        html: `<div class="sw-bg-solar"></div>${showImg ? `<img class="sw-bg-img" data-auth-img="${this._sunMediaMode}" alt="Sun" />` : ""}`,
      };
    }
    const alpha = Math.min(0.88, Math.max(0.28, 0.28 + (Number(auroraPct) || 0) / 115)).toFixed(2);
    const showMap = !suppressBgImg && this._auroraMediaMode === "map";
    return {
      key: `aurora:${alpha}:${showMap ? "map" : "anim"}`,
      style: `--aurora-alpha:${alpha};`,
      html: `<div class="sw-bg-aurora"><div class="sw-aurora-ribbon"></div></div>${showMap ? `<img class="sw-bg-img" data-auth-img="aurora" alt="Aurora Oval" />` : ""}`,
    };
  }

  _renderCleanFrame(domain, b, lang, effAuroraPct) {
    const isSolar = domain === "solar";
    const mediaKind = isSolar ? (this._sunMediaMode === "hmi" ? "hmi" : "171") : "aurora";
    let metaText = "";
    if (mediaKind === "171") {
      const xCls = b.xrayClass?.state && b.xrayClass.state !== "unavailable" ? b.xrayClass.state : "—";
      const f10Val = b.f10?.state && b.f10.state !== "unavailable" ? Math.round(Number(b.f10.state)) : "—";
      metaText = `${tr(lang, "xrayClass")} ${xCls} · F10.7 ${f10Val}`;
    } else if (mediaKind === "hmi") {
      const spA = b.sunspots?.attributes || b.f10?.attributes || {};
      const cnt = b.sunspots?.state && b.sunspots.state !== "unavailable" ? Math.round(Number(b.sunspots.state)) : (spA.sunspots_total_groups ?? 0);
      const regs = (Array.isArray(spA.sunspots_items) ? spA.sunspots_items.slice(0, 3) : [])
        .map((s) => s.reg || s.num)
        .filter(Boolean)
        .map((r) => `AR ${r}`)
        .join(", ");
      metaText = `${tr(lang, "sunspots")}: ${cnt} ${tr(lang, "groupsUnit")}${regs ? ` · ${regs}` : ""}`;
    } else {
      const aiVal = b.auroraIdx?.state && b.auroraIdx.state !== "unavailable" ? Number(b.auroraIdx.state).toFixed(1) : "—";
      metaText = `${tr(lang, "auroraZenith")} ${effAuroraPct}% · AI ${aiVal}`;
    }

    const leftSwitch = isSolar
      ? `<div style="display:flex;gap:4px;align-items:center;">
          <button class="sw-pill ${mediaKind === "171" ? "active" : ""}" data-sun-m="171">${escapeHtml(tr(lang, "sunView171"))}</button>
          <button class="sw-pill ${mediaKind === "hmi" ? "active" : ""}" data-sun-m="hmi">${escapeHtml(tr(lang, "sunViewHmi"))}</button>
        </div>`
      : `<span class="sw-clean-meta">${escapeHtml(tr(lang, "mediaAuroraTitle"))}</span>`;

    return `
      <div class="sw-clean-view">
        <div class="sw-clean-canvas" data-open-hd="${mediaKind}" title="${escapeHtml(tr(lang, "openHd"))}">
          <div class="sw-img-spinner"></div>
          <img class="sw-clean-img" data-auth-img="${mediaKind}" data-hd="1" alt="${escapeHtml(metaText)}" />
        </div>
        <div class="sw-clean-bar">
          ${leftSwitch}
          <span class="sw-clean-meta">${escapeHtml(metaText)}</span>
          <div style="display:flex;gap:4px;align-items:center;margin-left:auto;">
            <button class="sw-pill" data-peek-exit="1">${escapeHtml(tr(lang, "peekMetrics"))}</button>
            <button class="sw-pill icon-only" data-open-hd="${mediaKind}" title="${escapeHtml(tr(lang, "openHd"))}">
              <ha-icon icon="mdi:arrow-expand-all"></ha-icon>
            </button>
          </div>
        </div>
      </div>
    `;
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
    if (this._cleanPreviewDomain === "solar") {
      return this._renderCleanFrame("solar", b, lang, 0);
    }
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
    const hdTarget = this._sunMediaMode === "hmi" ? "hmi" : "171";

    return `
      <div class="sw-hero" data-more="${escapeHtml(b.xrayClass?.entity_id || b.flareStatus?.entity_id || "")}">
        <div>
          <span class="sw-hero-big">${escapeHtml(xCls)}</span><span class="sw-hero-unit">${escapeHtml(tr(lang, "xrayClass"))}</span>
        </div>
        <div style="display:flex;gap:4px;align-items:center;flex-wrap:wrap;justify-content:flex-end;">
          <button class="sw-pill ${this._sunMediaMode === "anim" ? "active" : ""}" data-sun-m="anim">${escapeHtml(tr(lang, "sunViewAnim"))}</button>
          <button class="sw-pill ${this._sunMediaMode === "171" ? "active" : ""}" data-sun-m="171">${escapeHtml(tr(lang, "sunView171"))}</button>
          <button class="sw-pill ${this._sunMediaMode === "hmi" ? "active" : ""}" data-sun-m="hmi">${escapeHtml(tr(lang, "sunViewHmi"))}</button>
          <button class="sw-pill icon-only" data-peek-domain="solar" title="${escapeHtml(tr(lang, "peekClean"))}"><ha-icon icon="mdi:eye-outline"></ha-icon></button>
          <button class="sw-pill icon-only" data-open-hd="${hdTarget}" title="${escapeHtml(tr(lang, "openHd"))}"><ha-icon icon="mdi:arrow-expand-all"></ha-icon></button>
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
    if (this._cleanPreviewDomain === "aurora") {
      return this._renderCleanFrame("aurora", b, lang, effAuroraPct);
    }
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

    const barsInner = hist.length
      ? `<div class="sw-bars">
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
      <div class="sw-chart-box">
        <div class="sw-chart-head" style="${hist.length ? "" : "margin-bottom:0;"}">
          <span>${escapeHtml(tr(lang, "auroraIndex"))}</span>
          <div style="display:flex;gap:4px;align-items:center;">
            <button class="sw-pill ${this._auroraMediaMode === "anim" ? "active" : ""}" data-aur-m="anim" style="height:21px;font-size:10px;">${escapeHtml(tr(lang, "auroraViewAnim"))}</button>
            <button class="sw-pill ${this._auroraMediaMode === "map" ? "active" : ""}" data-aur-m="map" style="height:21px;font-size:10px;">${escapeHtml(tr(lang, "auroraViewMap"))}</button>
            <button class="sw-pill icon-only" data-peek-domain="aurora" title="${escapeHtml(tr(lang, "peekClean"))}" style="width:21px;height:21px;"><ha-icon icon="mdi:eye-outline"></ha-icon></button>
            <button class="sw-pill icon-only" data-open-hd="aurora" title="${escapeHtml(tr(lang, "openHd"))}" style="width:21px;height:21px;"><ha-icon icon="mdi:arrow-expand-all"></ha-icon></button>
          </div>
        </div>
        ${barsInner}
      </div>
    `;
  }

  async _handleRefresh() {
    if (!this._hass || this._spinning) return;
    this._spinning = true;
    this.shadowRoot?.querySelector("[data-refresh]")?.classList.add("spinning");
    const b = resolveXrasBundle(this._hass, this._config);
    try {
      await this._hass.callService("xras_space_weather", "refresh", b.entryId ? { entry_id: b.entryId } : {});
    } catch (_e) {
      // ignore
    } finally {
      if (this._spinTimer) clearTimeout(this._spinTimer);
      this._spinTimer = setTimeout(() => {
        this._spinTimer = null;
        this._spinning = false;
        this.shadowRoot?.querySelector("[data-refresh]")?.classList.remove("spinning");
      }, 480);
    }
  }

  _hydrateAuthImages(bundle) {
    if (!this._hass || !this.shadowRoot) return;
    this.shadowRoot.querySelectorAll("img[data-auth-img]").forEach((imgEl) => {
      const kind = imgEl.getAttribute("data-auth-img");
      const wantHd = imgEl.getAttribute("data-hd") === "1";
      const path = buildMediaProxyUrl(bundle, kind, wantHd);
      if (imgEl.dataset.loadedPath === path && imgEl.getAttribute("src")) return;
      imgEl.dataset.loadedPath = path;
      fetchAuthBlobUrl(this._hass, path).then((blobUrl) => {
        if (!blobUrl || !imgEl.isConnected || imgEl.dataset.loadedPath !== path) return;
        const spin = imgEl.parentElement?.querySelector(".sw-img-spinner");
        imgEl.onload = () => {
          imgEl.classList.add("is-loaded");
          if (spin) spin.classList.add("is-hidden");
        };
        imgEl.src = blobUrl;
      });
    });
  }

  _apply27dBarPreview(box, idx) {
    if (!box) return;
    const readout = box.querySelector(".sw-hz-readout");
    const barsWrap = box.querySelector(".sw-bars.is-27d");
    if (!readout || !barsWrap) return;
    const dotEl = readout.querySelector(".sw-dot");
    const txtEl = readout.querySelector(".sw-hz-text");
    let activeCol = null;
    barsWrap.querySelectorAll(".sw-bar-col[data-bar-idx]").forEach((c) => {
      const match = idx != null && Number(c.dataset.barIdx) === idx;
      c.classList.toggle("is-sel", match);
      if (match) activeCol = c;
    });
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
  }

  _ensureShell() {
    if (this._shellBuilt || !this.shadowRoot) return;
    this._shellBuilt = true;
    adoptStyles(this.shadowRoot, SUITE_SHEET, SUITE_STYLES);
    const card = document.createElement("ha-card");
    card.className = "sw-card surface-frosted";
    card.innerHTML = `<div class="sw-stage"></div>
      <div class="sw-head">
        <div class="sw-icon-orb" data-fold="1"><ha-icon icon="mdi:earth"></ha-icon></div>
        <div class="sw-titles" data-fold="1">
          <div class="sw-title"></div>
          <div class="sw-sub"><span class="sw-dot"></span><span class="sw-sub-txt"></span></div>
        </div>
        <div class="sw-controls">
          <button class="sw-pill icon-only" data-refresh="1"><ha-icon icon="mdi:refresh"></ha-icon></button>
          <button class="sw-pill icon-only" data-fold="1" data-fold-chev="1"><ha-icon icon="mdi:chevron-up"></ha-icon></button>
        </div>
      </div>
      <div class="sw-fold"><div class="sw-fold-inner"></div></div>`;
    this.shadowRoot.appendChild(card);

    this.shadowRoot.addEventListener("click", (e) => {
      const hdBtn = e.target.closest("[data-open-hd]");
      if (hdBtn) {
        e.stopPropagation();
        openMediaLightbox(this._hass, resolveXrasBundle(this._hass, this._config), hdBtn.getAttribute("data-open-hd"), this.lang);
        return;
      }
      const peekBtn = e.target.closest("[data-peek-domain]");
      if (peekBtn) {
        e.stopPropagation();
        const dom = peekBtn.getAttribute("data-peek-domain");
        if (dom === "solar" && this._sunMediaMode === "anim") this._sunMediaMode = "171";
        if (dom === "aurora" && this._auroraMediaMode === "anim") this._auroraMediaMode = "map";
        this._cleanPreviewDomain = this._cleanPreviewDomain === dom ? null : dom;
        this._render();
        return;
      }
      if (e.target.closest("[data-peek-exit]")) { e.stopPropagation(); this._cleanPreviewDomain = null; this._render(); return; }
      if (e.target.closest("[data-refresh]")) { e.stopPropagation(); this._handleRefresh(); return; }
      if (e.target.closest("[data-fold]")) {
        e.stopPropagation();
        if (this.cardDomain === "all" && this._config.layout === "compact") return;
        this._folded = !this._folded;
        this._syncFoldState();
        return;
      }
      const tabBtn = e.target.closest("[data-tab]");
      if (tabBtn) { e.stopPropagation(); this._activeTab = tabBtn.getAttribute("data-tab"); this._cleanPreviewDomain = null; this._render(); return; }
      const hzBtn = e.target.closest("[data-hz]");
      if (hzBtn) {
        e.stopPropagation();
        const nextHz = hzBtn.getAttribute("data-hz");
        if (this._forecastHorizon !== nextHz) { this._forecastHorizon = nextHz; this._selected27Idx = null; this._render(); }
        return;
      }
      const barCol = e.target.closest(".sw-bars.is-27d .sw-bar-col[data-bar-idx]");
      if (barCol) {
        e.stopPropagation();
        const idx = Number(barCol.dataset.barIdx);
        this._selected27Idx = this._selected27Idx === idx ? null : idx;
        this._apply27dBarPreview(barCol.closest(".sw-chart-box"), this._selected27Idx);
        return;
      }
      const sunBtn = e.target.closest("[data-sun-m]");
      if (sunBtn) {
        e.stopPropagation();
        this._sunMediaMode = sunBtn.getAttribute("data-sun-m");
        if (this._sunMediaMode === "anim" && this._cleanPreviewDomain === "solar") this._cleanPreviewDomain = null;
        this._render();
        return;
      }
      const aurBtn = e.target.closest("[data-aur-m]");
      if (aurBtn) {
        e.stopPropagation();
        this._auroraMediaMode = aurBtn.getAttribute("data-aur-m");
        if (this._auroraMediaMode === "anim" && this._cleanPreviewDomain === "aurora") this._cleanPreviewDomain = null;
        this._render();
        return;
      }
      const moreEl = e.target.closest("[data-more]");
      if (moreEl && !e.target.closest("button")) {
        const eid = moreEl.getAttribute("data-more");
        if (eid) openMoreInfo(this, eid);
      }
    });

    this.shadowRoot.addEventListener("pointerover", (e) => {
      if (e.pointerType !== "mouse") return;
      const barCol = e.target.closest(".sw-bars.is-27d .sw-bar-col[data-bar-idx]");
      if (barCol) this._apply27dBarPreview(barCol.closest(".sw-chart-box"), Number(barCol.dataset.barIdx));
    });
    this.shadowRoot.addEventListener("pointerout", (e) => {
      if (e.pointerType !== "mouse") return;
      const barsWrap = e.target.closest(".sw-bars.is-27d");
      if (barsWrap && !barsWrap.contains(e.relatedTarget)) this._apply27dBarPreview(barsWrap.closest(".sw-chart-box"), this._selected27Idx);
    });
  }

  _syncFoldState() {
    const card = this.shadowRoot?.querySelector("ha-card.sw-card");
    if (!card) return;
    const isCompactStrip = (this.cardDomain || "all") === "all" && this._config.layout === "compact";
    const folded = this._folded || isCompactStrip;
    card.classList.toggle("is-folded", folded);
    card.querySelector(".sw-fold")?.classList.toggle("folded", folded);
    const chevBtn = card.querySelector("[data-fold-chev]");
    if (chevBtn) {
      chevBtn.style.display = isCompactStrip ? "none" : "";
      chevBtn.querySelector("ha-icon")?.setAttribute("icon", folded ? "mdi:chevron-down" : "mdi:chevron-up");
    }
  }

  _render() {
    if (!this.shadowRoot) return;
    this._ensureShell();
    const card = this.shadowRoot.querySelector("ha-card.sw-card");
    if (!card) return;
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
    const surf = rawSurf === "acrylic" ? "tinted" : ["frosted", "tinted", "theme"].includes(rawSurf) ? rawSurf : "frosted";

    this.style.setProperty("--sw-accent", accent);
    card.classList.remove("surface-frosted", "surface-tinted", "surface-theme");
    card.classList.add(`surface-${surf}`);

    const suppressBgImg = this._cleanPreviewDomain === activeStage && !(kind === "all" && this._config.layout === "showcase");
    const stageSpec = this._buildStageInner(activeStage, b, effAuroraPct, suppressBgImg);
    const stageEl = card.querySelector(".sw-stage");
    if (stageEl) {
      stageEl.setAttribute("style", `${stageSpec.key === "off" ? "display:none;" : ""}${stageSpec.style}`);
      if (this._lastStageKey !== stageSpec.key) {
        this._lastStageKey = stageSpec.key;
        stageEl.innerHTML = stageSpec.html;
      }
    }

    card.querySelector(".sw-icon-orb ha-icon")?.setAttribute("icon", headIcon);
    const titleEl = card.querySelector(".sw-title");
    if (titleEl) titleEl.textContent = title;
    const subDot = card.querySelector(".sw-sub .sw-dot");
    if (subDot) {
      subDot.style.color = accent;
      subDot.style.background = accent;
    }
    const subTxtEl = card.querySelector(".sw-sub-txt");
    if (subTxtEl) subTxtEl.textContent = subText;
    const refBtn = card.querySelector("[data-refresh]");
    if (refBtn) {
      refBtn.title = tr(lang, "refresh");
      refBtn.classList.toggle("spinning", this._spinning);
    }
    const foldBtn = card.querySelector("[data-fold-chev]");
    if (foldBtn) foldBtn.title = tr(lang, "fold");

    const foldInner = card.querySelector(".sw-fold-inner");
    if (foldInner) foldInner.innerHTML = bodyHtml;
    this._syncFoldState();
    this._hydrateAuthImages(b);
  }

  getCardSize() {
    if (this._folded || (this.cardDomain === "all" && this._config.layout === "compact")) return 1;
    if (this.cardDomain === "all" && this._config.layout === "showcase") return 7;
    if (this._cleanPreviewDomain) return 5;
    return 4;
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

const BADGE_STYLES = `
  :host { display: inline-block; }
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
  .sw-b ha-icon { --mdc-icon-size: 16px; }
`;
const BADGE_SHEET = createConstructableSheet(BADGE_STYLES);

class SpaceWeatherBadge extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._config = { badge_mode: "combo" };
    this._hass = null;
    this._lastStatesRef = null;
    this._lastSig = "";
    this._lastEvalTs = 0;
    this._throttleTimer = null;
  }

  disconnectedCallback() {
    if (this._throttleTimer) {
      clearTimeout(this._throttleTimer);
      this._throttleTimer = null;
    }
  }

  setConfig(config) {
    this._config = { badge_mode: "combo", language: "auto", ...config };
    this._lastSig = "";
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
    if (!hass?.states) return;
    if (hass.states === this._lastStatesRef) return;
    this._lastStatesRef = hass.states;

    const now = Date.now();
    const elapsed = now - this._lastEvalTs;
    if (elapsed >= BADGE_THROTTLE_MS) {
      if (this._throttleTimer) {
        clearTimeout(this._throttleTimer);
        this._throttleTimer = null;
      }
      this._evaluateAndRender();
    } else if (!this._throttleTimer) {
      this._throttleTimer = setTimeout(() => {
        this._throttleTimer = null;
        this._evaluateAndRender();
      }, BADGE_THROTTLE_MS - elapsed);
    }
  }

  _evaluateAndRender() {
    this._lastEvalTs = Date.now();
    if (!this._hass) return;
    const b = resolveXrasBundle(this._hass, this._config);
    const sig = [
      this._config.badge_mode || this._config.mode,
      b.kp?.state,
      b.xrayClass?.state,
      b.auroraProb?.state,
      this._hass?.language,
    ].join("|");
    if (sig !== this._lastSig) {
      this._lastSig = sig;
      this._render(b);
    }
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

  _render(preBundle = null) {
    if (!this.shadowRoot) return;
    adoptStyles(this.shadowRoot, BADGE_SHEET, BADGE_STYLES);
    let root = this.shadowRoot.querySelector(".sw-b");
    if (!root) {
      root = document.createElement("div");
      root.className = "sw-b";
      root.innerHTML = `<ha-icon icon="mdi:earth"></ha-icon><span class="sw-b-txt"></span>`;
      root.addEventListener("click", () => {
        const bCur = resolveXrasBundle(this._hass, this._config);
        const curMode = this._config.badge_mode || this._config.mode || "combo";
        const target =
          curMode === "aurora"
            ? bCur.auroraProb?.entity_id
            : curMode === "solar"
              ? bCur.xrayClass?.entity_id
              : bCur.kp?.entity_id;
        if (target) openMoreInfo(this, target);
      });
      this.shadowRoot.appendChild(root);
    }
    const b = preBundle || resolveXrasBundle(this._hass, this._config);
    const kp = b.kp?.state && b.kp.state !== "unavailable" ? Number(b.kp.state).toFixed(1) : "—";
    const aur = b.auroraProb?.state && b.auroraProb.state !== "unavailable" ? Math.round(Number(b.auroraProb.state)) : 0;
    const xr = b.xrayClass?.state && b.xrayClass.state !== "unavailable" ? b.xrayClass.state : "—";
    const col = kpColor(b.kp?.state);
    const mode = this._config.badge_mode || this._config.mode || "combo";

    let text = `Kp ${kp} · ☀️ ${xr} · 🌌 ${aur}%`;
    let icon = "mdi:earth";
    if (mode === "kp") { text = `Kp ${kp}`; icon = "mdi:magnet-on"; }
    else if (mode === "aurora") { text = `${aur}%`; icon = "mdi:aurora"; }
    else if (mode === "solar") { text = `${xr}`; icon = "mdi:white-balance-sunny"; }

    const icEl = root.querySelector("ha-icon");
    const txtEl = root.querySelector(".sw-b-txt");
    if (icEl) {
      icEl.setAttribute("icon", icon);
      icEl.style.color = col;
    }
    if (txtEl) txtEl.textContent = text;
  }
}

if (!customElements.get("dialog-space-weather-media")) {
  customElements.define("dialog-space-weather-media", SpaceWeatherMediaDialog);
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



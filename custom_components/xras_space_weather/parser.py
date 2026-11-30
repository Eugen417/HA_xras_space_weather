"""Pure parsing, aurora interpolation, solar math, and briefing builders.

Uses strictly Python standard library (zero external pip dependencies).
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from html import unescape
from html.parser import HTMLParser
import math
import re
from typing import Any

from .const import CITIES, URL_XRAS_HOST, XRAS_REFERENCE_NODES

_CYRILLIC_TRANSLIT: dict[str, str] = {
    "а": "a", "б": "b", "в": "v", "г": "g", "д": "d", "е": "e", "ё": "yo",
    "ж": "zh", "з": "z", "и": "i", "й": "y", "к": "k", "л": "l", "м": "m",
    "н": "n", "о": "o", "п": "p", "р": "r", "с": "s", "т": "t", "у": "u",
    "ф": "f", "х": "kh", "ц": "ts", "ч": "ch", "ш": "sh", "щ": "shch",
    "ъ": "", "ы": "y", "ь": "", "э": "e", "ю": "yu", "я": "ya",
}

_FLARE_RANK: dict[str, int] = {"A": 1, "B": 2, "C": 3, "M": 4, "X": 5}
_HOUR_KEY_RE = re.compile(r"^h(\d{2})$")


def slugify_location(name: str) -> str:
    """Convert any Russian or Latin settlement name into a clean canonical entity slug."""
    raw = (name or "").strip().lower()
    if raw in CITIES:
        return raw
    for alias, info in CITIES.items():
        if info["name"].lower() == raw:
            return alias
    buf: list[str] = []
    for ch in raw:
        if ch in _CYRILLIC_TRANSLIT:
            buf.append(_CYRILLIC_TRANSLIT[ch])
        elif ch.isascii() and ch.isalnum():
            buf.append(ch)
        else:
            buf.append("_")
    slug = re.sub(r"_+", "_", "".join(buf)).strip("_")
    return slug or "home"


def format_kp_notation(kp_val: Any) -> str:
    """Format numeric Kp into traditional Bartels/IKI RAN notation ('0', '2+', '3-')."""
    num = is_valid_number(kp_val, allow_negative=False)
    if num is None:
        return "—"
    if num == 0.0:
        return "0"
    base = round(num)
    diff = num - base
    if abs(diff) < 0.2:
        return str(int(base))
    return f"{int(base)}+" if diff > 0 else f"{int(base)}-"


def format_solar_wind_temp(temp_val: Any) -> str:
    """Format plasma temperature into compact '166k K' notation."""
    num = is_valid_number(temp_val, allow_negative=False)
    if num is None or num <= 0:
        return "—"
    if num >= 1000:
        return f"{int(round(num / 1000.0))}k K"
    return f"{int(round(num))} K"


def english_city_title(alias: str, custom_name: str = "") -> str:
    """Build a human-friendly English settlement label."""
    if custom_name:
        if any("а" <= ch.lower() <= "я" or ch.lower() == "ё" for ch in custom_name):
            return slugify_location(custom_name).replace("_", " ").title()
        return custom_name.strip()
    return alias.replace("_", " ").replace("-", " ").title()


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Great-circle distance in kilometers between two coordinates."""
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1.0 - a)))


def resolve_nearest_xras_node(
    lat: float,
    lon: float,
    tz_offset_hours: float | None = None,
) -> str:
    """Pick the best XRAS reference city node by timezone alignment and distance."""
    best_alias = "moscow"
    best_score = float("inf")
    for alias, (n_lat, n_lon, n_tz) in XRAS_REFERENCE_NODES.items():
        if alias not in CITIES:
            continue
        dist = haversine_km(lat, lon, n_lat, n_lon)
        tz_penalty = abs(tz_offset_hours - n_tz) * 450.0 if tz_offset_hours is not None else 0.0
        score = dist + tz_penalty
        if score < best_score:
            best_score = score
            best_alias = alias
    return best_alias


def build_ovation_grid(raw_ovation: Any) -> dict[tuple[int, int], float]:
    """Build a fast (lon_0_359, lat_-90_90) -> aurora% lookup map from NOAA OVATION JSON."""
    grid: dict[tuple[int, int], float] = {}
    if not isinstance(raw_ovation, dict):
        return grid
    coords = raw_ovation.get("coordinates")
    if not isinstance(coords, list):
        return grid
    for row in coords:
        if isinstance(row, list) and len(row) >= 3:
            try:
                lon_i = int(round(float(row[0]))) % 360
                lat_i = max(-90, min(90, int(round(float(row[1])))))
                val = max(0.0, min(100.0, float(row[2])))
                grid[(lon_i, lat_i)] = val
            except (TypeError, ValueError):
                continue
    return grid


def interpolate_ovation_aurora(
    grid: dict[tuple[int, int], float],
    lat: float,
    lon: float,
) -> float:
    """Bilinearly interpolate zenith aurora probability (%) for any Earth coordinate."""
    if not grid:
        return 0.0
    clamped_lat = max(-90.0, min(90.0, float(lat)))
    norm_lon = float(lon) % 360.0

    lon0 = int(math.floor(norm_lon)) % 360
    lon1 = (lon0 + 1) % 360
    lat0 = max(-90, min(90, int(math.floor(clamped_lat))))
    lat1 = max(-90, min(90, int(math.ceil(clamped_lat))))

    dx = norm_lon - math.floor(norm_lon)
    dy = 0.0 if lat0 == lat1 else (clamped_lat - lat0) / (lat1 - lat0)

    q00 = grid.get((lon0, lat0), 0.0)
    q10 = grid.get((lon1, lat0), q00)
    q01 = grid.get((lon0, lat1), q00)
    q11 = grid.get((lon1, lat1), q10)

    top = q00 * (1.0 - dx) + q10 * dx
    bot = q01 * (1.0 - dx) + q11 * dx
    val = top * (1.0 - dy) + bot * dy
    return round(max(0.0, min(100.0, val)), 1)


def compute_solar_elevation(
    lat: float,
    lon: float,
    when_utc: datetime | None = None,
) -> tuple[float, bool]:
    """Return (solar_elevation_deg, is_dark_sky) for aurora naked-eye visibility."""
    dt = (when_utc or datetime.now(timezone.utc)).astimezone(timezone.utc)
    day_of_year = dt.timetuple().tm_yday
    utc_hours = dt.hour + dt.minute / 60.0 + dt.second / 3600.0

    gamma = 2.0 * math.pi / 365.0 * (day_of_year - 1 + (utc_hours - 12.0) / 24.0)
    eqtime = 229.18 * (
        0.000075
        + 0.001868 * math.cos(gamma)
        - 0.032077 * math.sin(gamma)
        - 0.014615 * math.cos(2 * gamma)
        - 0.040849 * math.sin(2 * gamma)
    )
    decl = (
        0.006918
        - 0.399912 * math.cos(gamma)
        + 0.070257 * math.sin(gamma)
        - 0.006758 * math.cos(2 * gamma)
        + 0.000907 * math.sin(2 * gamma)
        - 0.002697 * math.cos(3 * gamma)
        + 0.00148 * math.sin(3 * gamma)
    )
    time_offset = eqtime + 4.0 * float(lon)
    tst = (utc_hours * 60.0 + time_offset) % 1440.0
    ha_rad = math.radians(tst / 4.0 - 180.0)
    lat_rad = math.radians(float(lat))

    sin_el = (
        math.sin(lat_rad) * math.sin(decl)
        + math.cos(lat_rad) * math.cos(decl) * math.cos(ha_rad)
    )
    elev = round(math.degrees(math.asin(max(-1.0, min(1.0, sin_el)))), 1)
    return elev, elev <= -6.0


def is_valid_number(val: Any, allow_negative: bool = False) -> float | None:
    """Parse XRAS numeric strings safely, rejecting sentinel values like -9999 or null."""
    if val in (None, "null", "unknown", "", "—", "-"):
        return None
    if isinstance(val, str) and val.strip() in ("-1", "-2", "-9999", "-9999.00"):
        return None
    try:
        cleaned = str(val).strip().replace(",", ".")
        if cleaned.endswith("+"):
            num = float(cleaned[:-1]) + 0.33
        elif cleaned.endswith("-") and len(cleaned) > 1 and cleaned[0].isdigit():
            num = float(cleaned[:-1]) - 0.33
        else:
            num = float(cleaned)
        if num <= -100.0:
            return None
        if not allow_negative and num < 0.0:
            return None
        return num
    except (TypeError, ValueError):
        return None


def classify_xray_flux(flux: Any) -> tuple[str, str, float | None]:
    """Convert GOES/XRAS X-Ray W/m^2 flux into (flare_class_label, level_slug, float_val)."""
    val = is_valid_number(flux, allow_negative=False)
    if val is None or val <= 0.0:
        return "—", "unknown", None
    thresholds = [
        ("X", 1e-4, "extreme"),
        ("M", 1e-5, "high"),
        ("C", 1e-6, "moderate"),
        ("B", 1e-7, "normal"),
        ("A", 1e-8, "quiet"),
    ]
    for letter, base, level in thresholds:
        if val >= base:
            mult = min(99.9, val / base)
            return f"{letter}{mult:.1f}", level, val
    mult_a = max(0.1, val / 1e-8)
    return f"A{mult_a:.1f}", "quiet", val


def kp_to_storm_level(kp_val: Any) -> str:
    """Map numeric Kp index to canonical NOAA/IKI RAN storm scale slug."""
    num = is_valid_number(kp_val, allow_negative=False)
    if num is None or num < 4.0:
        return "calm"
    if num < 5.0:
        return "unsettled"
    if num < 6.0:
        return "g1"
    if num < 7.0:
        return "g2"
    if num < 8.0:
        return "g3"
    if num < 9.0:
        return "g4"
    return "g5"


def get_kp_status_text(kp_val: Any, is_ru: bool) -> str:
    """Human-readable geomagnetic status string."""
    num = is_valid_number(kp_val, allow_negative=False)
    if num is None:
        return "Нет данных" if is_ru else "Unknown"
    level = kp_to_storm_level(num)
    ru_map = {
        "calm": "Магнитосфера спокойная",
        "unsettled": "Магнитосфера возмущённая (Kp 4)",
        "g1": "Слабая магнитная буря (G1)",
        "g2": "Умеренная магнитная буря (G2)",
        "g3": "Сильная магнитная буря (G3)",
        "g4": "Очень сильная магнитная буря (G4)",
        "g5": "Экстремальная магнитная буря (G5)",
    }
    en_map = {
        "calm": "Quiet magnetosphere",
        "unsettled": "Unsettled magnetosphere (Kp 4)",
        "g1": "Minor geomagnetic storm (G1)",
        "g2": "Moderate geomagnetic storm (G2)",
        "g3": "Strong geomagnetic storm (G3)",
        "g4": "Severe geomagnetic storm (G4)",
        "g5": "Extreme geomagnetic storm (G5)",
    }
    return ru_map[level] if is_ru else en_map[level]


def extract_day_hourly_slots(day_obj: dict[str, Any]) -> list[tuple[int, float]]:
    """Extract sorted (hour_int, kp_float) pairs for any timezone (h00..h23, including h02/h05)."""
    slots: list[tuple[int, float]] = []
    if not isinstance(day_obj, dict):
        return slots
    for key, raw_val in day_obj.items():
        m = _HOUR_KEY_RE.match(str(key))
        if not m:
            continue
        num = is_valid_number(raw_val, allow_negative=False)
        if num is not None:
            slots.append((int(m.group(1)), round(num, 2)))
    slots.sort(key=lambda item: item[0])
    return slots


def _select_27d_window(
    fl_days: list[Any],
    ref_date_str: str = "",
) -> list[dict[str, Any]]:
    """Return up to 27 chronological forecast days starting from ref_date_str."""
    valid_days = [
        d for d in (fl_days or [])
        if isinstance(d, dict) and d.get("time")
    ]
    valid_days.sort(key=lambda d: str(d.get("time") or ""))
    if len(ref_date_str) == 10:
        from_today = [
            d for d in valid_days
            if str(d.get("time") or "")[:10] >= ref_date_str
        ]
        if len(from_today) >= 20:
            valid_days = from_today
    return valid_days[:27]


def parse_kp_and_forecasts(
    kp_3d_data: Any,
    kpf_3d_data: Any,
    kpfl_data: Any,
    kp_month_data: Any,
    local_now: datetime,
    is_ru: bool,
    live_main_kp: float | None = None,
    main_probs: list[list[int]] | None = None,
) -> dict[str, Any]:
    """Parse observed Kp, 24h max, 3-day & 27-day forecasts without midnight nulls."""
    out: dict[str, Any] = {}
    today_str = local_now.strftime("%Y-%m-%d")
    yest_str = (local_now - timedelta(days=1)).strftime("%Y-%m-%d")
    tmrw_str = (local_now + timedelta(days=1)).strftime("%Y-%m-%d")

    obs_kp: float | None = None
    obs_today_max: float | None = None
    f10_today: float | None = None

    if isinstance(kp_3d_data, dict) and not kp_3d_data.get("error"):
        days = kp_3d_data.get("data")
        if isinstance(days, list):
            out["kp_3d_array"] = days
            by_date = {d.get("time"): d for d in days if isinstance(d, dict)}
            t_obj = by_date.get(today_str)
            if t_obj:
                obs_today_max = is_valid_number(t_obj.get("max_kp"))
                f10_today = is_valid_number(t_obj.get("f10"))
                t_slots = extract_day_hourly_slots(t_obj)
                if t_slots:
                    obs_kp = t_slots[-1][1]
            if obs_kp is None:
                y_obj = by_date.get(yest_str)
                if y_obj:
                    y_slots = extract_day_hourly_slots(y_obj)
                    if y_slots:
                        obs_kp = y_slots[-1][1]
                    if f10_today is None:
                        f10_today = is_valid_number(y_obj.get("f10"))

    if obs_kp is None and live_main_kp is not None:
        obs_kp = round(live_main_kp, 2)

    fc_today: float | None = None
    fc_tmrw: float | None = None
    kp_24h: float | None = None
    prob_today = [100, 0, 0]
    prob_tmrw = [100, 0, 0]
    has_kpf_probs = False

    if isinstance(kpf_3d_data, dict) and not kpf_3d_data.get("error"):
        f_days = kpf_3d_data.get("data")
        if isinstance(f_days, list):
            out["forecast_3d_array"] = f_days
            cur_h = local_now.hour
            win_24: list[float] = []
            for d_obj in f_days:
                if not isinstance(d_obj, dict):
                    continue
                dt_s = d_obj.get("time")
                d_max = is_valid_number(d_obj.get("max_kp"))
                slots = extract_day_hourly_slots(d_obj)
                if dt_s == today_str:
                    fc_today = d_max
                    if f10_today is None:
                        f10_today = is_valid_number(d_obj.get("f10"))
                    win_24.extend(v for hr, v in slots if hr >= max(0, cur_h - 2))
                elif dt_s == tmrw_str:
                    fc_tmrw = d_max
                    win_24.extend(v for hr, v in slots if hr < cur_h)

                p4 = is_valid_number(d_obj.get("p4"))
                p5 = is_valid_number(d_obj.get("p5"))
                p6 = is_valid_number(d_obj.get("p6"))
                p7 = is_valid_number(d_obj.get("p7"))
                if p4 is not None and p5 is not None:
                    uns = max(0, min(100, int(round(p4))))
                    stm = max(0, min(100, int(round(p5 + (p6 or 0.0) + (p7 or 0.0)))))
                    tri = [max(0, 100 - uns - stm), uns, stm]
                    if dt_s == today_str:
                        prob_today, has_kpf_probs = tri, True
                    elif dt_s == tmrw_str:
                        prob_tmrw = tri
            if win_24:
                kp_24h = round(max(win_24), 2)

    if not has_kpf_probs and main_probs:
        prob_today = main_probs[0]
        if len(main_probs) >= 2:
            prob_tmrw = main_probs[1]

    fc27_max: float | None = None
    if isinstance(kpfl_data, dict) and not kpfl_data.get("error"):
        fl_days = kpfl_data.get("data")
        if isinstance(fl_days, list):
            out["forecast27_array"] = fl_days
            win27 = _select_27d_window(fl_days, today_str)
            v27 = [
                m for d in win27
                if (m := is_valid_number(d.get("max_kp"))) is not None
            ]
            for d in fl_days:
                if not isinstance(d, dict):
                    continue
                if d.get("time") == today_str and fc_today is None:
                    fc_today = is_valid_number(d.get("max_kp"))
                elif d.get("time") == tmrw_str and fc_tmrw is None:
                    fc_tmrw = is_valid_number(d.get("max_kp"))
            if v27:
                fc27_max = round(max(v27), 2)

    if isinstance(kp_month_data, dict) and isinstance(kp_month_data.get("data"), list):
        out["kp_month_array"] = kp_month_data["data"]

    best_today = max([v for v in (obs_today_max, fc_today) if v is not None], default=None)
    if obs_kp is None:
        obs_kp = best_today
    out.update({
        "kp_current": obs_kp,
        "storm_level": kp_to_storm_level(obs_kp),
        "kp_status_text": get_kp_status_text(obs_kp, is_ru),
        "kp_forecast_today": best_today,
        "kp_forecast_tomorrow": fc_tmrw,
        "kp_max_24h": kp_24h if kp_24h is not None else best_today,
        "f10_forecast_today": f10_today,
        "forecast27_max_kp": fc27_max,
        "xras_storm_prob_today": prob_today,
        "xras_storm_prob_tomorrow": prob_tmrw,
        "storm_prob_today": prob_today,
        "storm_prob_tomorrow": prob_tmrw,
    })
    return out


def _strip_tags(fragment: str) -> str:
    """Remove HTML tags, decode HTML entities, and normalize whitespace."""
    no_tags = re.sub(r"<[^>]+>", " ", fragment)
    text = unescape(no_tags).replace("\xa0", " ")
    return re.sub(r"\s+", " ", text).strip()


_VOID_HTML_TAGS = frozenset(
    {
        "area", "base", "br", "col", "embed", "hr", "img",
        "input", "link", "meta", "param", "source", "track", "wbr",
    }
)
_CSS_KP_RE = re.compile(r"--kp\s*:\s*([0-9.]+)")
_CSS_PROB_RE = re.compile(r"--prob\s*:\s*(\d+)")
_MEDIA_REL_PATTERNS: dict[str, re.Pattern[str]] = {
    "sun_corona": re.compile(r"(/database/preview/sun_images/[^\"'\s)]+_aia171\.webp)"),
    "sun_hmi": re.compile(r"(/database/preview/sun_images/[^\"'\s)]+_hmiigr\.webp)"),
    "aurora_map": re.compile(r"(/database/preview/aurora/[^\"'\s)]+_aurora\.webp)"),
    "enlil": re.compile(r"(/preview/database/wsa_enlil/[^\"'\s)]+_enlil\.webp)"),
}


def _norm_ws(text: str) -> str:
    """Normalize HTML whitespace including NBSP."""
    return re.sub(r"\s+", " ", unescape(text).replace("\xa0", " ")).strip()


class _XrasMainPageParser(HTMLParser):
    """Resilient single-pass HTMLParser for the XRAS main page."""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self._stack: list[tuple[str, str, list[str] | None]] = []
        self.flare_index: str | None = None
        self.flare_title: str | None = None
        self.meta_lines: list[str] = []
        self.flares: list[dict[str, str]] = []
        self._cur_flare: dict[str, str] | None = None
        self.live_kp: float | None = None
        self.storm_probs: list[list[int]] = []
        self._cur_day_probs: dict[str, int] | None = None
        self.media_urls: dict[str, str] = {}

    def _in_role(self, role: str) -> bool:
        return any(r == role for _, r, _ in self._stack)

    def _scan_media_value(self, val: str) -> None:
        if not val or ".webp" not in val:
            return
        for m_key, pat in _MEDIA_REL_PATTERNS.items():
            if m_key not in self.media_urls:
                mm = pat.search(val)
                if mm:
                    self.media_urls[m_key] = f"{URL_XRAS_HOST}{mm.group(1)}"

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        tag_l = tag.lower()
        attr_map = {k.lower(): (v or "") for k, v in attrs}
        classes = set(attr_map.get("class", "").split())
        style = attr_map.get("style", "")

        for attr_key in ("src", "data-src", "srcset", "href", "style"):
            if attr_key in attr_map:
                self._scan_media_value(attr_map[attr_key])

        if "home-tile__status--kp" in classes and self.live_kp is None:
            kp_m = _CSS_KP_RE.search(style)
            if kp_m:
                self.live_kp = is_valid_number(kp_m.group(1))

        if self._cur_day_probs is not None and style:
            prob_m = _CSS_PROB_RE.search(style)
            if prob_m:
                pval = int(prob_m.group(1))
                if any(c.endswith("forecast-bar--calm") for c in classes):
                    self._cur_day_probs["calm"] = pval
                elif any(c.endswith("forecast-bar--disturb") for c in classes):
                    self._cur_day_probs["disturb"] = pval
                elif any(c.endswith("forecast-bar--storm") for c in classes):
                    self._cur_day_probs["storm"] = pval

        if tag_l in _VOID_HTML_TAGS:
            return

        role = ""
        buf: list[str] | None = None
        in_flare_tile = self._in_role("flare_tile")

        if "home-tile--flare" in classes:
            role = "flare_tile"
        elif "home-ticker__forecast-day" in classes:
            role = "forecast_day"
            self._cur_day_probs = {}
        elif in_flare_tile:
            if "home-tile__flare-row" in classes:
                role = "flare_row"
                self._cur_flare = {"cls": "", "time": "", "reg": ""}
            elif self._cur_flare is not None and "home-tile__flare-class" in classes:
                role, buf = "flare_cls", []
            elif self._cur_flare is not None and "home-tile__flare-time" in classes:
                role, buf = "flare_time", []
            elif self._cur_flare is not None and "home-tile__flare-area" in classes:
                role, buf = "flare_reg", []
            elif "home-tile__badge" in classes and self.flare_index is None:
                role, buf = "flare_badge", []
            elif "home-tile__title" in classes and self.flare_title is None:
                role, buf = "flare_title", []
            elif "home-tile__meta-line" in classes:
                role, buf = "flare_meta", []

        self._stack.append((tag_l, role, buf))

    def handle_data(self, data: str) -> None:
        if not data:
            return
        for _, _, buf in reversed(self._stack):
            if buf is not None:
                buf.append(data)
                break

    def _finalize_node(self, role: str, buf: list[str] | None) -> None:
        text = _norm_ws("".join(buf)) if buf is not None else ""
        if role == "flare_badge" and text:
            self.flare_index = text
        elif role == "flare_title" and text:
            self.flare_title = text
        elif role == "flare_meta" and text:
            self.meta_lines.append(text)
        elif role == "flare_cls" and self._cur_flare is not None:
            self._cur_flare["cls"] = text
        elif role == "flare_time" and self._cur_flare is not None:
            self._cur_flare["time"] = text
        elif role == "flare_reg" and self._cur_flare is not None:
            self._cur_flare["reg"] = text.replace("—", "-")
        elif role == "flare_row":
            if self._cur_flare and self._cur_flare.get("cls"):
                self.flares.append(self._cur_flare)
            self._cur_flare = None
        elif role == "forecast_day":
            if (
                self._cur_day_probs is not None
                and {"calm", "disturb", "storm"} <= self._cur_day_probs.keys()
            ):
                self.storm_probs.append(
                    [
                        self._cur_day_probs["calm"],
                        self._cur_day_probs["disturb"],
                        self._cur_day_probs["storm"],
                    ]
                )
            self._cur_day_probs = None

    def handle_endtag(self, tag: str) -> None:
        tag_l = tag.lower()
        if tag_l in _VOID_HTML_TAGS or not self._stack:
            return
        for idx in range(len(self._stack) - 1, -1, -1):
            if self._stack[idx][0] == tag_l:
                while len(self._stack) > idx:
                    _, role, buf = self._stack.pop()
                    if role:
                        self._finalize_node(role, buf)
                return


def parse_xras_main_html(html_text: str, is_ru: bool) -> dict[str, Any]:
    """Parse XRAS home page for flare status, recent flares, live Kp, probs, and imagery."""
    default_status = (
        "В настоящий момент не наблюдаются" if is_ru else "None currently observed"
    )
    default_last = (
        "Сильных вспышек за сутки не зарегистрировано"
        if is_ru
        else "No significant flares in the last 24h"
    )
    default_sum = (
        "0 вспышек за 24 часа | C — 0 | M — 0 | X — 0"
        if is_ru
        else "0 flares in 24 hours | C — 0 | M — 0 | X — 0"
    )
    result: dict[str, Any] = {
        "solar_flare_current_status": default_status,
        "solar_flare_last_info": default_last,
        "flare_summary": default_sum,
        "flare_index": "—",
        "flares_list": [],
        "live_main_kp": None,
        "main_storm_probs": [],
        "media_urls": {},
    }
    if not html_text:
        return result

    dom = _XrasMainPageParser()
    dom.feed(html_text)
    dom.close()
    while dom._stack:
        _, role, buf = dom._stack.pop()
        if role:
            dom._finalize_node(role, buf)

    if dom.flare_index:
        result["flare_index"] = dom.flare_index
    if dom.flare_title:
        result["solar_flare_current_status"] = dom.flare_title
    if dom.meta_lines:
        result["flare_summary"] = " ".join(dom.meta_lines)
    if dom.flares:
        result["flares_list"] = dom.flares
        lf = dom.flares[0]
        reg_part = (
            f", активная область {lf['reg']}"
            if (is_ru and lf["reg"] and lf["reg"] != "-")
            else (
                f", region {lf['reg']}"
                if (not is_ru and lf["reg"] and lf["reg"] != "-")
                else ""
            )
        )
        result["solar_flare_last_info"] = (
            f"Последняя вспышка класса {lf['cls']} ({lf['time']}{reg_part})"
            if is_ru
            else f"Last flare class {lf['cls']} ({lf['time']}{reg_part})"
        )

    if dom.live_kp is not None:
        result["live_main_kp"] = dom.live_kp
    if dom.storm_probs:
        result["main_storm_probs"] = dom.storm_probs

    media_urls = dict(dom.media_urls)
    for m_key, pat in _MEDIA_REL_PATTERNS.items():
        if m_key not in media_urls:
            mm = pat.search(html_text)
            if mm:
                media_urls[m_key] = f"{URL_XRAS_HOST}{mm.group(1)}"
    result["media_urls"] = media_urls
    return result


def parse_xras_aurora_html(
    html_text: str,
    city_name_ru: str,
    city_alias: str,
) -> float | None:
    """Extract local aurora probability (%) from XRAS city aurora page as fallback."""
    if not html_text:
        return None
    target_ru = (city_name_ru or "").strip().lower()
    target_en = city_alias.replace("_", " ").replace("-", " ").strip().lower()
    for block in re.findall(
        r'<div[^>]*class="[^"]*aurora_location[^"]*"[^>]*>(.*?)</div>',
        html_text,
        re.DOTALL,
    ):
        nm = re.search(r"aurora_location_name[^>]*>(.*?)</span>", block, re.DOTALL)
        vm = re.search(r"aurora_location_value[^>]*>(.*?)</span>", block, re.DOTALL)
        if not nm or not vm:
            continue
        loc_name = _strip_tags(nm.group(1)).lower()
        if (target_ru and target_ru in loc_name) or (target_en and target_en in loc_name):
            raw_val = _strip_tags(vm.group(1)).replace("%", "").strip()
            num = is_valid_number(raw_val, allow_negative=False)
            if num is not None:
                return round(num, 1)
    return None


class _ActiveAreasTableParser(HTMLParser):
    """Lightweight stdlib parser for `.table_1` tbody rows on active_areas.html."""

    def __init__(self) -> None:
        super().__init__()
        self._in_table = False
        self._in_tbody = False
        self._in_td = False
        self._cur_row: list[str] | None = None
        self._cur_cell: list[str] = []
        self.rows: list[list[str]] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        attr_map = dict(attrs)
        cls = attr_map.get("class") or ""
        if tag == "table" and "table_1" in cls.split():
            self._in_table = True
        elif self._in_table and tag == "tbody":
            self._in_tbody = True
        elif self._in_tbody and tag == "tr":
            self._cur_row = []
        elif self._in_tbody and self._cur_row is not None and tag == "td":
            self._in_td = True
            self._cur_cell = []

    def handle_endtag(self, tag: str) -> None:
        if tag == "td" and self._in_td and self._cur_row is not None:
            self._in_td = False
            txt = re.sub(r"\s+", " ", "".join(self._cur_cell).replace("\xa0", " ")).strip()
            self._cur_row.append(txt)
        elif tag == "tr" and self._cur_row is not None:
            if self._cur_row:
                self.rows.append(self._cur_row)
            self._cur_row = None
        elif tag == "tbody" and self._in_tbody:
            self._in_tbody = False
        elif tag == "table" and self._in_table:
            self._in_table = False

    def handle_data(self, data: str) -> None:
        if self._in_td:
            self._cur_cell.append(data)


def parse_xras_active_areas_html(html_text: str) -> dict[str, Any]:
    """Parse sunspot active regions without external HTML libraries."""
    out: dict[str, Any] = {
        "sunspots_total_groups": 0,
        "sunspots_total_area": 0,
        "sunspots_list": [],
    }
    if not html_text:
        return out
    parser = _ActiveAreasTableParser()
    parser.feed(html_text)

    spots: list[dict[str, Any]] = []
    total_area = 0
    for tds in parser.rows:
        if len(tds) < 6:
            continue
        reg = tds[0].replace("№", "").strip()
        coords = f"{tds[1]} {tds[2]}".strip()
        try:
            count = int(tds[3])
        except ValueError:
            count = 0
        try:
            area = int(tds[4])
        except ValueError:
            area = 0
        m_type = tds[5].strip()
        total_area += area
        spots.append(
            {"reg": reg, "coords": coords, "spots": count, "area": area, "type": m_type}
        )

    spots.sort(key=lambda x: x["area"], reverse=True)
    out["sunspots_total_groups"] = len(spots)
    out["sunspots_total_area"] = total_area
    out["sunspots_list"] = spots[:5]
    return out


def has_strong_flare(
    flares_list: list[dict[str, str]],
    min_class: str = "M",
) -> tuple[bool, dict[str, str] | None]:
    """Check whether any recent flare meets or exceeds min_class ('C', 'M', or 'X')."""
    min_rank = _FLARE_RANK.get((min_class or "M").strip().upper()[:1], 4)
    for item in flares_list or []:
        cls_str = str(item.get("cls", "")).strip().upper()
        if not cls_str:
            continue
        rank = _FLARE_RANK.get(cls_str[0], 0)
        if rank >= min_rank:
            return True, item
    return False, None


def build_space_weather_briefing(
    data: dict[str, Any],
    location_name: str,
    *,
    is_ru: bool,
    local_now: datetime,
    include_wind: bool = True,
) -> dict[str, Any]:
    """Build natural TTS voice script & formatted text summary (RU/EN)."""
    hour = local_now.hour
    kp_now = is_valid_number(data.get("kp_current")) or 0.0
    kp_today = is_valid_number(data.get("kp_forecast_today")) or kp_now
    kp_tmrw = is_valid_number(data.get("kp_forecast_tomorrow"))
    aurora_prob = int(round(is_valid_number(data.get("aurora_probability_local")) or 0.0))
    xray_cls = str(data.get("solar_xray_class") or "—")
    flare_status = str(data.get("solar_flare_current_status") or "")
    flare_last = str(data.get("solar_flare_last_info") or "")
    swv = is_valid_number(data.get("swv_current"))
    bz = is_valid_number(data.get("sw_bz"), allow_negative=True)
    probs = data.get("xras_storm_prob_today") or [100, 0, 0]
    storm_prob_pct = int(probs[1]) + int(probs[2]) if len(probs) >= 3 else 0

    if is_ru:
        if 5 <= hour < 12:
            greeting, period, farewell = (
                "Доброе утро!", "предстоящий день пройдёт", "Отличного вам дня!"
            )
        elif 12 <= hour < 18:
            greeting, period, farewell = (
                "Добрый день!", "остаток дня пройдёт", "Хорошего продолжения дня!"
            )
        elif 18 <= hour < 23:
            greeting, period, farewell = (
                "Добрый вечер!", "вечер пройдёт", "Приятного вам вечера!"
            )
        else:
            greeting, period, farewell = (
                "Доброй ночи!", "эта ночь пройдёт", "Спокойной ночи!"
            )

        g_now = (
            "экстремальная буря" if kp_now >= 9 else
            "очень сильная буря" if kp_now >= 8 else
            "сильная буря" if kp_now >= 7 else
            "умеренная буря" if kp_now >= 6 else
            "слабая буря" if kp_now >= 5 else
            "магнитосфера возмущена" if kp_now >= 4 else
            "магнитосфера спокойна"
        )
        g_today = (
            "с экстремальными бурями" if kp_today >= 9 else
            "с очень сильными бурями" if kp_today >= 8 else
            "с сильными бурями" if kp_today >= 7 else
            "с умеренными бурями" if kp_today >= 6 else
            "со слабыми бурями" if kp_today >= 5 else
            "с небольшими возмущениями" if kp_today >= 4 else
            "без магнитных бурь"
        )

        clean_status = (
            flare_status.lower()
            .replace("в настоящий момент не наблюдаются", "в пределах нормы")
            .strip()
            or "в пределах нормы"
        )
        clean_last = flare_last.replace("(обычная)", "в пределах нормы").strip()
        wind_tts = (
            f" Скорость солнечного ветра {int(round(swv))} километров в секунду."
            if (include_wind and swv is not None)
            else ""
        )
        tts_text = (
            f"{greeting} Краткая сводка космической погоды для локации {location_name}. "
            f"Прямо сейчас {g_now}, текущий индекс {kp_now:.1f}. "
            f"Максимальный ожидаемый уровень на сегодня — {kp_today:.1f}, {period} {g_today}. "
            f"Солнечная активность: {clean_status}. {clean_last}.{wind_tts} "
            f"Вероятность полярного сияния сейчас составляет {aurora_prob} процентов. {farewell}"
        )
        tmrw_line = f"\n• Завтра до Kp {kp_tmrw:.1f}" if kp_tmrw is not None else ""
        wind_line = (
            f"\n💨 Солнечный ветер: {int(round(swv))} км/с"
            + (f", Bz {bz:+.1f} нТл" if bz is not None else "")
            if swv is not None
            else ""
        )
        title = f"🌌 Космическая погода — {location_name}"
        summary_text = (
            f"{title}\n\n"
            f"🧲 Геомагнитный фон: {get_kp_status_text(kp_now, True)}\n"
            f"• Сейчас: Kp {kp_now:.2f} | Макс. сегодня: Kp {kp_today:.2f}{tmrw_line}\n"
            f"• Вероятность возмущений/бури: {storm_prob_pct}%\n\n"
            f"☀️ Солнце: {flare_status or 'Норма'} (рентген {xray_cls})\n"
            f"• {clean_last}{wind_line}\n\n"
            f"🌌 Полярное сияние в локации: {aurora_prob}%"
        )
    else:
        greeting = (
            "Good morning!" if 5 <= hour < 12 else
            "Good afternoon!" if 12 <= hour < 18 else
            "Good evening!" if 18 <= hour < 23 else
            "Good night!"
        )
        status_en = get_kp_status_text(kp_now, False)
        wind_tts = (
            f" Solar wind speed is {int(round(swv))} kilometers per second."
            if (include_wind and swv is not None)
            else ""
        )
        tts_text = (
            f"{greeting} Space weather briefing for {location_name}. "
            f"Current status: {status_en}, Kp index {kp_now:.1f}, expected max today {kp_today:.1f}. "
            f"Solar activity: {flare_status or 'Normal'}. {flare_last}.{wind_tts} "
            f"Local aurora probability is {aurora_prob} percent."
        )
        title = f"🌌 Space Weather — {location_name}"
        summary_text = (
            f"{title}\n\n"
            f"🧲 Magnetosphere: {status_en}\n"
            f"• Current Kp: {kp_now:.2f} | Max today: {kp_today:.2f}\n"
            f"• Storm/unsettled probability: {storm_prob_pct}%\n\n"
            f"☀️ Solar activity: {flare_status or 'Normal'} (X-Ray {xray_cls})\n"
            f"• {flare_last}\n\n"
            f"🌌 Local aurora probability: {aurora_prob}%"
        )

    return {
        "title": title,
        "tts_text": re.sub(r"\s+", " ", tts_text).strip(),
        "message": summary_text,
        "location": location_name,
        "kp_current": round(kp_now, 2),
        "kp_forecast_today": round(kp_today, 2),
        "storm_level": kp_to_storm_level(kp_now),
        "aurora_probability": aurora_prob,
        "solar_xray_class": xray_cls,
    }


def build_display_telemetry_payload(
    data: dict[str, Any],
    location_name: str,
) -> dict[str, Any]:
    """Build a compact (<12 KB) unified JSON-ready attribute bundle for E-Ink / ESPHome."""
    kp_now = data.get("kp_current")
    p_today = data.get("xras_storm_prob_today", [100, 0, 0])
    p_tmrw = data.get("xras_storm_prob_tomorrow", [100, 0, 0])
    aur_hist = (data.get("aurora_history") or [])[::2][:48]  # 30-min step over 24h
    ref_date = str(data.get("updated_at_iso") or "")[:10]

    return {
        "location": location_name,
        "updated_at": data.get("updated_at_iso", ""),
        "kp_current": kp_now,
        "kp_notation": format_kp_notation(kp_now),
        "storm_level": data.get("storm_level", "calm"),
        "status_text": data.get("kp_status_text", ""),
        "kp_today": data.get("kp_forecast_today"),
        "kp_tomorrow": data.get("kp_forecast_tomorrow"),
        "kp_max_24h": data.get("kp_max_24h"),
        "forecast27_kp": data.get("forecast27_max_kp"),
        "prob_today_list": p_today,
        "prob_tomorrow_list": p_tmrw,
        "storm_prob_today": p_today,
        "storm_prob_tomorrow": p_tmrw,
        "history_3d": data.get("kp_3d_array", []),
        "forecast_3d_array": data.get("forecast_3d_array", []),
        "forecast27_array": _select_27d_window(
            data.get("forecast27_array") or [], ref_date
        ),
        "aurora_prob": data.get("aurora_probability_local", 0.0),
        "aurora_index": data.get("aurora_index_latest"),
        "dark_sky": data.get("dark_sky", False),
        "solar_elevation": data.get("solar_elevation"),
        "aurora_history": aur_hist,
        "xray_class": data.get("solar_xray_class", "—"),
        "xray_current": data.get("solar_xray_latest"),
        "flare_status": data.get("solar_flare_current_status", ""),
        "flare_info": data.get("solar_flare_last_info", ""),
        "flare_index": data.get("flare_index", "—"),
        "flare_summary": data.get("flare_summary", ""),
        "flares_list": (data.get("flares_list") or [])[:5],
        "f10_today": data.get("f10_forecast_today"),
        "sunspots_total_groups": data.get("sunspots_total_groups", 0),
        "sunspots_total_area": data.get("sunspots_total_area", 0),
        "sunspots_list": (data.get("sunspots_list") or [])[:5],
        "swv_current": data.get("swv_current"),
        "sw_temp": data.get("sw_temp"),
        "sw_temp_formatted": format_solar_wind_temp(data.get("sw_temp")),
        "sw_density": data.get("sw_density"),
        "sw_bt": data.get("sw_bt"),
        "sw_bz": data.get("sw_bz"),
        "sw_history_v": (data.get("swv_history") or [])[:30],
        "sw_history_bz": (data.get("swbz_history") or [])[:30],
    }






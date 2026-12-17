(() => {
  "use strict";

  const PRESET_CITIES = [
    { name: "서울", meta: "대한민국", country_code: "KR", lat: 37.5665, lon: 126.978 },
    { name: "부산", meta: "대한민국", country_code: "KR", lat: 35.1796, lon: 129.0756 },
    { name: "제주", meta: "대한민국", country_code: "KR", lat: 33.4996, lon: 126.5312 }
  ];

  const WMO_MAP = {
    0: { label: "맑음", type: "clear" },
    1: { label: "대체로 맑음", type: "partly-cloudy" },
    2: { label: "구름 조금", type: "partly-cloudy" },
    3: { label: "흐림", type: "cloudy" },
    45: { label: "안개", type: "fog" },
    48: { label: "서리 안개", type: "fog" },
    51: { label: "약한 이슬비", type: "rain" },
    53: { label: "이슬비", type: "rain" },
    55: { label: "강한 이슬비", type: "rain" },
    56: { label: "약한 어는 이슬비", type: "rain" },
    57: { label: "어는 이슬비", type: "rain" },
    61: { label: "약한 비", type: "rain" },
    63: { label: "비", type: "rain" },
    65: { label: "강한 비", type: "rain" },
    66: { label: "약한 어는 비", type: "rain" },
    67: { label: "강한 어는 비", type: "rain" },
    71: { label: "약한 눈", type: "snow" },
    73: { label: "눈", type: "snow" },
    75: { label: "강한 눈", type: "snow" },
    77: { label: "싸락눈", type: "snow" },
    80: { label: "약한 소나기", type: "rain" },
    81: { label: "소나기", type: "rain" },
    82: { label: "강한 소나기", type: "rain" },
    85: { label: "약한 눈 소나기", type: "snow" },
    86: { label: "강한 눈 소나기", type: "snow" },
    95: { label: "뇌우", type: "storm" },
    96: { label: "우박을 동반한 뇌우", type: "storm" },
    99: { label: "강한 우박 뇌우", type: "storm" }
  };

  const state = {
    unit: "celsius",
    dashboardData: null,
    activeCoords: { lat: 37.5665, lon: 126.978 },
    accuracy: null,
    backendAvailable: true
  };

  const el = {
    loadingPanel: document.getElementById("loadingPanel"),
    loadingText: document.getElementById("loadingText"),
    dashboard: document.getElementById("dashboard"),
    statusBanner: document.getElementById("statusBanner"),
    statusBadge: document.getElementById("statusBadge"),
    statusMessage: document.getElementById("statusMessage"),
    statusActions: document.getElementById("statusActions"),
    locateBtn: document.getElementById("locateBtn"),
    syncBtn: document.getElementById("syncBtn"),
    searchForm: document.getElementById("searchForm"),
    citySearchInput: document.getElementById("citySearchInput"),
    searchResults: document.getElementById("searchResults"),
    unitBtns: document.querySelectorAll(".unit-btn"),
    weatherParticles: document.getElementById("weatherParticles"),

    backendModeBadge: document.getElementById("backendModeBadge"),
    dbStatsText: document.getElementById("dbStatsText"),
    savedLocations: document.getElementById("savedLocations"),

    locationName: document.getElementById("locationName"),
    locationSource: document.getElementById("locationSource"),
    locationMeta: document.getElementById("locationMeta"),
    coordsMeta: document.getElementById("coordsMeta"),
    localTime: document.getElementById("localTime"),
    lastUpdated: document.getElementById("lastUpdated"),
    heroIcon: document.getElementById("heroIcon"),
    currentTemp: document.getElementById("currentTemp"),
    weatherDesc: document.getElementById("weatherDesc"),
    apparentTemp: document.getElementById("apparentTemp"),
    todayHighLow: document.getElementById("todayHighLow"),
    todayRainChance: document.getElementById("todayRainChance"),

    humidityVal: document.getElementById("humidityVal"),
    humidityHint: document.getElementById("humidityHint"),
    windVal: document.getElementById("windVal"),
    windDirVal: document.getElementById("windDirVal"),
    uvVal: document.getElementById("uvVal"),
    uvHint: document.getElementById("uvHint"),
    cloudVal: document.getElementById("cloudVal"),
    pressureVal: document.getElementById("pressureVal"),
    precipVal: document.getElementById("precipVal"),
    precipHint: document.getElementById("precipHint"),
    sunriseVal: document.getElementById("sunriseVal"),
    sunsetVal: document.getElementById("sunsetVal"),

    aqiGradeBadge: document.getElementById("aqiGradeBadge"),
    pm25Val: document.getElementById("pm25Val"),
    pm10Val: document.getElementById("pm10Val"),
    usAqiVal: document.getElementById("usAqiVal"),
    ozoneVal: document.getElementById("ozoneVal"),

    hourlyStrip: document.getElementById("hourlyStrip"),
    dailyList: document.getElementById("dailyList"),

    nearbyQuakeSummary: document.getElementById("nearbyQuakeSummary"),
    quakeList: document.getElementById("quakeList"),
    fxGrid: document.getElementById("fxGrid"),
    holidayList: document.getElementById("holidayList"),

    historyLocationSub: document.getElementById("historyLocationSub"),
    historyTableBody: document.getElementById("historyTableBody"),
    ingestionLogList: document.getElementById("ingestionLogList")
  };

  /* ---------- Utilities ---------- */
  function formatTemp(celsiusValue) {
    if (celsiusValue == null || Number.isNaN(celsiusValue)) return "--°";
    const val =
      state.unit === "fahrenheit" ? (celsiusValue * 9) / 5 + 32 : celsiusValue;
    return `${Math.round(val)}°`;
  }

  function convertTempNumber(celsiusValue) {
    return state.unit === "fahrenheit" ? (celsiusValue * 9) / 5 + 32 : celsiusValue;
  }

  function getWeatherMeta(code) {
    return WMO_MAP[code] || { label: "알 수 없음", type: "cloudy" };
  }

  function windDirectionLabel(deg) {
    if (deg == null || Number.isNaN(deg)) return "--";
    const dirs = ["북", "북동", "동", "남동", "남", "남서", "서", "북서"];
    return dirs[Math.round(deg / 45) % 8] + "풍";
  }

  function humidityComment(h) {
    if (h < 35) return "건조함";
    if (h <= 65) return "쾌적함";
    return "습함";
  }

  function uvComment(uv) {
    if (uv < 3) return "낮음";
    if (uv < 6) return "보통";
    if (uv < 8) return "높음";
    if (uv < 11) return "매우 높음";
    return "위험";
  }

  function aqiGrade(pm25) {
    if (pm25 == null) return { label: "측정 없음", cls: "" };
    if (pm25 <= 15) return { label: "좋음", cls: "" };
    if (pm25 <= 35) return { label: "보통", cls: "moderate" };
    if (pm25 <= 75) return { label: "나쁨", cls: "bad" };
    return { label: "매우 나쁨", cls: "bad" };
  }

  function formatCoords(lat, lon, accuracy) {
    const latStr = `${Math.abs(lat).toFixed(4)}° ${lat >= 0 ? "N" : "S"}`;
    const lonStr = `${Math.abs(lon).toFixed(4)}° ${lon >= 0 ? "E" : "W"}`;
    const accStr = accuracy ? ` · 정확도 ±${Math.round(accuracy)}m` : "";
    return `위도 ${latStr} · 경도 ${lonStr}${accStr}`;
  }

  function formatClockFromIso(isoStr) {
    if (!isoStr || isoStr.length < 16) return "--:--";
    return isoStr.slice(11, 16);
  }

  function formatLocalTime(isoStr) {
    if (!isoStr) return "--";
    try {
      return new Date(isoStr).toLocaleString("ko-KR", {
        month: "numeric",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit"
      });
    } catch {
      return isoStr;
    }
  }

  function formatHourLabel(isoStr, index) {
    if (index === 0) return "지금";
    const hour = Number(isoStr.slice(11, 13));
    return `${String(hour).padStart(2, "0")}시`;
  }

  function formatDayLabel(dateStr, index) {
    if (index === 0) return "오늘";
    if (index === 1) return "내일";
    const [y, m, d] = dateStr.split("-").map(Number);
    const dt = new Date(y, m - 1, d);
    const weekdays = ["일", "월", "화", "수", "목", "금", "토"];
    return `${m}/${d} (${weekdays[dt.getDay()]})`;
  }

  function daysUntil(dateStr) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const [y, m, d] = dateStr.split("-").map(Number);
    const target = new Date(y, m - 1, d);
    const diff = Math.round((target - today) / 86400000);
    if (diff === 0) return "오늘";
    return diff > 0 ? `D-${diff}` : `${Math.abs(diff)}일 전`;
  }

  /* ---------- SVG Weather Icons ---------- */
  function createWeatherSvg(type, isDay = 1) {
    const sunCore = `<circle cx="32" cy="32" r="12" fill="#FDE047"/><g stroke="#FDE047" stroke-width="3" stroke-linecap="round"><line x1="32" y1="8" x2="32" y2="14"/><line x1="32" y1="50" x2="32" y2="56"/><line x1="8" y1="32" x2="14" y2="32"/><line x1="50" y1="32" x2="56" y2="32"/><line x1="15" y1="15" x2="19.5" y2="19.5"/><line x1="44.5" y1="44.5" x2="49" y2="49"/><line x1="49" y1="15" x2="44.5" y2="19.5"/><line x1="19.5" y1="44.5" x2="15" y2="49"/></g>`;
    const moonCore = `<path d="M40 16a16 16 0 1 0 12 26 13 13 0 0 1-12-26z" fill="#FEF08A"/>`;
    const cloudShape = `<path d="M20 46h25a10 10 0 0 0 1.4-19.9A13.5 13.5 0 0 0 20.5 23 11 11 0 0 0 20 46z" fill="#F8FAFC"/>`;
    const darkCloud = `<path d="M19 42h27a9.5 9.5 0 0 0 1.3-18.9A13 13 0 0 0 22 20.5 10.5 10.5 0 0 0 19 42z" fill="#CBD5E1"/>`;

    let inner = "";
    switch (type) {
      case "clear":
        inner = isDay ? sunCore : moonCore;
        break;
      case "partly-cloudy":
        inner = isDay
          ? `<g transform="translate(-7,-6) scale(0.85)">${sunCore}</g>${cloudShape}`
          : `<g transform="translate(-6,-6) scale(0.85)">${moonCore}</g>${cloudShape}`;
        break;
      case "cloudy":
        inner = darkCloud;
        break;
      case "fog":
        inner = `<g stroke="#E2E8F0" stroke-width="3.5" stroke-linecap="round"><line x1="14" y1="24" x2="50" y2="24"/><line x1="10" y1="33" x2="54" y2="33"/><line x1="16" y1="42" x2="48" y2="42"/></g>`;
        break;
      case "rain":
        inner = `${darkCloud}<g stroke="#7DD3FC" stroke-width="3" stroke-linecap="round"><line x1="23" y1="46" x2="20" y2="55"/><line x1="33" y1="46" x2="30" y2="55"/><line x1="43" y1="46" x2="40" y2="55"/></g>`;
        break;
      case "snow":
        inner = `${darkCloud}<g fill="#FFFFFF"><circle cx="23" cy="50" r="2.6"/><circle cx="33" cy="53" r="2.6"/><circle cx="43" cy="50" r="2.6"/></g>`;
        break;
      case "storm":
        inner = `${darkCloud}<polygon points="34,42 26,52 32,52 29,60 40,48 34,48" fill="#FACC15"/>`;
        break;
      default:
        inner = cloudShape;
    }

    return `<svg viewBox="0 0 64 64" aria-hidden="true">${inner}</svg>`;
  }

  /* ---------- Theme & Atmospheric Effects ---------- */
  function applyTheme(type, isDay) {
    let themeClass = "theme-clear-day";
    if (type === "storm") themeClass = "theme-storm";
    else if (type === "rain") themeClass = "theme-rain";
    else if (type === "snow") themeClass = "theme-snow";
    else if (type === "fog") themeClass = "theme-fog";
    else if (type === "cloudy") themeClass = "theme-cloudy";
    else if (!isDay) themeClass = "theme-clear-night";

    document.body.className = themeClass;
    renderParticles(type);
  }

  function renderParticles(type) {
    el.weatherParticles.innerHTML = "";
    if (type !== "rain" && type !== "snow") return;

    const count = type === "rain" ? 42 : 28;
    const frag = document.createDocumentFragment();
    for (let i = 0; i < count; i++) {
      const p = document.createElement("span");
      p.className = type === "rain" ? "particle-rain" : "particle-snow";
      p.style.left = `${Math.random() * 100}%`;
      p.style.animationDuration =
        type === "rain"
          ? `${0.7 + Math.random() * 0.6}s`
          : `${4 + Math.random() * 4}s`;
      p.style.animationDelay = `${Math.random() * 3}s`;
      if (type === "snow") {
        const size = `${3 + Math.random() * 4}px`;
        p.style.width = size;
        p.style.height = size;
      }
      frag.appendChild(p);
    }
    el.weatherParticles.appendChild(frag);
  }

  /* ---------- UI Banners & Loading ---------- */
  function showLoading(message) {
    el.loadingText.textContent = message;
    el.loadingPanel.classList.remove("hidden");
  }

  function hideLoading() {
    el.loadingPanel.classList.add("hidden");
  }

  function showBanner(badge, message, isError = false, quickCities = false) {
    el.statusBadge.textContent = badge;
    el.statusMessage.textContent = message;
    el.statusBanner.classList.toggle("error", isError);
    el.statusActions.innerHTML = "";

    if (quickCities) {
      PRESET_CITIES.forEach((city) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "btn-quick";
        btn.textContent = city.name;
        btn.addEventListener("click", () => {
          hideBanner();
          loadFromBackend(city.lat, city.lon, {
            name: city.name,
            meta: city.meta,
            country_code: city.country_code,
            source: "도시 선택"
          });
        });
        el.statusActions.appendChild(btn);
      });
    }

    el.statusBanner.classList.remove("hidden");
  }

  function hideBanner() {
    el.statusBanner.classList.add("hidden");
  }

  /* ---------- Backend Communication ---------- */
  async function loadFromBackend(lat, lon, overrides = {}, forceRefresh = false) {
    state.activeCoords = { lat, lon };
    showLoading("백엔드 DB 조회 및 공식 데이터 적재 중...");

    try {
      const params = new URLSearchParams({
        lat: String(lat),
        lon: String(lon),
        refresh: forceRefresh ? "1" : "0"
      });
      if (overrides.name) params.set("name", overrides.name);
      if (overrides.meta) params.set("meta", overrides.meta);
      if (overrides.source) params.set("source", overrides.source);
      if (overrides.country_code) params.set("country_code", overrides.country_code);

      const res = await fetch(`/api/dashboard?${params}`);
      if (!res.ok) throw new Error(`API ${res.status}`);

      const payload = await res.json();
      state.backendAvailable = true;
      state.dashboardData = payload;
      hideLoading();
      renderDashboard();
    } catch (err) {
      // Static GitHub Pages fallback using pre-ingested data/static-snapshot.json
      try {
        const snapRes = await fetch("data/static-snapshot.json");
        if (!snapRes.ok) throw new Error("Static snapshot unavailable");
        const snapData = await snapRes.json();
        state.backendAvailable = false;
        state.dashboardData = snapData;
        hideLoading();
        showBanner(
          "정적 모드",
          "로컬 Python 백엔드가 실행 중이 아니어서 사전 적재된 스냅샷(data/static-snapshot.json)을 표시합니다.",
          false,
          false
        );
        renderDashboard();
      } catch {
        hideLoading();
        showBanner(
          "연결 오류",
          `백엔드 서버와 통신할 수 없습니다. (${err.message})`,
          true,
          true
        );
      }
    }
  }

  async function triggerManualIngest() {
    if (!state.backendAvailable) {
      showBanner(
        "안내",
        "실시간 DB 적재는 로컬 Python 백엔드(python backend/server.py) 실행 시 동작합니다.",
        false,
        false
      );
      return;
    }

    el.syncBtn.disabled = true;
    try {
      const { lat, lon } = state.activeCoords;
      const res = await fetch("/api/ingest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lat, lon })
      });
      if (!res.ok) throw new Error(`적재 오류 (${res.status})`);
      const payload = await res.json();
      state.dashboardData = payload;
      renderDashboard();
      showBanner("적재 완료", "공식 기상·대기질·지진·환율·공휴일 데이터를 새로 수집하여 SQLite DB에 저장했습니다.", false, false);
    } catch (err) {
      showBanner("적재 실패", err.message, true, false);
    } finally {
      el.syncBtn.disabled = false;
    }
  }

  async function searchCities(query) {
    const res = await fetch(`/api/search?q=${encodeURIComponent(query)}`);
    if (!res.ok) throw new Error("도시 검색 실패");
    const data = await res.json();
    return data.results || [];
  }

  /* ---------- Render Dashboard ---------- */
  function renderDashboard() {
    const d = state.dashboardData;
    if (!d) return;

    const loc = d.location;
    const weather = d.weather;
    const current = weather.current;
    const daily = weather.daily;
    const hourly = weather.hourly;
    const airCur = (d.air_quality && d.air_quality.current) || {};
    const weatherMeta = getWeatherMeta(current.weather_code);

    applyTheme(weatherMeta.type, current.is_day === 1);

    // Backend pipeline strip
    const isStatic = d.backend_mode === "static-snapshot";
    el.backendModeBadge.classList.toggle("static", isStatic);
    el.backendModeBadge.textContent = isStatic
      ? "정적 스냅샷 (GitHub Pages)"
      : d.cache_hit
      ? "SQLite DB 캐시 적중"
      : "SQLite 신규 적재 완료";

    const stats = d.db_stats || {};
    el.dbStatsText.textContent = `저장 지역 ${stats.locations ?? 0}곳 · 누적 스냅샷 ${
      stats.snapshots ?? 0
    }건 · 공식 브리핑 ${stats.briefings ?? 0}종`;

    renderSavedLocationChips(d.locations || [], loc.id);

    // Hero
    el.locationName.textContent = loc.name;
    el.locationSource.textContent = loc.source || "SQLite DB";
    el.locationMeta.textContent = loc.meta || "--";
    el.coordsMeta.textContent = formatCoords(loc.lat, loc.lon, state.accuracy);

    el.localTime.textContent = `현지 시각 ${formatClockFromIso(current.time)}`;
    el.lastUpdated.textContent = `DB 적재 ${formatLocalTime(d.snapshot_meta?.fetched_at)}`;

    el.heroIcon.innerHTML = createWeatherSvg(weatherMeta.type, current.is_day === 1);
    el.currentTemp.textContent = formatTemp(current.temperature_2m);
    el.weatherDesc.textContent = weatherMeta.label;
    el.apparentTemp.textContent = formatTemp(current.apparent_temperature);
    el.todayHighLow.textContent = `${formatTemp(daily.temperature_2m_max[0])} / ${formatTemp(
      daily.temperature_2m_min[0]
    )}`;
    el.todayRainChance.textContent = `${daily.precipitation_probability_max[0] ?? 0}%`;

    // Metrics
    el.humidityVal.textContent = `${Math.round(current.relative_humidity_2m)}%`;
    el.humidityHint.textContent = humidityComment(current.relative_humidity_2m);

    el.windVal.textContent = `${current.wind_speed_10m.toFixed(1)} m/s`;
    el.windDirVal.textContent = `풍향 ${windDirectionLabel(current.wind_direction_10m)}`;

    const uvToday = daily.uv_index_max[0] ?? 0;
    el.uvVal.textContent = uvToday.toFixed(1);
    el.uvHint.textContent = uvComment(uvToday);

    el.cloudVal.textContent = `${Math.round(current.cloud_cover)}%`;
    el.pressureVal.textContent = `${Math.round(current.surface_pressure)} hPa`;

    el.precipVal.textContent = `${current.precipitation.toFixed(1)} mm`;
    el.precipHint.textContent =
      current.precipitation > 0 ? "강수 관측 중" : "강수 없음";

    el.sunriseVal.textContent = `일출 ${formatClockFromIso(daily.sunrise[0])}`;
    el.sunsetVal.textContent = `일몰 ${formatClockFromIso(daily.sunset[0])}`;

    // Air Quality
    const grade = aqiGrade(airCur.pm2_5);
    el.aqiGradeBadge.textContent = `대기질 ${grade.label}`;
    el.aqiGradeBadge.className = `aqi-badge ${grade.cls}`.trim();
    el.pm25Val.textContent =
      airCur.pm2_5 != null ? `${airCur.pm2_5.toFixed(1)} µg/m³` : "--";
    el.pm10Val.textContent =
      airCur.pm10 != null ? `${airCur.pm10.toFixed(1)} µg/m³` : "--";
    el.usAqiVal.textContent = airCur.us_aqi != null ? String(airCur.us_aqi) : "--";
    el.ozoneVal.textContent =
      airCur.ozone != null ? `${airCur.ozone.toFixed(1)} µg/m³` : "--";

    // Hourly Forecast
    const currentHourPrefix = current.time.slice(0, 13);
    let startIndex = hourly.time.findIndex((t) => t.slice(0, 13) >= currentHourPrefix);
    if (startIndex < 0) startIndex = 0;

    el.hourlyStrip.innerHTML = "";
    const hourlyFrag = document.createDocumentFragment();
    const endIndex = Math.min(startIndex + 24, hourly.time.length);

    for (let i = startIndex; i < endIndex; i++) {
      const idxOffset = i - startIndex;
      const meta = getWeatherMeta(hourly.weather_code[i]);
      const rainProb = hourly.precipitation_probability[i] ?? 0;

      const item = document.createElement("div");
      item.className = `hourly-item${idxOffset === 0 ? " now" : ""}`;

      const timeEl = document.createElement("span");
      timeEl.className = "hourly-time";
      timeEl.textContent = formatHourLabel(hourly.time[i], idxOffset);

      const iconEl = document.createElement("div");
      iconEl.className = "hourly-icon";
      iconEl.innerHTML = createWeatherSvg(meta.type, hourly.is_day[i] === 1);

      const rainEl = document.createElement("span");
      rainEl.className = "hourly-rain";
      rainEl.textContent = rainProb > 0 ? `💧 ${rainProb}%` : "";

      const tempEl = document.createElement("span");
      tempEl.className = "hourly-temp";
      tempEl.textContent = formatTemp(hourly.temperature_2m[i]);

      item.append(timeEl, iconEl, rainEl, tempEl);
      hourlyFrag.appendChild(item);
    }
    el.hourlyStrip.appendChild(hourlyFrag);

    // 7-Day Forecast
    const weekMin = Math.min(...daily.temperature_2m_min);
    const weekMax = Math.max(...daily.temperature_2m_max);
    const weekSpan = Math.max(weekMax - weekMin, 1);

    el.dailyList.innerHTML = "";
    const dailyFrag = document.createDocumentFragment();

    for (let i = 0; i < daily.time.length; i++) {
      const meta = getWeatherMeta(daily.weather_code[i]);
      const minC = daily.temperature_2m_min[i];
      const maxC = daily.temperature_2m_max[i];
      const rainProb = daily.precipitation_probability_max[i] ?? 0;

      const leftPct = ((minC - weekMin) / weekSpan) * 100;
      const widthPct = Math.max(((maxC - minC) / weekSpan) * 100, 8);

      const row = document.createElement("div");
      row.className = "daily-row";

      const dayEl = document.createElement("span");
      dayEl.className = "daily-day";
      dayEl.textContent = formatDayLabel(daily.time[i], i);

      const iconEl = document.createElement("div");
      iconEl.className = "daily-icon";
      iconEl.innerHTML = createWeatherSvg(meta.type, 1);

      const rainEl = document.createElement("span");
      rainEl.className = "daily-rain";
      rainEl.textContent = rainProb > 0 ? `💧 ${rainProb}%` : "";

      const minEl = document.createElement("span");
      minEl.className = "daily-min";
      minEl.textContent = `${Math.round(convertTempNumber(minC))}°`;

      const track = document.createElement("div");
      track.className = "temp-bar-track";
      const fill = document.createElement("div");
      fill.className = "temp-bar-fill";
      fill.style.left = `${leftPct}%`;
      fill.style.width = `${widthPct}%`;
      track.appendChild(fill);

      const maxEl = document.createElement("span");
      maxEl.className = "daily-max";
      maxEl.textContent = `${Math.round(convertTempNumber(maxC))}°`;

      row.append(dayEl, iconEl, rainEl, minEl, track, maxEl);
      dailyFrag.appendChild(row);
    }
    el.dailyList.appendChild(dailyFrag);

    // Briefings & DB History
    renderEarthquakes(d.earthquakes);
    renderBriefings(d.briefings);
    renderHistoryAndLogs(loc.name, d.history || [], d.recent_logs || []);

    el.dashboard.classList.remove("hidden");
  }

  function renderSavedLocationChips(locations, activeId) {
    el.savedLocations.innerHTML = "";
    locations.slice(0, 6).forEach((loc) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `saved-loc-chip${loc.id === activeId ? " active" : ""}`;
      const tempTxt = loc.temp_c != null ? ` ${formatTemp(loc.temp_c)}` : "";
      btn.textContent = `${loc.name}${tempTxt}`;
      btn.title = `${loc.name} (저장 스냅샷 ${loc.snapshot_count ?? 1}건)`;
      btn.addEventListener("click", () => {
        state.accuracy = null;
        hideBanner();
        loadFromBackend(loc.lat, loc.lon, {
          name: loc.name,
          meta: loc.meta,
          country_code: loc.country_code,
          source: loc.source
        });
      });
      el.savedLocations.appendChild(btn);
    });
  }

  function renderEarthquakes(earthquakes) {
    const nearby = earthquakes?.nearby?.events || [];
    const globalList = earthquakes?.global?.data || [];

    el.nearbyQuakeSummary.textContent =
      nearby.length === 0
        ? "✅ 현재 위치 반경 500km 이내 최근 감지된 지진이 없습니다."
        : `⚠️ 반경 500km 이내 최근 지진 ${nearby.length}건 감지`;

    const eventsToShow = nearby.length > 0 ? nearby : globalList;
    el.quakeList.innerHTML = "";
    if (!eventsToShow.length) {
      const li = document.createElement("li");
      li.textContent = "적재된 지진 데이터가 없습니다.";
      el.quakeList.appendChild(li);
      return;
    }

    eventsToShow.slice(0, 4).forEach((ev) => {
      const li = document.createElement("li");
      const title = document.createElement("span");
      title.textContent = `M${ev.mag ?? "?"} · ${ev.place}`;
      const meta = document.createElement("span");
      meta.className = "briefing-meta";
      meta.textContent = formatLocalTime(ev.time_iso);
      li.append(title, meta);
      el.quakeList.appendChild(li);
    });
  }

  function renderBriefings(briefings) {
    const fx = briefings?.fx_rates?.data;
    el.fxGrid.innerHTML = "";
    if (fx && fx.rates) {
      [["KRW", "원 (KRW)"], ["JPY", "엔 (JPY)"], ["EUR", "유로 (EUR)"]].forEach(
        ([code, label]) => {
          if (fx.rates[code] == null) return;
          const chip = document.createElement("div");
          chip.className = "fx-chip";
          const lbl = document.createElement("span");
          lbl.textContent = `1 USD → ${label}`;
          const val = document.createElement("strong");
          val.textContent = Number(fx.rates[code]).toLocaleString("ko-KR", {
            maximumFractionDigits: 2
          });
          chip.append(lbl, val);
          el.fxGrid.appendChild(chip);
        }
      );
    }

    const holidays = briefings?.holidays?.data || [];
    el.holidayList.innerHTML = "";
    if (!holidays.length) {
      const li = document.createElement("li");
      li.textContent = "공휴일 정보가 없습니다.";
      el.holidayList.appendChild(li);
      return;
    }

    holidays.slice(0, 3).forEach((h) => {
      const li = document.createElement("li");
      const name = document.createElement("span");
      name.textContent = `${h.localName || h.name} (${h.date})`;
      const dday = document.createElement("span");
      dday.className = "briefing-meta";
      dday.textContent = daysUntil(h.date);
      li.append(name, dday);
      el.holidayList.appendChild(li);
    });
  }

  function renderHistoryAndLogs(locationName, history, logs) {
    el.historyLocationSub.textContent = `${locationName} 최근 저장 스냅샷 ${history.length}건`;
    el.historyTableBody.innerHTML = "";

    history.slice(0, 8).forEach((row) => {
      const tr = document.createElement("tr");
      const cells = [
        formatLocalTime(row.fetched_at),
        formatTemp(row.temp_c),
        row.humidity != null ? `${Math.round(row.humidity)}%` : "--",
        row.wind_speed != null ? `${row.wind_speed.toFixed(1)} m/s` : "--",
        row.pm2_5 != null ? `${row.pm2_5.toFixed(1)}` : "--"
      ];
      cells.forEach((txt) => {
        const td = document.createElement("td");
        td.textContent = txt;
        tr.appendChild(td);
      });
      el.historyTableBody.appendChild(tr);
    });

    el.ingestionLogList.innerHTML = "";
    logs.slice(0, 7).forEach((log) => {
      const li = document.createElement("li");
      const left = document.createElement("span");
      left.textContent = `[${log.trigger_type}] ${log.source_name}`;
      const right = document.createElement("span");
      right.className =
        log.status === "ok" ? "log-status-ok briefing-meta" : "log-status-err briefing-meta";
      right.textContent = `${log.status.toUpperCase()} · ${formatLocalTime(log.run_at)}`;
      li.append(left, right);
      el.ingestionLogList.appendChild(li);
    });
  }

  /* ---------- Geolocation ---------- */
  function requestBrowserLocation() {
    if (!("geolocation" in navigator)) {
      showBanner(
        "미지원",
        "이 브라우저는 Geolocation을 지원하지 않아 DB에 적재된 서울 데이터를 표시합니다.",
        false,
        true
      );
      loadFromBackend(37.5665, 126.978, { name: "서울", source: "기본 거점" });
      return;
    }

    hideBanner();
    showLoading("브라우저 현재 위치를 확인하고 백엔드 DB와 동기화 중입니다...");

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude, accuracy } = position.coords;
        state.accuracy = accuracy;
        loadFromBackend(latitude, longitude, { source: "내 위치 (GPS)" });
      },
      (error) => {
        let msg = "위치 정보를 가져오지 못해 백엔드 기본 거점(서울) 데이터를 표시합니다.";
        if (error.code === error.PERMISSION_DENIED) {
          msg =
            "위치 권한이 거부되어 DB 기본 거점(서울) 데이터를 표시합니다. 권한 허용 후 '내 위치'를 눌러주세요.";
        }
        showBanner("위치 안내", msg, false, true);
        state.accuracy = null;
        loadFromBackend(37.5665, 126.978, { name: "서울", source: "기본 거점" });
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 300000
      }
    );
  }

  /* ---------- Search Dropdown ---------- */
  function renderSearchDropdown(results) {
    el.searchResults.innerHTML = "";
    if (!results.length) {
      const empty = document.createElement("li");
      empty.className = "search-result-item";
      empty.textContent = "검색 결과가 없습니다.";
      el.searchResults.appendChild(empty);
      el.searchResults.classList.remove("hidden");
      return;
    }

    results.forEach((place) => {
      const li = document.createElement("li");
      li.className = "search-result-item";
      li.setAttribute("role", "option");

      const left = document.createElement("span");
      left.textContent = place.name;

      const right = document.createElement("span");
      right.className = "search-result-sub";
      right.textContent = [place.admin1, place.country].filter(Boolean).join(", ");

      li.append(left, right);
      li.addEventListener("click", () => {
        el.searchResults.classList.add("hidden");
        el.citySearchInput.value = "";
        state.accuracy = null;
        hideBanner();
        loadFromBackend(place.latitude, place.longitude, {
          name: place.name,
          meta: [place.admin1, place.country].filter(Boolean).join(" · ") || "검색 도시",
          country_code: place.country_code || "KR",
          source: "도시 검색"
        });
      });

      el.searchResults.appendChild(li);
    });

    el.searchResults.classList.remove("hidden");
  }

  /* ---------- Event Listeners ---------- */
  el.locateBtn.addEventListener("click", requestBrowserLocation);
  el.syncBtn.addEventListener("click", triggerManualIngest);

  el.unitBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const nextUnit = btn.dataset.unit;
      if (state.unit === nextUnit) return;
      state.unit = nextUnit;
      el.unitBtns.forEach((b) => {
        const active = b.dataset.unit === nextUnit;
        b.classList.toggle("active", active);
        b.setAttribute("aria-pressed", String(active));
      });
      renderDashboard();
    });
  });

  el.searchForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const query = el.citySearchInput.value.trim();
    if (!query) return;
    if (!state.backendAvailable) {
      showBanner("검색 안내", "도시 검색 및 신규 적재는 로컬 백엔드 서버 실행 시 지원됩니다.", false, false);
      return;
    }
    try {
      const results = await searchCities(query);
      renderSearchDropdown(results);
    } catch {
      showBanner("검색 오류", "도시 검색 중 문제가 발생했습니다.", true, false);
    }
  });

  document.addEventListener("click", (e) => {
    if (!el.searchForm.contains(e.target)) {
      el.searchResults.classList.add("hidden");
    }
  });

  /* ---------- Init ---------- */
  requestBrowserLocation();
})();

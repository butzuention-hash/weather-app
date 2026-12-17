(() => {
  "use strict";

  const PRESET_CITIES = [
    { name: "서울", meta: "대한민국", lat: 37.5665, lon: 126.978 },
    { name: "부산", meta: "대한민국", lat: 35.1796, lon: 129.0756 },
    { name: "제주", meta: "대한민국", lat: 33.4996, lon: 126.5312 },
    { name: "도쿄", meta: "일본", lat: 35.6762, lon: 139.6503 }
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
    weatherData: null,
    locationInfo: null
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
    searchForm: document.getElementById("searchForm"),
    citySearchInput: document.getElementById("citySearchInput"),
    searchResults: document.getElementById("searchResults"),
    unitBtns: document.querySelectorAll(".unit-btn"),
    weatherParticles: document.getElementById("weatherParticles"),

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

    hourlyStrip: document.getElementById("hourlyStrip"),
    dailyList: document.getElementById("dailyList")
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
          loadWeatherByCoords(city.lat, city.lon, {
            name: city.name,
            meta: city.meta,
            source: "도시 선택",
            accuracy: null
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

  /* ---------- API Calls ---------- */
  async function reverseGeocode(lat, lon) {
    try {
      const url = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(
        lat
      )}&longitude=${encodeURIComponent(lon)}&localityLanguage=ko`;
      const res = await fetch(url);
      if (!res.ok) throw new Error("Reverse geocode failed");
      const data = await res.json();

      const parts = [data.city || data.principalSubdivision, data.locality]
        .filter(Boolean)
        .filter((v, i, arr) => arr.indexOf(v) === i);

      const primaryName =
        parts.length > 0
          ? parts.join(" ")
          : data.principalSubdivision || data.countryName || "현재 위치";

      const metaParts = [data.countryName, data.principalSubdivision]
        .filter(Boolean)
        .filter((v, i, arr) => arr.indexOf(v) === i && !primaryName.includes(v));

      return {
        name: primaryName,
        meta: metaParts.join(" · ") || "현재 위치 기반"
      };
    } catch {
      return {
        name: "현재 위치",
        meta: "브라우저 GPS 좌표"
      };
    }
  }

  async function fetchWeather(lat, lon) {
    const params = new URLSearchParams({
      latitude: String(lat),
      longitude: String(lon),
      current: [
        "temperature_2m",
        "relative_humidity_2m",
        "apparent_temperature",
        "is_day",
        "precipitation",
        "weather_code",
        "cloud_cover",
        "surface_pressure",
        "wind_speed_10m",
        "wind_direction_10m"
      ].join(","),
      hourly: [
        "temperature_2m",
        "precipitation_probability",
        "weather_code",
        "is_day"
      ].join(","),
      daily: [
        "weather_code",
        "temperature_2m_max",
        "temperature_2m_min",
        "sunrise",
        "sunset",
        "uv_index_max",
        "precipitation_probability_max"
      ].join(","),
      wind_speed_unit: "ms",
      timezone: "auto",
      forecast_days: "7"
    });

    const res = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`);
    if (!res.ok) {
      throw new Error(`날씨 API 응답 오류 (${res.status})`);
    }
    return res.json();
  }

  async function searchCities(query) {
    const params = new URLSearchParams({
      name: query,
      count: "6",
      language: "ko",
      format: "json"
    });
    const res = await fetch(`https://geocoding-api.open-meteo.com/v1/search?${params}`);
    if (!res.ok) throw new Error("도시 검색 실패");
    const data = await res.json();
    return data.results || [];
  }

  /* ---------- Render Dashboard ---------- */
  function renderWeather() {
    const data = state.weatherData;
    const loc = state.locationInfo;
    if (!data || !loc) return;

    const current = data.current;
    const daily = data.daily;
    const hourly = data.hourly;
    const weatherMeta = getWeatherMeta(current.weather_code);

    applyTheme(weatherMeta.type, current.is_day === 1);

    el.locationName.textContent = loc.name;
    el.locationSource.textContent = loc.source;
    el.locationMeta.textContent = loc.meta;
    el.coordsMeta.textContent = formatCoords(loc.lat, loc.lon, loc.accuracy);

    el.localTime.textContent = `현지 시각 ${formatClockFromIso(current.time)}`;
    const now = new Date();
    el.lastUpdated.textContent = `${now.toLocaleTimeString("ko-KR", {
      hour: "2-digit",
      minute: "2-digit"
    })} 업데이트`;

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

    // Hourly Forecast (next 24 hours starting from current hour)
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

    el.dashboard.classList.remove("hidden");
  }

  /* ---------- Orchestration ---------- */
  async function loadWeatherByCoords(lat, lon, locationOverrides = null) {
    showLoading("실시간 날씨 데이터를 불러오는 중입니다...");
    try {
      const [weatherData, resolvedPlace] = await Promise.all([
        fetchWeather(lat, lon),
        locationOverrides
          ? Promise.resolve(locationOverrides)
          : reverseGeocode(lat, lon)
      ]);

      state.weatherData = weatherData;
      state.locationInfo = {
        lat,
        lon,
        name: resolvedPlace.name,
        meta: resolvedPlace.meta,
        source: locationOverrides?.source || "브라우저 GPS",
        accuracy: locationOverrides?.accuracy ?? null
      };

      hideLoading();
      renderWeather();
    } catch (err) {
      hideLoading();
      showBanner(
        "오류",
        `날씨 정보를 불러오지 못했습니다. (${err.message})`,
        true,
        true
      );
    }
  }

  function requestBrowserLocation() {
    if (!("geolocation" in navigator)) {
      showBanner(
        "미지원",
        "이 브라우저는 위치 서비스(Geolocation)를 지원하지 않아 서울 날씨를 표시합니다.",
        true,
        true
      );
      const fallback = PRESET_CITIES[0];
      loadWeatherByCoords(fallback.lat, fallback.lon, {
        name: fallback.name,
        meta: fallback.meta,
        source: "기본 도시",
        accuracy: null
      });
      return;
    }

    hideBanner();
    showLoading("브라우저의 현재 위치를 확인하고 있습니다...");

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const { latitude, longitude, accuracy } = position.coords;
        const place = await reverseGeocode(latitude, longitude);
        await loadWeatherByCoords(latitude, longitude, {
          name: place.name,
          meta: place.meta,
          source: "내 위치",
          accuracy
        });
      },
      (error) => {
        let msg = "위치 정보를 가져오지 못했습니다.";
        if (error.code === error.PERMISSION_DENIED) {
          msg =
            "위치 권한이 거부되어 기본 도시(서울) 날씨를 표시합니다. 주소창에서 위치 권한을 허용한 뒤 '내 위치' 버튼을 눌러주세요.";
        } else if (error.code === error.POSITION_UNAVAILABLE) {
          msg =
            "현재 위치 신호를 사용할 수 없어 기본 도시(서울) 날씨를 표시합니다.";
        } else if (error.code === error.TIMEOUT) {
          msg =
            "위치 확인 시간이 초과되어 기본 도시(서울) 날씨를 표시합니다. '내 위치'로 다시 시도하거나 도시를 검색해보세요.";
        }

        showBanner("위치 안내", msg, false, true);
        const fallback = PRESET_CITIES[0];
        loadWeatherByCoords(fallback.lat, fallback.lon, {
          name: fallback.name,
          meta: fallback.meta,
          source: "기본 도시",
          accuracy: null
        });
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 300000
      }
    );
  }

  /* ---------- Search UI ---------- */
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
        hideBanner();
        loadWeatherByCoords(place.latitude, place.longitude, {
          name: place.name,
          meta: [place.admin1, place.country].filter(Boolean).join(" · ") || "검색 도시",
          source: "도시 검색",
          accuracy: null
        });
      });

      el.searchResults.appendChild(li);
    });

    el.searchResults.classList.remove("hidden");
  }

  /* ---------- Event Listeners ---------- */
  el.locateBtn.addEventListener("click", requestBrowserLocation);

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
      renderWeather();
    });
  });

  el.searchForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const query = el.citySearchInput.value.trim();
    if (!query) return;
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

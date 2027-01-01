const state = {
  unit: "F",
  lat: null,
  lon: null,
  placeName: "",
  forecast: null,
  hourly: null,
  selectedDay: undefined,
  preview: false,
  source: "nws",
  stateCode: null,
  roadRequest: 0,
  photoRequest: 0,
  photoPlace: null,
  activeAlerts: [],
};

const $ = (id) => document.getElementById(id);

const stateAbbreviations = {
  Alabama: "AL", Alaska: "AK", Arizona: "AZ", Arkansas: "AR", California: "CA", Colorado: "CO",
  Connecticut: "CT", Delaware: "DE", Florida: "FL", Georgia: "GA", Hawaii: "HI", Idaho: "ID",
  Illinois: "IL", Indiana: "IN", Iowa: "IA", Kansas: "KS", Kentucky: "KY", Louisiana: "LA",
  Maine: "ME", Maryland: "MD", Massachusetts: "MA", Michigan: "MI", Minnesota: "MN",
  Mississippi: "MS", Missouri: "MO", Montana: "MT", Nebraska: "NE", Nevada: "NV",
  "New Hampshire": "NH", "New Jersey": "NJ", "New Mexico": "NM", "New York": "NY",
  "North Carolina": "NC", "North Dakota": "ND", Ohio: "OH", Oklahoma: "OK", Oregon: "OR",
  Pennsylvania: "PA", "Rhode Island": "RI", "South Carolina": "SC", "South Dakota": "SD",
  Tennessee: "TN", Texas: "TX", Utah: "UT", Vermont: "VT", Virginia: "VA", Washington: "WA",
  "West Virginia": "WV", Wisconsin: "WI", Wyoming: "WY", "District of Columbia": "DC",
};

const stateRoadReportUrls = {
  AL: "https://algotraffic.com/", AK: "https://511.alaska.gov/", AZ: "https://az511.gov/",
  AR: "https://idrivearkansas.com/", CA: "https://quickmap.dot.ca.gov/", CO: "https://www.cotrip.org/",
  CT: "https://ctroads.org/", DE: "https://www.deldot.gov/Programs/traffic/",
  FL: "https://fl511.com/", GA: "https://511ga.org/", HI: "https://goakamai.org/",
  ID: "https://511.idaho.gov/", IL: "https://gettingaroundillinois.com/",
  IN: "https://511in.org/", IA: "https://511ia.org/", KS: "https://www.kandrive.gov/",
  KY: "https://goky.ky.gov/", LA: "https://www.511la.org/", ME: "https://newengland511.org/",
  MD: "https://chart.maryland.gov/", MA: "https://mass511.com/", MI: "https://www.michigan.gov/drive",
  MN: "https://511mn.org/", MS: "https://mdottraffic.com/", MO: "https://traveler.modot.org/map/",
  MT: "https://www.511mt.net/", NE: "https://511.nebraska.gov/", NV: "https://www.nvroads.com/",
  NH: "https://newengland511.org/", NJ: "https://511nj.org/", NM: "https://nmroads.com/",
  NY: "https://511ny.org/", NC: "https://drivenc.gov/", ND: "https://travel.dot.nd.gov/",
  OH: "https://ohgo.com/", OK: "https://oktraffic.org/", OR: "https://www.tripcheck.com/",
  PA: "https://www.511pa.com/", RI: "https://www.dot.ri.gov/travel/roads.php",
  SC: "https://www.511sc.org/", SD: "https://sd511.org/", TN: "https://smartway.tn.gov/",
  TX: "https://drivetexas.org/", UT: "https://udottraffic.utah.gov/", VT: "https://newengland511.org/",
  VA: "https://511.vdot.virginia.gov/", WA: "https://wsdot.com/traffic/",
  WV: "https://wv511.org/", WI: "https://511wi.gov/", WY: "https://wyoroad.info/",
  DC: "https://www.511dc.org/",
};

function inferStateCode(placeName) {
  const text = String(placeName || "").trim();
  const abbreviation = text.match(/,\s*([A-Z]{2})(?:\s|$)/)?.[1];
  if (abbreviation && stateRoadReportUrls[abbreviation]) return abbreviation;
  for (const [name, code] of Object.entries(stateAbbreviations)) {
    if (new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(text)) return code;
  }
  return null;
}

function updateRoadReportLink() {
  const code = state.stateCode;
  const link = $("roadReports");
  const reportsUrl = (code && stateRoadReportUrls[code]) || "https://www.511.org/";
  const wazeUrl = `https://embed.waze.com/iframe?zoom=12&lat=${state.lat}&lon=${state.lon}&ct=livemap`;
  link.href = reportsUrl;
  link.textContent = code
    ? `Open ${code} official 511 road reports ↗`
    : "Find official state 511 road reports ↗";
  $("wazeMap").src = wazeUrl;
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;",
  })[char]);
}

function fToC(value) {
  return (value - 32) * 5 / 9;
}

function cToF(value) {
  return value * 9 / 5 + 32;
}

function temperature(value, sourceUnit = "F") {
  if (value == null) return "--";
  let number = Number(value);
  if (!Number.isFinite(number)) return "--";
  if (state.unit === "C") {
    if (sourceUnit === "F") number = fToC(number);
  } else if (sourceUnit === "C") {
    number = cToF(number);
  }
  return `${Math.round(number)}°`;
}

function speed(value, sourceUnit = "mph") {
  if (!value) return "--";
  const number = Number.parseFloat(value);
  if (!Number.isFinite(number)) return value;
  if (state.unit === "C") {
    return `${Math.round(number * 1.609344)} km/h`;
  }
  return `${Math.round(sourceUnit === "km/h" ? number * 0.621371 : number)} mph`;
}

function weatherIcon(text = "") {
  const value = text.toLowerCase();
  if (value.includes("thunder") || value.includes("t-storm")) return "⛈️";
  if (value.includes("snow") || value.includes("blizzard") || value.includes("sleet")) return "🌨️";
  if (value.includes("rain") || value.includes("shower") || value.includes("drizzle")) return "🌧️";
  if (value.includes("fog") || value.includes("mist") || value.includes("haze")) return "🌫️";
  if (value.includes("cloud") || value.includes("overcast")) return "☁️";
  if (value.includes("partly")) return "⛅";
  if (value.includes("sun") || value.includes("clear") || value.includes("fair")) return "☀️";
  return "🌤️";
}

function cleanMetadata(value) {
  return String(value || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function cityBackdrop(placeName) {
  let seed = 2166136261;
  for (const character of placeName) {
    seed ^= character.charCodeAt(0);
    seed = Math.imul(seed, 16777619);
  }
  const next = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const accent = ["#a83243", "#bd4b54", "#8d2538", "#c26458", "#9d3e51"][seed % 5];
  const skyline = [];
  let x = 0;
  while (x < 1200) {
    const width = 42 + Math.round(next() * 48);
    const height = 88 + Math.round(next() * 165);
    const y = 470 - height;
    const shade = ["#10090c", "#170b10", "#200d14", "#260f17"][Math.floor(next() * 4)];
    skyline.push(`<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="${shade}"/>`);
    const columns = Math.max(2, Math.floor(width / 13));
    const rows = Math.max(2, Math.floor(height / 22));
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        if (next() > 0.39) {
          skyline.push(`<rect x="${x + 7 + column * 12}" y="${y + 10 + row * 20}" width="4" height="7" rx="1" fill="${next() > 0.38 ? "#ffcc8a" : accent}" opacity="${(0.35 + next() * 0.55).toFixed(2)}"/>`);
        }
      }
    }
    if (next() > 0.72) {
      skyline.push(`<path d="M${x + width / 2} ${y}v-18m-6 18 6-12 6 12" fill="none" stroke="${accent}" stroke-width="2" opacity=".8"/>`);
    }
    x += width + 5;
  }

  const stars = Array.from({ length: 34 }, () => {
    const cx = Math.round(next() * 1200);
    const cy = Math.round(35 + next() * 220);
    const radius = (0.7 + next() * 1.5).toFixed(1);
    return `<circle cx="${cx}" cy="${cy}" r="${radius}" fill="#ffe5c5" opacity="${(0.18 + next() * 0.5).toFixed(2)}"/>`;
  }).join("");
  const landmarkX = 250 + Math.round(next() * 700);
  const towerHeight = 210 + Math.round(next() * 95);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 480" preserveAspectRatio="xMidYMid slice">
    <defs>
      <linearGradient id="sky" x2="0" y2="1"><stop stop-color="#09090c"/><stop offset=".58" stop-color="#270d16"/><stop offset="1" stop-color="${accent}"/></linearGradient>
      <radialGradient id="glow"><stop stop-color="${accent}" stop-opacity=".68"/><stop offset="1" stop-color="${accent}" stop-opacity="0"/></radialGradient>
      <linearGradient id="shade" x2="1"><stop stop-color="#09090c" stop-opacity=".7"/><stop offset=".65" stop-color="#09090c" stop-opacity=".08"/><stop offset="1" stop-color="#09090c" stop-opacity=".2"/></linearGradient>
    </defs>
    <rect width="1200" height="480" fill="url(#sky)"/>
    <ellipse cx="${landmarkX}" cy="340" rx="440" ry="180" fill="url(#glow)"/>
    ${stars}
    <path d="M${landmarkX} ${470 - towerHeight}v-${Math.round(towerHeight * .26)}l-11 20h22z" fill="${accent}" opacity=".72"/>
    <rect x="${landmarkX - 7}" y="${470 - towerHeight + 20}" width="14" height="${towerHeight - 20}" fill="#180a10"/>
    ${skyline.join("")}
    <path d="M0 470h1200v10H0z" fill="#080709"/>
    <rect width="1200" height="480" fill="url(#shade)"/>
  </svg>`;
  return `linear-gradient(90deg,rgba(13,5,8,.35),rgba(22,5,9,.08)),url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

async function loadCityPhoto(placeName) {
  if (state.photoPlace === placeName) return;
  state.photoPlace = placeName;
  const requestId = ++state.photoRequest;
  const hero = $("hero");
  const credit = $("photoCredit");
  hero.style.backgroundImage = cityBackdrop(placeName);
  credit.hidden = true;
  credit.removeAttribute("href");
  const city = placeName.split(",")[0].trim();
  const searchPage = new URL("https://commons.wikimedia.org/w/index.php");
  searchPage.searchParams.set("title", "Special:MediaSearch");
  searchPage.searchParams.set("type", "image");
  searchPage.searchParams.set("search", `${city} ${state.stateCode || ""} city skyline`);

  try {
    const url = new URL("https://commons.wikimedia.org/w/api.php");
    url.searchParams.set("action", "query");
    url.searchParams.set("generator", "search");
    url.searchParams.set("gsrsearch", `${city} ${state.stateCode || ""} city skyline`);
    url.searchParams.set("gsrnamespace", "6");
    url.searchParams.set("gsrlimit", "10");
    url.searchParams.set("prop", "imageinfo");
    url.searchParams.set("iiprop", "url|extmetadata");
    url.searchParams.set("iiurlwidth", "1600");
    url.searchParams.set("format", "json");
    url.searchParams.set("origin", "*");
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Image search returned ${response.status}`);
    const data = await response.json();
    if (requestId !== state.photoRequest) return;
    const pages = Object.values(data.query?.pages || {});
    const cityKey = city.toLowerCase();
    const candidates = pages.flatMap((page) => {
      const image = page.imageinfo?.[0];
      if (!image?.thumburl || !image.mime?.startsWith("image/") || image.mime === "image/svg+xml") return [];
      const title = page.title || "";
      if (/\b(flag|map|logo|icon|seal|coat of arms)\b/i.test(title)) return [];
      const score = (title.toLowerCase().includes(cityKey) ? 10 : 0)
        + (/\b(skyline|cityscape|downtown|city)\b/i.test(title) ? 3 : 0);
      return [{ image, title, score }];
    }).sort((a, b) => b.score - a.score);
    const match = candidates[0];
    if (!match) throw new Error("No suitable city photo was found");

    const imageUrl = new URL(match.image.thumburl);
    if (imageUrl.protocol !== "https:" || imageUrl.hostname !== "upload.wikimedia.org") {
      throw new Error("Unexpected photo host");
    }
    await new Promise((resolve, reject) => {
      const photo = new Image();
      photo.onload = resolve;
      photo.onerror = reject;
      photo.src = imageUrl.href;
    });
    if (requestId !== state.photoRequest) return;
    hero.style.backgroundImage = `linear-gradient(110deg,rgba(17,5,7,.82),rgba(40,8,12,.48)),url(${JSON.stringify(imageUrl.href)})`;

    const metadata = match.image.extmetadata || {};
    const author = cleanMetadata(metadata.Artist?.value) || "Wikimedia Commons contributor";
    const license = cleanMetadata(metadata.LicenseShortName?.value);
    const descriptionUrl = new URL(match.image.descriptionurl);
    if (descriptionUrl.hostname !== "commons.wikimedia.org") throw new Error("Unexpected attribution host");
    credit.textContent = `Photo: ${author}${license ? ` · ${license}` : ""} · Wikimedia Commons`;
    credit.href = descriptionUrl.href;
    credit.hidden = false;
  } catch {
    if (requestId !== state.photoRequest) return;
    hero.style.backgroundImage = cityBackdrop(placeName);
    credit.hidden = true;
  }
}

async function fetchJson(url) {
  const response = await fetch(url, { headers: { "Accept": "application/geo+json,application/json" } });
  if (!response.ok) throw new Error(`Weather service returned ${response.status}`);
  return response.json();
}

async function geocode(query) {
  try {
    const url = new URL("https://nominatim.openstreetmap.org/search");
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("limit", "1");
    url.searchParams.set("countrycodes", "us");
    url.searchParams.set("q", query);
    const response = await fetch(url, { headers: { "Accept": "application/json" } });
    if (!response.ok) throw new Error("Location search failed");
    const results = await response.json();
    if (results.length) {
      const result = results[0];
      const address = result.address || {};
      const city = address.city || address.town || address.village || address.county || result.display_name.split(",")[0];
      const region = address.state_code || address.state || "";
      return {
        lat: Number(result.lat),
        lon: Number(result.lon),
        name: region ? `${city}, ${region}` : city,
      };
    }
  } catch {
    // Try the Census geocoder below.
  }

  try {
    const censusUrl = new URL("https://geocoding.geo.census.gov/geocoder/locations/onelineaddress");
    censusUrl.searchParams.set("address", query);
    censusUrl.searchParams.set("benchmark", "Public_AR_Current");
    censusUrl.searchParams.set("format", "json");
    const response = await fetch(censusUrl);
    if (response.ok) {
      const data = await response.json();
      const match = data.result?.addressMatches?.[0];
      if (match) {
        const coords = match.coordinates;
        const parts = match.matchedAddress?.split(",") || [];
        return {
          lat: Number(coords.y),
          lon: Number(coords.x),
          name: query.includes(",") ? query : (parts[0] || query),
        };
      }
    }
  } catch {
    // Continue to the built-in fallback.
  }

  if (/kansas city/i.test(query) || /\b641\d{2}\b/.test(query)) {
    return { lat: 39.099727, lon: -94.578567, name: "Kansas City, MO" };
  }
  const normalizedQuery = query.trim().toLowerCase();
  const localMatch = usCitySuggestions.find((item) => item.name.toLowerCase() === normalizedQuery)
    || usCitySuggestions.find((item) => item.name.toLowerCase().startsWith(`${normalizedQuery},`));
  if (localMatch) return { lat: localMatch.lat, lon: localMatch.lon, name: localMatch.name };
  throw new Error("No location found");
}

let suggestionTimer = null;
let suggestions = [];
let activeSuggestion = -1;

const usCitySuggestions = [
  { name: "Kansas City, MO", detail: "Missouri · US", lat: 39.0997, lon: -94.5786 },
  { name: "Denver, CO", detail: "Colorado · US", lat: 39.7392, lon: -104.9903 },
  { name: "Arvada, CO", detail: "Colorado · US", lat: 39.8028, lon: -105.0875 },
  { name: "Boulder, CO", detail: "Colorado · US", lat: 40.0150, lon: -105.2705 },
  { name: "Golden, CO", detail: "Colorado · US", lat: 39.7555, lon: -105.2211 },
  { name: "Aurora, CO", detail: "Colorado · US", lat: 39.7294, lon: -104.8319 },
  { name: "Lakewood, CO", detail: "Colorado · US", lat: 39.7047, lon: -105.0814 },
  { name: "Westminster, CO", detail: "Colorado · US", lat: 39.8367, lon: -105.0372 },
  { name: "Fort Collins, CO", detail: "Colorado · US", lat: 40.5853, lon: -105.0844 },
  { name: "Seattle, WA", detail: "Washington · US", lat: 47.6062, lon: -122.3321 },
  { name: "San Francisco, CA", detail: "California · US", lat: 37.7749, lon: -122.4194 },
  { name: "Los Angeles, CA", detail: "California · US", lat: 34.0522, lon: -118.2437 },
  { name: "Phoenix, AZ", detail: "Arizona · US", lat: 33.4484, lon: -112.0740 },
  { name: "Austin, TX", detail: "Texas · US", lat: 30.2672, lon: -97.7431 },
  { name: "Houston, TX", detail: "Texas · US", lat: 29.7604, lon: -95.3698 },
  { name: "Dallas, TX", detail: "Texas · US", lat: 32.7767, lon: -96.7970 },
  { name: "Chicago, IL", detail: "Illinois · US", lat: 41.8781, lon: -87.6298 },
  { name: "New York, NY", detail: "New York · US", lat: 40.7128, lon: -74.0060 },
  { name: "Boston, MA", detail: "Massachusetts · US", lat: 42.3601, lon: -71.0589 },
  { name: "Miami, FL", detail: "Florida · US", lat: 25.7617, lon: -80.1918 },
  { name: "Atlanta, GA", detail: "Georgia · US", lat: 33.7490, lon: -84.3880 },
  { name: "Portland, OR", detail: "Oregon · US", lat: 45.5152, lon: -122.6784 },
  { name: "Las Vegas, NV", detail: "Nevada · US", lat: 36.1699, lon: -115.1398 },
  { name: "Washington, DC", detail: "District of Columbia · US", lat: 38.9072, lon: -77.0369 },
  { name: "Philadelphia, PA", detail: "Pennsylvania · US", lat: 39.9526, lon: -75.1652 },
  { name: "Detroit, MI", detail: "Michigan · US", lat: 42.3314, lon: -83.0458 },
  { name: "Minneapolis, MN", detail: "Minnesota · US", lat: 44.9778, lon: -93.2650 },
];

function formatSuggestion(result) {
  const address = result.address || {};
  const city = address.city || address.town || address.village || address.municipality || result.display_name.split(",")[0];
  const region = address.state_code || address.state || "";
  const country = address.country_code ? address.country_code.toUpperCase() : "";
  return {
    lat: Number(result.lat),
    lon: Number(result.lon),
    name: region ? `${city}, ${region}` : city,
    detail: [region, country].filter(Boolean).join(" · "),
  };
}

async function searchSuggestions(query) {
  if (query.trim().length < 2) {
    closeSuggestions();
    return;
  }

  const showLocalMatches = () => {
    const normalized = query.trim().toLowerCase();
    suggestions = usCitySuggestions.filter((item) =>
      item.name.toLowerCase().includes(normalized) ||
      item.detail.toLowerCase().includes(normalized)
    ).slice(0, 6);
    if (suggestions.length) renderSuggestions();
  };

  try {
    const url = new URL("https://nominatim.openstreetmap.org/search");
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("addressdetails", "1");
    url.searchParams.set("limit", "6");
    url.searchParams.set("countrycodes", "us");
    url.searchParams.set("q", query);
    const response = await fetch(url, { headers: { "Accept": "application/json" } });
    if (!response.ok) throw new Error("Suggestion search failed");
    const results = await response.json();
    suggestions = results.map(formatSuggestion).filter((item, index, all) =>
      item.name && all.findIndex((other) => other.name === item.name) === index
    );
    if (suggestions.length) renderSuggestions();
    else showLocalMatches();
  } catch {
    showLocalMatches();
    if (!suggestions.length) closeSuggestions();
  }
}

function renderSuggestions() {
  const menu = $("suggestions");
  if (!suggestions.length) {
    closeSuggestions();
    return;
  }
  activeSuggestion = -1;
  menu.innerHTML = suggestions.map((item, index) =>
    `<button class="suggestion" type="button" role="option" data-index="${index}">
      <span>${escapeHtml(item.name)}</span>
      <small>${escapeHtml(item.detail || "United States")}</small>
    </button>`
  ).join("");
  menu.hidden = false;
  $("place").setAttribute("aria-expanded", "true");

  menu.querySelectorAll("[data-index]").forEach((button) => {
    button.addEventListener("mousedown", (event) => event.preventDefault());
    button.addEventListener("click", () => selectSuggestion(Number(button.dataset.index)));
  });
}

function closeSuggestions() {
  $("suggestions").hidden = true;
  $("suggestions").innerHTML = "";
  $("place").setAttribute("aria-expanded", "false");
  activeSuggestion = -1;
}

async function selectSuggestion(index) {
  const item = suggestions[index];
  if (!item) return;
  $("place").value = item.name;
  closeSuggestions();
  await loadWeather(item.lat, item.lon, item.name);
}

async function reverseGeocode(lat, lon) {
  try {
    const url = new URL("https://nominatim.openstreetmap.org/reverse");
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("lat", lat);
    url.searchParams.set("lon", lon);
    const response = await fetch(url, { headers: { "Accept": "application/json" } });
    if (!response.ok) throw new Error("Reverse geocoding failed");
    const result = await response.json();
    const address = result.address || {};
    const city = address.city || address.town || address.village || address.county || "Current location";
    const region = address.state_code || address.state || "";
    return region ? `${city}, ${region}` : city;
  } catch {
    return "Current location";
  }
}

function bestTemperature(period) {
  if (period?.temperature != null) return temperature(period.temperature, period.temperatureUnit || "F");
  return "--";
}

function parseDayPeriods(periods) {
  const paired = [];
  for (let i = 0; i < periods.length && paired.length < 7;) {
    const period = periods[i];
    if (period.isDaytime) {
      const next = periods[i + 1];
      paired.push({
        day: period,
        night: next && !next.isDaytime ? next : null,
      });
      i += next && !next.isDaytime ? 2 : 1;
    } else {
      i++;
    }
  }
  return paired;
}

function dateKey(dateValue) {
  const date = new Date(dateValue);
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

function moonPhase(dateValue) {
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return { name: "Moon", icon: "🌙" };

  const julianDate = date.getTime() / 86400000 + 2440587.5;
  const synodicAge = ((julianDate - 2451550.1) / 29.530588853) % 1;
  const cycle = synodicAge < 0 ? synodicAge + 1 : synodicAge;
  const phaseIndex = Math.floor(cycle * 8 + 0.5) % 8;
  const phases = [
    { name: "New Moon", icon: "🌑" },
    { name: "Waxing Crescent", icon: "🌒" },
    { name: "First Quarter", icon: "🌓" },
    { name: "Waxing Gibbous", icon: "🌔" },
    { name: "Full Moon", icon: "🌕" },
    { name: "Waning Gibbous", icon: "🌖" },
    { name: "Last Quarter", icon: "🌗" },
    { name: "Waning Crescent", icon: "🌘" },
  ];
  return phases[phaseIndex];
}

function updateWeatherMeta() {
  const now = new Date();
  const dateLabel = now.toLocaleDateString([], {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  const timeLabel = now.toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });
  $("weatherMeta").textContent = `${dateLabel} · ${timeLabel}`;
}

function windNumber(period) {
  const match = String(period.windSpeed || "").match(/[\d.]+/);
  return match ? Number(match[0]) : 0;
}

function periodTemperature(period) {
  if (period?.temperature == null) return null;
  const value = Number(period.temperature);
  if (!Number.isFinite(value)) return null;
  return period.temperatureUnit === "C" ? cToF(value) : value;
}

function findBestOutdoorWindow(hourlyPeriods, dayStart) {
  const dayKey = dateKey(dayStart);
  const candidates = hourlyPeriods.filter((period) => {
    const date = new Date(period.startTime);
    const hour = date.getHours();
    return dateKey(period.startTime) === dayKey && hour >= 7 && hour <= 20;
  });

  if (!candidates.length) return null;

  let best = null;
  for (let index = 0; index < candidates.length; index++) {
    for (let length = 1; length <= Math.min(3, candidates.length - index); length++) {
      const window = candidates.slice(index, index + length);
      const averageTemp = window.reduce((sum, period) => sum + (periodTemperature(period) ?? 72), 0) / length;
      const averageRain = window.reduce((sum, period) => sum + (period.probabilityOfPrecipitation?.value ?? 0), 0) / length;
      const averageWind = window.reduce((sum, period) => sum + windNumber(period), 0) / length;
      const severeWeatherPenalty = window.reduce((sum, period) => {
        const text = String(period.shortForecast || "").toLowerCase();
        if (/thunder|tornado|blizzard|hurricane/.test(text)) return sum + 40;
        if (/rain|snow|sleet|storm/.test(text)) return sum + 15;
        if (/fog|haze/.test(text)) return sum + 5;
        return sum;
      }, 0);
      const score = Math.abs(averageTemp - 72) * 1.1
        + averageRain * 0.9
        + averageWind * 0.7
        + severeWeatherPenalty
        - (length > 1 ? length * 0.15 : 0);

      if (!best || score < best.score) best = { window, score };
    }
  }
  return best;
}

function formatWindow(window) {
  if (!window?.length) return "No suitable daylight period";
  const start = new Date(window[0].startTime);
  const last = window[window.length - 1];
  const endValue = last.endTime ? new Date(last.endTime) : new Date(start.getTime() + window.length * 60 * 60 * 1000);
  return `${start.toLocaleTimeString([], { hour: "numeric" })}–${endValue.toLocaleTimeString([], { hour: "numeric" })}`;
}

function renderDayDetails(day, hourlyPeriods) {
  const dayKey = dateKey(day.startTime);
  const periods = hourlyPeriods.filter((period) => dateKey(period.startTime) === dayKey);
  const best = findBestOutdoorWindow(hourlyPeriods, day.startTime);
  const moon = moonPhase(day.startTime);

  const hours = periods.map((period) => {
    const date = new Date(period.startTime);
    const rain = period.probabilityOfPrecipitation?.value;
    return `<div class="hour">
      <small>${escapeHtml(date.toLocaleTimeString([], { hour: "numeric" }))}</small>
      <div class="ico">${weatherIcon(period.shortForecast)}</div>
      <strong>${temperature(period.temperature, period.temperatureUnit || "F")}</strong>
      <div><small>${rain == null ? "" : `${Math.round(rain)}% rain`}</small></div>
      <div><small>${escapeHtml(period.windSpeed || "")}</small></div>
    </div>`;
  }).join("");

  const windowLabel = formatWindow(best?.window);
  const windowPeriods = best?.window || [];
  const rain = windowPeriods.length
    ? Math.round(windowPeriods.reduce((sum, period) => sum + (period.probabilityOfPrecipitation?.value ?? 0), 0) / windowPeriods.length)
    : null;
  const wind = windowPeriods.length
    ? windowPeriods.reduce((sum, period) => sum + windNumber(period), 0) / windowPeriods.length
    : null;

  return `<div class="day-details">
    <div class="outdoor"><div><span class="label">MOON PHASE</span><strong>${moon.icon} ${escapeHtml(moon.name)}</strong></div></div>
    <div class="outdoor"><div><span class="label">BEST TIME OUTSIDE</span><strong>${escapeHtml(windowLabel)}</strong></div>
      ${rain == null ? "" : `<div class="outdoor-facts"><span>${rain}% rain chance</span>${wind == null ? "" : `<span>${Math.round(wind)} mph wind</span>`}</div>`}
    </div>
    <div class="hours day-hours">${hours || '<div class="muted">Hourly data is not available for this day.</div>'}</div>
  </div>`;
}

function renderRecommendations(current) {
  const temperatureF = periodTemperature(current);
  const condition = String(current.shortForecast || "").toLowerCase();
  const rainChance = current.probabilityOfPrecipitation?.value ?? 0;
  const wind = windNumber(current);
  const clothing = [];

  if (temperatureF == null) {
    clothing.push("Temperature details are unavailable; check the hourly forecast before heading out.");
  } else if (temperatureF <= 20) {
    clothing.push("Wear an insulated winter coat, warm layers, a hat, and gloves.");
  } else if (temperatureF <= 38) {
    clothing.push("Wear a warm coat and layered clothing; consider a hat and gloves.");
  } else if (temperatureF <= 52) {
    clothing.push("Bring a jacket or midweight coat and dress in layers.");
  } else if (temperatureF <= 67) {
    clothing.push("A light jacket or long sleeves should be comfortable.");
  } else if (temperatureF >= 85) {
    clothing.push("Choose light, breathable clothing and sun protection.");
  } else {
    clothing.push("Lightweight, comfortable clothing should work well.");
  }
  if (/snow|sleet|freezing rain|ice/.test(condition)) clothing.push("Waterproof footwear and an outer layer may help in wintry precipitation.");
  else if (/rain|shower|drizzle/.test(condition) || rainChance >= 40) clothing.push("Consider a rain jacket or umbrella.");
  if (wind >= 20) clothing.push("A wind-resistant outer layer may help in the strong wind.");

  $("clothingAdvice").textContent = clothing.join(" ");

  const cautions = [];
  if (/thunder|lightning/.test(condition)) cautions.push("Thunderstorms are forecast; watch for lightning, sudden downpours, and reduced visibility.");
  if (/snow|sleet|freezing rain|ice/.test(condition)) cautions.push("Wintry precipitation may make roads slick and reduce traction.");
  else if (/rain|shower|drizzle/.test(condition) || rainChance >= 40) cautions.push("Rain or a high precipitation chance may reduce traction and visibility.");
  if (temperatureF != null && temperatureF <= 34 && rainChance >= 20) cautions.push("Near-freezing temperatures with precipitation can create icy patches.");
  if (/fog|mist/.test(condition)) cautions.push("Fog or mist may limit visibility; allow extra following distance.");
  if (wind >= 25) cautions.push("Strong winds can affect high-profile vehicles and exposed roadways.");
  for (const alert of state.activeAlerts.slice(0, 2)) {
    const properties = alert.properties || {};
    if (properties.event || properties.headline) {
      cautions.push(`NWS alert: ${properties.event || properties.headline}.`);
    }
  }
  if (!cautions.length) {
    cautions.push("No notable weather hazards are indicated in the current forecast. Traffic incidents and closures may still occur.");
  }

  $("drivingAdvice").innerHTML = `<ul>${cautions.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>`;
}

function render() {
  if (!state.hourly?.properties?.periods?.length) return;
  updateWeatherMeta();
  $("forecastSource").textContent = state.preview
    ? "REALISTIC WEATHER PREVIEW"
    : state.source === "open-meteo"
      ? "OPEN-METEO"
      : "NATIONAL WEATHER SERVICE";
  const hourlyPeriods = state.hourly.properties.periods;
  const current = hourlyPeriods[0];
  const forecastPeriods = state.forecast?.properties?.periods || [];
  const days = parseDayPeriods(forecastPeriods);
  const today = days[0]?.day || forecastPeriods.find((period) => period.isDaytime) || forecastPeriods[0];
  const tonight = days[0]?.night;

  $("city").textContent = state.placeName.toUpperCase();
  $("temp").textContent = temperature(current.temperature, current.temperatureUnit || "F");
  $("condition").textContent = current.shortForecast || "Weather data unavailable";
  $("icon").textContent = weatherIcon(current.shortForecast);

  const high = today ? bestTemperature(today) : "--";
  const low = tonight ? bestTemperature(tonight) : "--";
  $("summary").textContent = `High ${high} · Low ${low}`;

  const humidity = current.relativeHumidity?.value;
  $("humidity").textContent = humidity == null ? "--" : `${Math.round(humidity)}%`;
  $("wind").textContent = `${speed(current.windSpeed)} ${current.windDirection ? current.windDirection : ""}`.trim();

  let feelsValue = null;
  let feelsUnit = "F";
  if (current.heatIndex?.value != null) {
    feelsValue = current.heatIndex.value;
    feelsUnit = current.heatIndex.unitCode?.includes("degC") ? "C" : "F";
  } else if (current.windChill?.value != null) {
    feelsValue = current.windChill.value;
    feelsUnit = current.windChill.unitCode?.includes("degC") ? "C" : "F";
  }
  $("feels").textContent = feelsValue == null ? temperature(current.temperature, current.temperatureUnit || "F") : temperature(feelsValue, feelsUnit);
  $("rain").textContent = current.probabilityOfPrecipitation?.value == null
    ? "--"
    : `${Math.round(current.probabilityOfPrecipitation.value)}%`;
  renderRecommendations(current);

  $("hours").innerHTML = hourlyPeriods.slice(0, 18).map((period, index) => {
    const date = new Date(period.startTime);
    const label = index === 0 ? "Now" : date.toLocaleTimeString([], { hour: "numeric" });
    return `<div class="hour">
      <small>${escapeHtml(label)}</small>
      <div class="ico">${weatherIcon(period.shortForecast)}</div>
      <strong>${temperature(period.temperature, period.temperatureUnit || "F")}</strong>
      <div><small>${period.windSpeed ? escapeHtml(period.windSpeed) : ""}</small></div>
    </div>`;
  }).join("");

  $("days").innerHTML = days.map(({ day, night }, index) => {
    const date = new Date(day.startTime);
    const name = date.toLocaleDateString([], { weekday: "short" });
    const dateLabel = date.toLocaleDateString([], { month: "short", day: "numeric" });
    const moon = moonPhase(day.startTime);
    const lowTemp = night ? bestTemperature(night) : "--";
    const key = dateKey(day.startTime);
    if (state.selectedDay === undefined) state.selectedDay = dateKey(days[0].day.startTime);
    const expanded = state.selectedDay === key;
    const best = findBestOutdoorWindow(hourlyPeriods, day.startTime);
    return `<div class="day-wrap${expanded ? " expanded" : ""}">
      <button class="day" type="button" data-day="${key}" aria-expanded="${expanded}">
        <span><strong>${escapeHtml(name)}</strong><small>${escapeHtml(dateLabel)} · ${moon.icon} ${escapeHtml(moon.name)}</small></span>
        <span title="${escapeHtml(day.shortForecast)}">${weatherIcon(day.shortForecast)}</span>
        <span>${escapeHtml(day.shortForecast)}${night ? ` / ${escapeHtml(night.shortForecast)}` : ""}</span>
        <span class="day-end"><strong>${temperature(day.temperature, day.temperatureUnit || "F")} <span class="muted">${lowTemp}</span></strong><small>${escapeHtml(formatWindow(best?.window))}</small></span>
      </button>
      ${expanded ? renderDayDetails(day, hourlyPeriods) : ""}
    </div>`;
  }).join("");

  $("days").querySelectorAll("[data-day]").forEach((button) => {
    button.addEventListener("click", () => {
      state.selectedDay = state.selectedDay === button.dataset.day ? null : button.dataset.day;
      render();
    });
  });
}

async function loadAlerts(lat, lon) {
  try {
    const data = await fetchJson(`https://api.weather.gov/alerts/active?point=${lat.toFixed(4)},${lon.toFixed(4)}`);
    const alerts = data.features || [];
    state.activeAlerts = alerts;
    if (state.hourly?.properties?.periods?.[0]) renderRecommendations(state.hourly.properties.periods[0]);
    if (!alerts.length) {
      $("alerts").innerHTML = '<span class="muted">No active weather alerts for this location.</span>';
      return;
    }
    $("alerts").innerHTML = alerts.map(({ properties }) =>
      `<div class="alert"><strong>${escapeHtml(properties.event || "Weather alert")}</strong><br>${escapeHtml(properties.headline || properties.description || "Active alert")}</div>`
    ).join("");
  } catch {
    state.activeAlerts = [];
    if (state.hourly?.properties?.periods?.[0]) renderRecommendations(state.hourly.properties.periods[0]);
    $("alerts").innerHTML = '<span class="muted">Local alerts are temporarily unavailable.</span>';
  }
}

function createRealisticFallback(lat, lon, placeName) {
  const seed = Math.round((Math.abs(lat) * 1000 + Math.abs(lon) * 100) % 100);
  const now = new Date();
  const dayOfYear = Math.floor((now - new Date(now.getFullYear(), 0, 0)) / 86400000);
  const seasonal = Math.cos((dayOfYear - 195) / 365 * Math.PI * 2);

  let climateTemp = 74 - (Math.abs(lat - 38) * 0.75);
  climateTemp += seasonal * (lat > 40 ? 18 : lat > 32 ? 13 : 8);
  if (lon < -110) climateTemp -= 5;
  if (lon > -75) climateTemp += 3;

  const coastal = Math.abs(lon) > 120 || (lon > -82 && lon < -74);
  const humidSouth = lat < 38 && lon > -95;
  const precipitationChance = humidSouth ? 24 : coastal ? 18 : lon < -100 ? 8 : 14;

  const weatherNames = lon < -100
    ? ["Sunny", "Mostly Sunny", "Partly Cloudy", "Clear"]
    : humidSouth
      ? ["Partly Cloudy", "Mostly Sunny", "Thunderstorms Possible", "Cloudy"]
      : ["Mostly Sunny", "Partly Cloudy", "Sunny", "Clear"];

  const hourlyPeriods = Array.from({ length: 168 }, (_, index) => {
    const date = new Date(now);
    date.setHours(date.getHours() + index);
    const hour = date.getHours();
    const daylight = Math.sin(((hour - 6) / 12) * Math.PI);
    const temperatureValue = Math.round(climateTemp - 7 + Math.max(-7, daylight * 9) + ((seed + index) % 5 - 2));
    const rain = Math.max(0, Math.min(90, precipitationChance + ((index * 7 + seed) % 31) - 15));
    const weatherIndex = rain > 45 ? 2 : index % weatherNames.length;

    return {
      startTime: date.toISOString(),
      temperature: temperatureValue,
      temperatureUnit: "F",
      shortForecast: weatherNames[weatherIndex],
      windSpeed: `${6 + ((seed + index) % 10)} mph`,
      windDirection: ["NW", "N", "NE", "W", "SW"][index % 5],
      relativeHumidity: { value: humidSouth ? 62 + (index % 18) : 38 + (index % 25) },
      probabilityOfPrecipitation: { value: rain },
    };
  });

  const forecastPeriods = [];
  for (let index = 0; index < 7; index++) {
    const date = new Date(now);
    date.setDate(date.getDate() + index);
    date.setHours(6, 0, 0, 0);
    const high = Math.round(climateTemp + 7 + ((seed + index * 3) % 7) - 3);
    const low = Math.round(high - (lat > 40 ? 18 : 15));
    const rain = Math.max(0, precipitationChance + ((seed + index * 11) % 35) - 10);
    const dayForecast = rain > 42
      ? (humidSouth ? "Thunderstorms" : "Rain Likely")
      : weatherNames[(seed + index) % weatherNames.length];

    forecastPeriods.push({
      startTime: date.toISOString(),
      isDaytime: true,
      temperature: high,
      temperatureUnit: "F",
      shortForecast: dayForecast,
    });
    forecastPeriods.push({
      startTime: new Date(date.getTime() + 12 * 60 * 60 * 1000).toISOString(),
      isDaytime: false,
      temperature: low,
      temperatureUnit: "F",
      shortForecast: rain > 42 ? "Cloudy" : "Mostly Clear",
    });
  }

  return {
    forecast: { properties: { periods: forecastPeriods } },
    hourly: { properties: { periods: hourlyPeriods } },
  };
}

function openMeteoDescription(code) {
  if (code === 0) return "Clear";
  if ([1, 2].includes(code)) return "Mostly Sunny";
  if (code === 3) return "Overcast";
  if ([45, 48].includes(code)) return "Fog";
  if ([51, 53, 55, 56, 57].includes(code)) return "Drizzle";
  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return "Rain";
  if ([71, 73, 75, 77, 85, 86].includes(code)) return "Snow";
  if ([95, 96, 99].includes(code)) return "Thunderstorms";
  return "Partly Cloudy";
}

const knownMajorRoads = {
  "kansas city, mo": ["I-70", "I-35", "I-435", "I-29", "US-71"],
  "arvada, co": ["I-70", "I-25", "US-36", "CO-93"],
  "denver, co": ["I-25", "I-70", "I-225", "US-36"],
  "boulder, co": ["US-36", "CO-119", "CO-93"],
  "golden, co": ["I-70", "US-6", "CO-58"],
  "seattle, wa": ["I-5", "I-90", "I-405"],
  "san francisco, ca": ["I-80", "US-101", "I-280"],
  "los angeles, ca": ["I-5", "I-10", "I-405", "US-101"],
  "phoenix, az": ["I-10", "I-17", "Loop 101"],
  "austin, tx": ["I-35", "US-183", "Mopac Expressway"],
  "houston, tx": ["I-10", "I-45", "I-69"],
  "dallas, tx": ["I-35E", "I-30", "I-45", "I-635"],
  "chicago, il": ["I-90", "I-94", "I-290"],
  "new york, ny": ["I-78", "I-87", "I-95"],
  "boston, ma": ["I-90", "I-93", "MA-2"],
  "miami, fl": ["I-95", "I-75", "US-1"],
  "atlanta, ga": ["I-75", "I-85", "I-285"],
  "portland, or": ["I-5", "I-84", "US-26"],
  "las vegas, nv": ["I-15", "US-95", "US-93"],
  "washington, dc": ["I-95", "I-66", "I-395"],
  "philadelphia, pa": ["I-76", "I-95", "I-676"],
  "detroit, mi": ["I-75", "I-94", "I-96"],
  "minneapolis, mn": ["I-35W", "I-94", "I-394"],
};

function milesBetween(lat1, lon1, lat2, lon2) {
  const radians = (value) => value * Math.PI / 180;
  const deltaLat = radians(lat2 - lat1);
  const deltaLon = radians(lon2 - lon1);
  const a = Math.sin(deltaLat / 2) ** 2
    + Math.cos(radians(lat1)) * Math.cos(radians(lat2)) * Math.sin(deltaLon / 2) ** 2;
  return 3958.8 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function renderRoadCards(roads, sourceLabel) {
  const reportsUrl = (state.stateCode && stateRoadReportUrls[state.stateCode]) || "https://www.511.org/";
  $("driveRoads").innerHTML = roads.map((road) => `
    <article class="road-card">
      <div class="road-head">
        <div><h3>${escapeHtml(road.name)}</h3><small>${escapeHtml(road.detail || "Major roadway nearby")}</small></div>
      </div>
      <a class="road-link" href="${escapeHtml(reportsUrl)}" target="_blank" rel="noopener noreferrer">Official ${escapeHtml(state.stateCode || "state")} 511 reports ↗</a>
    </article>`).join("");
  $("roadStatus").textContent = `${sourceLabel} · ${roads.length} major ${roads.length === 1 ? "roadway" : "roadways"} near ${state.placeName}`;
}

function fallbackRoads() {
  const city = state.placeName.split(",")[0].trim().toLowerCase();
  const key = Object.keys(knownMajorRoads).find((candidate) =>
    candidate.split(",")[0] === city && (!state.stateCode || candidate.endsWith(state.stateCode.toLowerCase()))
  );
  const roads = knownMajorRoads[key];
  if (!roads) return [];
  return roads.map((name) => ({ name, detail: "Major local interstate or roadway" }));
}

async function loadNearbyRoads() {
  if (state.lat == null || state.lon == null) return;
  const requestId = ++state.roadRequest;
  $("roadStatus").textContent = `Finding major interstates and roadways near ${state.placeName}…`;
  $("driveRoads").innerHTML = "";

  const query = `[out:json][timeout:20];(way(around:15000,${state.lat},${state.lon})["highway"~"^(motorway|motorway_link|trunk|trunk_link|primary)$"]["name"];way(around:15000,${state.lat},${state.lon})["highway"~"^(motorway|motorway_link|trunk|trunk_link|primary)$"]["ref"];);out tags center 80;`;
  try {
    const url = `https://overpass-api.de/api/interpreter?data=${encodeURIComponent(query)}`;
    const data = await fetchJson(url);
    if (requestId !== state.roadRequest) return;
    const roadsByName = new Map();
    for (const element of data.elements || []) {
      const tags = element.tags || {};
      const name = tags.ref || tags.name;
      if (!name || !element.center) continue;
      const key = name.toLowerCase();
      const distance = milesBetween(state.lat, state.lon, element.center.lat, element.center.lon);
      const highway = tags.highway || "road";
      const priority = /^I[- ]?\d/i.test(name) || /interstate/i.test(tags.name || "") ? 0
        : /motorway/.test(highway) ? 1
          : /trunk/.test(highway) ? 2 : 3;
      const previous = roadsByName.get(key);
      if (!previous || distance < previous.distance) {
        roadsByName.set(key, {
          name,
          distance,
          priority,
          detail: `${highway === "motorway" || highway === "motorway_link" ? "Interstate / motorway" : highway === "trunk" || highway === "trunk_link" ? "Major highway" : "Primary roadway"} · ${distance.toFixed(1)} mi away`,
        });
      }
    }

    const roads = [...roadsByName.values()]
      .sort((a, b) => a.priority - b.priority || a.distance - b.distance)
      .slice(0, 6);
    if (roads.length) {
      renderRoadCards(roads, "OpenStreetMap road data");
      return;
    }
    throw new Error("No major roads returned for this location.");
  } catch {
    if (requestId !== state.roadRequest) return;
    const roads = fallbackRoads();
    if (roads.length) {
      renderRoadCards(roads, "Local major-road directory · live conditions linked below");
    } else {
      $("roadStatus").textContent = "Nearby road data is currently unavailable.";
      $("driveRoads").innerHTML = '<span class="muted">Check the official state 511 reports for current road conditions.</span>';
    }
  }
}

async function loadOpenMeteo(lat, lon) {
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.searchParams.set("latitude", lat);
  url.searchParams.set("longitude", lon);
  url.searchParams.set("hourly", "temperature_2m,relative_humidity_2m,apparent_temperature,precipitation_probability,weather_code,wind_speed_10m,wind_direction_10m");
  url.searchParams.set("daily", "temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code");
  url.searchParams.set("temperature_unit", "fahrenheit");
  url.searchParams.set("wind_speed_unit", "mph");
  url.searchParams.set("timezone", "auto");
  url.searchParams.set("forecast_days", "7");

  const data = await fetchJson(url.toString());
  if (!data.hourly?.time?.length || !data.daily?.time?.length) {
    throw new Error("Open-Meteo returned incomplete forecast data");
  }

  const hourlyPeriods = data.hourly.time.map((time, index) => ({
    startTime: new Date(time).toISOString(),
    temperature: data.hourly.temperature_2m[index],
    temperatureUnit: "F",
    relativeHumidity: { value: data.hourly.relative_humidity_2m[index] },
    probabilityOfPrecipitation: { value: data.hourly.precipitation_probability[index] },
    shortForecast: openMeteoDescription(data.hourly.weather_code[index]),
    windSpeed: `${Math.round(data.hourly.wind_speed_10m[index] || 0)} mph`,
    windDirection: ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][Math.round((data.hourly.wind_direction_10m[index] || 0) / 45) % 8],
  }));

  const forecastPeriods = [];
  data.daily.time.forEach((time, index) => {
    const day = new Date(`${time}T12:00:00`);
    const code = data.daily.weather_code[index];
    forecastPeriods.push({
      startTime: day.toISOString(),
      isDaytime: true,
      temperature: data.daily.temperature_2m_max[index],
      temperatureUnit: "F",
      shortForecast: openMeteoDescription(code),
      probabilityOfPrecipitation: { value: data.daily.precipitation_probability_max[index] },
    });
    forecastPeriods.push({
      startTime: new Date(day.getTime() + 12 * 60 * 60 * 1000).toISOString(),
      isDaytime: false,
      temperature: data.daily.temperature_2m_min[index],
      temperatureUnit: "F",
      shortForecast: code === 0 ? "Clear" : openMeteoDescription(code),
    });
  });

  return {
    forecast: { properties: { periods: forecastPeriods } },
    hourly: { properties: { periods: hourlyPeriods } },
  };
}

async function loadWeather(lat, lon, placeName) {
  state.lat = lat;
  state.lon = lon;
  state.placeName = placeName;
  state.stateCode = inferStateCode(placeName);
  state.activeAlerts = [];
  updateRoadReportLink();
  loadNearbyRoads();
  loadCityPhoto(placeName);
  $("status").className = "status";
  $("status").textContent = state.source === "nws"
    ? "Updating from the National Weather Service…"
    : state.source === "open-meteo"
      ? "Updating from Open-Meteo…"
      : "Loading realistic weather preview…";
  $("search").disabled = true;
  $("loc").disabled = true;

  try {
    if (state.source === "open-meteo") {
      const openMeteo = await loadOpenMeteo(lat, lon);
      state.forecast = openMeteo.forecast;
      state.hourly = openMeteo.hourly;
      state.preview = false;
      state.selectedDay = undefined;
      render();
      await loadAlerts(lat, lon);
      const updated = new Date();
      $("status").textContent = `Updated ${updated.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })} · Open-Meteo`;
    } else if (state.source === "preview") {
      const fallback = createRealisticFallback(lat, lon, placeName);
      state.forecast = fallback.forecast;
      state.hourly = fallback.hourly;
      state.preview = true;
      state.selectedDay = undefined;
      render();
      $("alerts").innerHTML = '<span class="muted">Preview only — no live alert data.</span>';
      $("status").textContent = "Realistic weather preview";
    } else {
      const points = await fetchJson(`https://api.weather.gov/points/${lat.toFixed(4)},${lon.toFixed(4)}`);
      const forecastUrl = points.properties.forecast;
      const hourlyUrl = points.properties.forecastHourly;
      const [forecast, hourly] = await Promise.all([fetchJson(forecastUrl), fetchJson(hourlyUrl)]);
      state.forecast = forecast;
      state.hourly = hourly;
      state.preview = false;
      state.selectedDay = undefined;
      render();
      await loadAlerts(lat, lon);
      const updated = new Date();
      $("status").textContent = `Updated ${updated.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })} · NWS / NOAA`;
    }
  } catch (error) {
    const fallback = createRealisticFallback(lat, lon, placeName);
    state.forecast = fallback.forecast;
    state.hourly = fallback.hourly;
    state.preview = true;
    state.selectedDay = undefined;
    render();
    $("alerts").innerHTML = state.source === "nws"
      ? '<span class="muted">Live NWS alerts unavailable — realistic preview alerts are not displayed.</span>'
      : '<span class="muted">Selected weather source unavailable — realistic preview displayed.</span>';
    $("status").className = "status";
    $("status").textContent = state.source === "nws"
      ? "Realistic preview · Live NWS unavailable"
      : "Realistic preview · Selected source unavailable";
  } finally {
    $("search").disabled = false;
    $("loc").disabled = false;
  }
}

async function searchPlace() {
  const query = $("place").value.trim();
  if (!query) return;
  $("status").textContent = "Searching for location…";
  try {
    const location = await geocode(query);
    await loadWeather(location.lat, location.lon, location.name);
  } catch (error) {
    $("status").className = "status error";
    $("status").textContent = error.message;
  }
}

$("search").addEventListener("click", searchPlace);
$("place").addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    event.preventDefault();
    if (activeSuggestion >= 0 && suggestions[activeSuggestion]) {
      selectSuggestion(activeSuggestion);
    } else {
      closeSuggestions();
      searchPlace();
    }
  }
  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    event.preventDefault();
    if (!suggestions.length) return;
    const direction = event.key === "ArrowDown" ? 1 : -1;
    activeSuggestion = (activeSuggestion + direction + suggestions.length) % suggestions.length;
    const menu = $("suggestions");
    menu.querySelectorAll("[role=option]").forEach((option, index) => {
      option.classList.toggle("active", index === activeSuggestion);
      option.setAttribute("aria-selected", index === activeSuggestion ? "true" : "false");
    });
    menu.querySelector(`[data-index="${activeSuggestion}"]`)?.scrollIntoView({ block: "nearest" });
  }
  if (event.key === "Escape") closeSuggestions();
});

$("place").addEventListener("input", () => {
  clearTimeout(suggestionTimer);
  const query = $("place").value.trim();
  suggestionTimer = setTimeout(() => searchSuggestions(query), 250);
});

document.addEventListener("click", (event) => {
  if (!event.target.closest(".search-wrap")) closeSuggestions();
});

$("loc").addEventListener("click", () => {
  if (!navigator.geolocation) {
    $("status").className = "status error";
    $("status").textContent = "Geolocation is not supported by this browser.";
    return;
  }
  $("status").textContent = "Getting your location…";
  navigator.geolocation.getCurrentPosition(async (position) => {
    const lat = position.coords.latitude;
    const lon = position.coords.longitude;
    const placeName = await reverseGeocode(lat, lon);
    $("place").value = placeName;
    await loadWeather(lat, lon, placeName);
  }, () => {
    $("status").className = "status error";
    $("status").textContent = "Location permission was denied.";
  });
});

$("units").addEventListener("click", () => {
  state.unit = state.unit === "F" ? "C" : "F";
  $("units").textContent = `°${state.unit}`;
  render();
});

document.querySelectorAll("[data-source]").forEach((button) => {
  button.addEventListener("click", () => {
    state.source = button.dataset.source;
    document.querySelectorAll("[data-source]").forEach((sourceButton) => {
      sourceButton.classList.toggle("active", sourceButton === button);
    });
    if (state.lat != null && state.lon != null) {
      loadWeather(state.lat, state.lon, state.placeName);
    }
  });
});

window.addEventListener("load", () => {
  searchPlace();
  updateWeatherMeta();
  window.setInterval(updateWeatherMeta, 30 * 1000);
  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  }
});

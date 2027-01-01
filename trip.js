const statusElement = document.getElementById("status");
const form = document.getElementById("tripForm");
const planButton = document.getElementById("planButton");

let map = null;
if (window.L) {
  map = L.map("map").setView([39.7392, -104.9903], 8);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  }).addTo(map);
} else {
  document.getElementById("mapFallback").hidden = false;
}

let routeLayer = null;
let markers = [];
let stopMarkers = [];
let currentStops = [];
let currentRouteMeters = 0;
let fuelPlan = [];
let lastReverseLookup = 0;

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;",
  })[char]);
}

async function fetchJson(url, options = {}) {
  const { timeoutMs = 20000, ...fetchOptions } = options;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      ...fetchOptions,
      headers: { Accept: "application/json", ...(fetchOptions.headers || {}) },
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`Service returned ${response.status}`);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

async function geocode(query) {
  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("q", query);
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("limit", "1");
  url.searchParams.set("countrycodes", "us");
  const results = await fetchJson(url);
  const found = results[0];
  if (!found) throw new Error(`Could not find “${query}”. Try a US city, address, or ZIP code.`);
  return {
    lat: Number(found.lat),
    lon: Number(found.lon),
    name: found.display_name.split(",").slice(0, 3).join(","),
  };
}

function formatDuration(seconds) {
  const minutes = Math.round(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return hours ? `${hours} hr ${rest} min` : `${minutes} min`;
}

function distanceMiles(meters) {
  return `${(meters / 1609.344).toFixed(1)} mi`;
}

function haversineMeters(a, b) {
  const radians = (value) => value * Math.PI / 180;
  const dLat = radians(b[1] - a[1]);
  const dLon = radians(b[0] - a[0]);
  const term = Math.sin(dLat / 2) ** 2
    + Math.cos(radians(a[1])) * Math.cos(radians(b[1])) * Math.sin(dLon / 2) ** 2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(term), Math.sqrt(1 - term));
}

function measureRoutePosition(point, coordinates) {
  let minimum = Infinity;
  let cumulativeMeters = 0;
  let closestProgress = 0;
  for (let i = 0; i < coordinates.length; i++) {
    if (i > 0) cumulativeMeters += haversineMeters(coordinates[i - 1], coordinates[i]);
    const distance = haversineMeters(point, coordinates[i]);
    if (distance < minimum) {
      minimum = distance;
      closestProgress = cumulativeMeters;
    }
  }
  return { distance: minimum, progressMeters: closestProgress };
}

function sampleRoute(coordinates, maxSamples = 8) {
  const count = Math.min(maxSamples, coordinates.length);
  const samples = [];
  for (let i = 0; i < count; i++) {
    samples.push(coordinates[Math.round(i * (coordinates.length - 1) / Math.max(1, count - 1))]);
  }
  return samples;
}

async function findStops(coordinates) {
  const points = sampleRoute(coordinates, 80);
  const facilityQueries = points.map(([lon, lat]) =>
    `nwr(around:6000,${lat},${lon})["amenity"~"^(fuel|toilets)$"];nwr(around:6000,${lat},${lon})["highway"~"^(rest_area|services|layby)$"];nwr(around:6000,${lat},${lon})["amenity"="parking"]["hgv"~"^(yes|designated|permissive)$"];nwr(around:6000,${lat},${lon})["amenity"="parking"]["access:hgv"~"^(yes|designated|permissive)$"];nwr(around:6000,${lat},${lon})["amenity"="parking"]["parking"="truck"];`
  ).join("");
  const localityQueries = points.map(([lon, lat]) =>
    `node(around:12000,${lat},${lon})["place"~"^(city|town|village|suburb)$"];`
  ).join("");
  const query = `[out:json][timeout:40];(${facilityQueries});out center tags 800;(${localityQueries});out center tags 500;`;
  const endpoints = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
    "https://overpass.private.coffee/api/interpreter",
  ];
  let data;
  let lastError;
  for (const endpoint of endpoints) {
    try {
      data = await fetchJson(endpoint, {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
        body: `data=${encodeURIComponent(query)}`,
        timeoutMs: 30000,
      });
      break;
    } catch (error) {
      lastError = error;
    }
  }
  if (!data) throw lastError || new Error("OpenStreetMap stop search failed.");
  const byId = new Map();
  const localities = new Map();
  const elements = data.elements || [];
  for (const element of elements) {
    const lat = element.lat ?? element.center?.lat;
    const lon = element.lon ?? element.center?.lon;
    const tags = element.tags || {};
    if (lat != null && lon != null && tags.place && tags.name) {
      localities.set(`${element.type}-${element.id}`, {
        name: tags.name,
        state: tags["addr:state"] || "",
        lat,
        lon,
      });
    }
  }
  for (const element of elements) {
    const lat = element.lat ?? element.center?.lat;
    const lon = element.lon ?? element.center?.lon;
    if (lat == null || lon == null) continue;
    const tags = element.tags || {};
    if (tags.place && tags.name) continue;
    const coordinate = [lon, lat];
    const routePosition = measureRoutePosition(coordinate, coordinates);
    if (routePosition.distance > 5500) continue;
    const isFuel = tags.amenity === "fuel";
    const isRestroom = tags.amenity === "toilets";
    const isRest = tags.highway === "rest_area" || tags.highway === "services";
    const isTruck = tags.highway === "layby"
      || (tags.amenity === "parking" && (
        ["yes", "designated", "permissive"].includes(tags.hgv)
        || ["yes", "designated", "permissive"].includes(tags["access:hgv"])
        || tags.parking === "truck"
      ));
    if (!isFuel && !isRestroom && !isRest && !isTruck) continue;
    const category = isFuel ? "fuel" : isRestroom ? "restroom" : isRest ? "rest" : "truck";
    const id = `${category}-${element.type}-${element.id}`;
    const addressCity = tags["addr:city"] || tags["addr:town"] || tags["addr:village"] || tags["addr:suburb"];
    const nearestLocality = [...localities.values()]
      .map((locality) => ({ ...locality, distance: haversineMeters(coordinate, [locality.lon, locality.lat]) }))
      .sort((a, b) => a.distance - b.distance)[0];
    const nearCity = addressCity
      || (nearestLocality && nearestLocality.distance <= 50000
        ? [nearestLocality.name, nearestLocality.state].filter(Boolean).join(", ")
        : "City not mapped");
    const facilityType = isFuel ? "Gas station"
      : isRestroom ? "Public restroom"
        : isRest ? (tags.highway === "services" ? "Service area" : "Rest area")
          : tags.highway === "layby" ? "Truck pull-off / lay-by" : "Truck parking";
    byId.set(id, {
      id,
      lat,
      lon,
      name: tags.name || facilityType,
      facilityType,
      nearCity,
      category,
      distance: routePosition.distance,
      progressMeters: routePosition.progressMeters,
      brand: tags.brand || tags.operator || tags.network || "",
    });
  }
  return [...byId.values()].sort((a, b) => a.distance - b.distance);
}

function addStopMarker(stop, recommended = false) {
  if (!map || !window.L) return;
  const markerStyle = {
    fuel: { color: "#e5aa3d", label: "⛽" },
    restroom: { color: "#b58bea", label: "WC" },
    rest: { color: "#6eafe8", label: "R" },
    truck: { color: "#74c3a2", label: "P" },
  }[stop.category];
  const icon = L.divIcon({
    className: "",
    html: `<span style="display:grid;place-items:center;width:28px;height:28px;border:2px solid ${recommended ? "#a8e1b5" : "white"};border-radius:50%;background:${recommended ? "#386347" : markerStyle.color};color:#111;font-weight:800;font-size:${stop.category === "restroom" ? "9px" : "14px"};box-shadow:0 1px 5px #000">${markerStyle.label}</span>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  });
  const marker = L.marker([stop.lat, stop.lon], { icon }).addTo(map);
  marker.bindPopup(`<strong>${escapeHtml(stop.name)}</strong>${stop.brand ? `<br>${escapeHtml(stop.brand)}` : ""}<br>${distanceMiles(stop.distance)} from route${recommended ? "<br><strong>Suggested fuel stop</strong>" : ""}`);
  markers.push(marker);
  stopMarkers.push(marker);
}

function endpointIcon(kind, label) {
  return L.divIcon({
    className: "",
    html: `<div class="trip-pin ${kind}"><span>${label}</span></div>`,
    iconSize: [34, 40],
    iconAnchor: [17, 35],
    popupAnchor: [0, -32],
  });
}

function refreshStopMarkers() {
  if (!map) return;
  stopMarkers.forEach((marker) => map.removeLayer(marker));
  const old = new Set(stopMarkers);
  markers = markers.filter((marker) => !old.has(marker));
  stopMarkers = [];
  const recommendedIds = new Set(fuelPlan.map((item) => item.station.id));
  currentStops.forEach((stop) => addStopMarker(stop, recommendedIds.has(stop.id)));
}

function renderStopList(elementId, stops, category) {
  const list = document.getElementById(elementId);
  const categories = Array.isArray(category) ? category : [category];
  const matches = stops
    .filter((stop) => categories.includes(stop.category))
    .sort((a, b) => (a.progressMeters ?? Infinity) - (b.progressMeters ?? Infinity))
    .slice(0, 24);
  if (!matches.length) {
    list.innerHTML = '<span class="muted">No mapped stops found near this route.</span>';
    return;
  }
  list.innerHTML = matches.map((stop) => `
    <div class="stop">
      <strong>${escapeHtml(stop.name)}</strong>${categories.includes("fuel") && fuelPlan.some((item) => item.station.id === stop.id) ? ' <strong style="color:#a8e1b5">· Suggested stop</strong>' : ""}
      <small>${escapeHtml(stop.facilityType || "Facility")} · Near ${escapeHtml(stop.nearCity || "city not mapped")}</small>
      ${stop.brand ? `<small>${escapeHtml(stop.brand)}</small>` : ""}
      <small>${distanceMiles(stop.progressMeters || 0)} from origin · ${distanceMiles(stop.distance)} from route</small>
    </div>`).join("");
}

function weatherLabel(code) {
    if (code === 0) return "Clear";
    if ([1, 2].includes(code)) return "Mostly clear";
    if (code === 3) return "Cloudy";
    if ([45, 48].includes(code)) return "Fog";
    if ([51, 53, 55, 56, 57].includes(code)) return "Drizzle";
    if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return "Rain";
    if ([71, 73, 75, 77, 85, 86].includes(code)) return "Snow";
    if ([95, 96, 99].includes(code)) return "Thunderstorms";
    return "Forecast";
}

async function reverseGeocode(lat, lon) {
    const wait = Math.max(0, 1100 - (Date.now() - lastReverseLookup));
    if (wait) await new Promise((resolve) => setTimeout(resolve, wait));
    lastReverseLookup = Date.now();
    const url = new URL("https://nominatim.openstreetmap.org/reverse");
    url.searchParams.set("lat", lat);
    url.searchParams.set("lon", lon);
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("zoom", "10");
    const result = await fetchJson(url);
    const address = result.address || {};
    const town = address.city || address.town || address.village || address.municipality || address.suburb;
    const region = address.state_code || address.state || "";
    return town ? [town, region].filter(Boolean).join(", ") : result.display_name?.split(",").slice(0, 2).join(",") || "Town near route";
}

async function fetchPointWeather(location) {
    const url = new URL("https://api.open-meteo.com/v1/forecast");
    url.searchParams.set("latitude", location.lat);
    url.searchParams.set("longitude", location.lon);
    url.searchParams.set("current", "temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m");
    url.searchParams.set("hourly", "temperature_2m,precipitation_probability,weather_code,wind_speed_10m");
    url.searchParams.set("forecast_hours", "12");
    url.searchParams.set("temperature_unit", "fahrenheit");
    url.searchParams.set("wind_speed_unit", "mph");
    url.searchParams.set("timezone", "auto");
    return fetchJson(url);
}

async function loadRouteWeather(origin, destination, coordinates, durationSeconds) {
    const weatherFractions = durationSeconds > 6 * 60 * 60 ? [0.25, 0.5, 0.75] : [0.5];
    const intermediateCoords = weatherFractions.map((fraction) =>
      coordinates[Math.round((coordinates.length - 1) * fraction)]
    );
    const locations = [
      { name: origin.name, label: "Starting address", lat: origin.lat, lon: origin.lon },
      ...intermediateCoords.map(([lon, lat], index) => ({ name: `Town near route ${index + 1}`, label: "Nearby town", lat, lon })),
      { name: destination.name, label: "Destination address", lat: destination.lat, lon: destination.lon },
    ];

    for (const location of locations.slice(1, -1)) {
      try {
        location.name = await reverseGeocode(location.lat, location.lon);
      } catch {
        location.name = `Nearby route point (${location.lat.toFixed(2)}, ${location.lon.toFixed(2)})`;
      }
    }

    const weatherResults = await Promise.allSettled(locations.map(fetchPointWeather));
    const valid = [];
    weatherResults.forEach((result, index) => {
      if (result.status === "fulfilled" && result.value.current) valid.push({ location: locations[index], data: result.value });
    });

    const weatherContainer = document.getElementById("routeWeather");
    if (!valid.length) {
      weatherContainer.innerHTML = "";
      document.getElementById("weatherStatus").textContent = "Forecast data for route locations is unavailable right now.";
      return;
    }

    weatherContainer.innerHTML = valid.map(({ location, data }) => {
      const current = data.current;
      const times = data.hourly?.time || [];
      const forecast = [];
      for (let i = 0; i < times.length && forecast.length < 3; i += 3) {
        forecast.push(`<div class="weather-period"><span>${escapeHtml(times[i].slice(11, 16))}</span><span>${Math.round(data.hourly.temperature_2m[i])}°F · ${escapeHtml(weatherLabel(data.hourly.weather_code[i]))} · ${Math.round(data.hourly.precipitation_probability[i] || 0)}% rain</span></div>`);
      }
      return `<article class="weather-card">
        <h3>${escapeHtml(location.name)}</h3>
        <div class="weather-origin">${escapeHtml(location.label)} · Open-Meteo forecast</div>
        <div><strong>${Math.round(current.temperature_2m)}°F</strong> · ${escapeHtml(weatherLabel(current.weather_code))}</div>
        <div class="weather-period"><span>Wind</span><span>${Math.round(current.wind_speed_10m)} mph</span></div>
        <div class="weather-period"><span>Feels like</span><span>${Math.round(current.apparent_temperature)}°F</span></div>
        ${forecast.join("")}
      </article>`;
    }).join("");
    const pointCount = weatherFractions.length;
    document.getElementById("weatherStatus").textContent = `${pointCount} nearby route ${pointCount === 1 ? "town" : "towns"} plus forecasts for the entered start and destination · Open-Meteo · updated ${new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`;

    valid.slice(1, -1).forEach(({ location }) => {
      if (!map) return;
      const marker = L.circleMarker([location.lat, location.lon], {
        radius: 7,
        color: "#b8e4de",
        fillColor: "#287d70",
        fillOpacity: 0.95,
        weight: 2,
      }).addTo(map);
      marker.bindPopup(`<strong>${escapeHtml(location.name)}</strong><br>Weather forecast point near route`);
      markers.push(marker);
    });
}

function calculateFuelPlan() {
  const mpg = Number(document.getElementById("vehicleMpg").value);
  const tankGallons = Number(document.getElementById("tankGallons").value);
  const element = document.getElementById("fuelPlan");
  if (!Number.isFinite(mpg) || !Number.isFinite(tankGallons) || mpg <= 0 || tankGallons <= 0) {
    element.innerHTML = '<span class="muted">Enter a valid MPG and tank size to estimate stops.</span>';
    fuelPlan = [];
    return;
  }
  if (!currentRouteMeters) {
    element.innerHTML = '<span class="muted">Plan a route to estimate fuel stops.</span>';
    fuelPlan = [];
    return;
  }

  const safeRangeMiles = mpg * tankGallons * 0.9;
  const safeRangeMeters = safeRangeMiles * 1609.344;
  const selected = [];
  let currentProgress = 0;
  let guard = 0;
  let rangeGap = false;
  const fuelStations = currentStops
    .filter((stop) => stop.category === "fuel")
    .sort((a, b) => a.progressMeters - b.progressMeters);
  while (currentRouteMeters - currentProgress > safeRangeMeters && guard++ < 25) {
    const limit = currentProgress + safeRangeMeters;
    const reachable = fuelStations.filter((station) =>
      station.progressMeters > currentProgress + 800 && station.progressMeters <= limit
    );
    const station = reachable[reachable.length - 1];
    if (!station) {
      rangeGap = true;
      break;
    }
    selected.push({ station, warning: false });
    currentProgress = station.progressMeters;
  }
  fuelPlan = selected;

  const rangeLabel = `${safeRangeMiles.toFixed(0)} mi estimated safe range`;
  if (currentRouteMeters <= safeRangeMeters) {
    element.innerHTML = `<div class="fuel-plan-item"><strong>No fuel stop estimated.</strong> The trip is within the estimated ${rangeLabel} with a 10% reserve.</div>`;
  } else if (selected.length) {
    element.innerHTML = `<div class="fuel-plan-item"><strong>${selected.length} suggested fuel ${selected.length === 1 ? "stop" : "stops"}.</strong> ${rangeLabel} per tank.</div>`
      + selected.map((item, index) => `<div class="fuel-plan-item"><strong>Stop ${index + 1} · ${escapeHtml(item.station.name)}</strong><br>${distanceMiles(item.station.progressMeters)} from start${item.station.brand ? ` · ${escapeHtml(item.station.brand)}` : ""}</div>`).join("")
      + (rangeGap ? '<div class="fuel-plan-item"><strong>Coverage gap:</strong> Public map data did not show a station within range for a later leg. Verify stops and fuel availability before departure.</div>' : "");
  } else {
    element.innerHTML = `<div class="fuel-plan-item"><strong>No mapped station found within the estimated range.</strong> ${rangeLabel}. Review fuel availability before leaving.</div>`;
  }

  renderStopList("gasStops", currentStops, "fuel");
}

async function planTrip(event) {
  event.preventDefault();
  planButton.disabled = true;
  statusElement.className = "status";
  statusElement.textContent = "Finding locations and calculating your route…";
  currentRouteMeters = 0;
  currentStops = [];
  fuelPlan = [];
  if (map) {
    if (routeLayer) map.removeLayer(routeLayer);
    markers.forEach((marker) => map.removeLayer(marker));
  }
  markers = [];
  stopMarkers = [];
  routeLayer = null;
  document.getElementById("driveTime").textContent = "—";
  document.getElementById("distance").textContent = "—";
  document.getElementById("routeName").textContent = "—";
  document.getElementById("gasStops").innerHTML = "";
  document.getElementById("restStops").innerHTML = "";
  document.getElementById("truckStops").innerHTML = "";
  document.getElementById("stopStatus").textContent = "Searching public OpenStreetMap listings for fuel, restrooms, rest areas, and truck parking…";
  document.getElementById("fuelPlan").innerHTML = '<span class="muted">Calculating fuel range…</span>';
  document.getElementById("routeWeather").innerHTML = "";
  document.getElementById("weatherStatus").textContent = "Finding forecasts along your route…";
  try {
    const originQuery = document.getElementById("origin").value.trim();
    const destinationQuery = document.getElementById("destination").value.trim();
    const [origin, destination] = await Promise.all([geocode(originQuery), geocode(destinationQuery)]);
    const routeUrl = `https://router.project-osrm.org/route/v1/driving/${origin.lon},${origin.lat};${destination.lon},${destination.lat}?overview=full&geometries=geojson&steps=true`;
    const routeData = await fetchJson(routeUrl);
    const route = routeData.routes?.[0];
    if (!route) throw new Error("No driving route was found for those locations.");

    currentRouteMeters = route.distance;

    const coordinates = route.geometry.coordinates;
    if (map && window.L) {
      routeLayer = L.layerGroup([
        L.geoJSON(route.geometry, {
          style: { color: "#100b0d", weight: 12, opacity: 0.95 },
        }),
        L.geoJSON(route.geometry, {
          style: { color: "#c33b4b", weight: 6, opacity: 1 },
        }),
      ]).addTo(map);
      const start = L.marker([origin.lat, origin.lon], { icon: endpointIcon("start", "A") })
        .bindPopup(`<strong>START</strong><br>${escapeHtml(origin.name)}`).addTo(map);
      const end = L.marker([destination.lat, destination.lon], { icon: endpointIcon("end", "B") })
        .bindPopup(`<strong>DESTINATION</strong><br>${escapeHtml(destination.name)}`).addTo(map);
      markers.push(start, end);
      map.fitBounds(L.geoJSON(route.geometry).getBounds(), { padding: [35, 35] });
    } else {
      const routeLink = document.getElementById("openMapLink");
      routeLink.href = `https://www.openstreetmap.org/directions?engine=fossgis_osrm_car&route=${origin.lat},${origin.lon};${destination.lat},${destination.lon}`;
      document.getElementById("mapFallback").hidden = false;
    }

    document.getElementById("driveTime").textContent = formatDuration(route.duration);
    document.getElementById("distance").textContent = distanceMiles(route.distance);
    const roadNames = [...new Set((route.legs || []).flatMap((leg) =>
      (leg.steps || []).map((step) => [step.ref, step.name].filter(Boolean).join(" "))
    ).filter(Boolean))].slice(0, 3);
    document.getElementById("routeName").textContent = roadNames.join(" · ") || "Suggested route";
    const tripDescription = `${origin.name} to ${destination.name} ${roadNames.join(" ")}`;
    const mapsSearch = (facility) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${facility} along ${tripDescription}`)}`;
    document.getElementById("gasSearch").href = mapsSearch("gas stations");
    document.getElementById("restSearch").href = mapsSearch("rest areas and public restrooms");
    document.getElementById("truckSearch").href = mapsSearch("truck stops and truck parking");
    statusElement.textContent = `Route: ${origin.name} to ${destination.name}`;

    try {
      const stops = await findStops(coordinates);
      currentStops = stops;
      calculateFuelPlan();
      renderStopList("restStops", stops, ["restroom", "rest"]);
      renderStopList("truckStops", stops, "truck");
      refreshStopMarkers();
      const fuelCount = stops.filter((stop) => stop.category === "fuel").length;
      const restCount = stops.filter((stop) => ["rest", "restroom"].includes(stop.category)).length;
      const truckCount = stops.filter((stop) => stop.category === "truck").length;
      document.getElementById("stopStatus").textContent = `OpenStreetMap public listings: ${fuelCount} fuel · ${restCount} restroom/rest area · ${truckCount} truck pull-off/parking`;
      statusElement.textContent += ` · ${stops.length} nearby stops mapped`;
    } catch (error) {
      currentStops = [];
      fuelPlan = [];
      calculateFuelPlan();
      document.getElementById("gasStops").innerHTML = '<span class="muted">Fuel stop data is temporarily unavailable.</span>';
      document.getElementById("restStops").innerHTML = '<span class="muted">Rest-area data is temporarily unavailable.</span>';
      document.getElementById("truckStops").innerHTML = '<span class="muted">Truck pull-off data is temporarily unavailable.</span>';
      document.getElementById("stopStatus").textContent = `Could not load public map facility data: ${error.message}. Check connectivity and retry; the app does not invent stop locations.`;
      statusElement.textContent += " · Stop search unavailable";
    }
    try {
      await loadRouteWeather(origin, destination, coordinates, route.duration);
    } catch {
      document.getElementById("routeWeather").innerHTML = "";
      document.getElementById("weatherStatus").textContent = "Weather forecasts along this route are temporarily unavailable.";
    }
  } catch (error) {
    statusElement.className = "status error";
    statusElement.textContent = error.message || "Unable to plan this trip right now.";
  } finally {
    planButton.disabled = false;
  }
}

form.addEventListener("submit", planTrip);
document.getElementById("vehicleMpg").addEventListener("input", () => {
  calculateFuelPlan();
  refreshStopMarkers();
});
document.getElementById("tankGallons").addEventListener("input", () => {
  calculateFuelPlan();
  refreshStopMarkers();
});

if (!window.L) {
  statusElement.className = "status error";
  statusElement.textContent = "The map library did not load. Check your internet connection and reload.";
}

# Falcon Weather — iPhone installable web app

Permanent URL: https://shaffedog.github.io/falcon-weather/

Denver, Colorado is the default location. Forecasts, hourly forecasts, observations and active alerts are retrieved from the official National Weather Service API (`api.weather.gov`). If NWS forecasts are unavailable, the app uses Open-Meteo's best-match forecast model as a weather-only fallback. City search uses Open-Meteo's geocoding endpoint.

## Install on iPhone
1. Put these files on an HTTPS static host (for example GitHub Pages, Netlify, or another static web host). Service workers and Add to Home Screen require HTTPS (localhost is the development exception).
2. Open the hosted URL in Safari on the iPhone.
3. Tap Share → Add to Home Screen → Add.

## Notes
- The package is a Progressive Web App (PWA), not a signed native iOS app. It installs from Safari and opens in a standalone app-like window.
- NWS API requests need internet access. The app caches its shell, not live weather.
- The alternate forecast is also an external service and needs internet access. NWS alerts are not available while using the alternate forecast; check weather.gov for official warnings.
- Clothing and vehicle tips are general guidance derived from forecast conditions, not live road or traffic reports. Check local DOT/511 reports before traveling.
- The interstate panel identifies nearby roads using OpenStreetMap and links to the FHWA State DOT/511 directory for official road conditions and reported travel times where available. DOT/511 systems vary by state; the app does not fabricate times or display those state reports inline.
- The outdoor weather window uses forecast hourly temperature, precipitation, wind, and daylight to suggest a favorable 2–3 hour period. It is guidance, not a guarantee; each daily forecast also shows its suggested window when hourly data is available.
- Plan Your Trip uses Open-Meteo geocoding/forecasts, OSRM route estimates, and OpenStreetMap amenities. Route times do not include live traffic; mapped fuel, restroom, and rest-area details may be incomplete. The map displays route geometry and mapped stops and credits OpenStreetMap contributors.
- NWS API responses may be delayed or unavailable during service interruptions. Observation data is the latest available nearby station observation; if unavailable, the current panel falls back to the latest forecast period.
- This is a general-purpose informational app, not an emergency alerting service. Always verify critical warnings at weather.gov and follow local authorities.

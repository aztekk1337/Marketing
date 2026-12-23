const CACHE_TTL_MS = 10 * 60 * 1000;
const FETCH_TIMEOUT_MS = 2500;
const FALLBACK_LAT = 39.8283;
const FALLBACK_LON = -98.5795;
const weatherCache = new Map();

const SNOW_CODES = new Set([71, 73, 75, 77, 85, 86]);
const RAIN_CODES = new Set([
  51, 52, 53, 54, 55, 56, 57, 61, 62, 63, 64, 65, 66, 67,
  80, 81, 82, 95, 96, 97, 98, 99
]);
const STORM_CODES = new Set([95, 96, 97, 98, 99]);
const CLOUDY_CODES = new Set([2, 3, 45, 48]);
const MISTY_CODES = new Set([45, 48]);

export function resetAtmosphereCache() {
  weatherCache.clear();
}

export function classifyHoliday(date = new Date()) {
  const month = date.getMonth() + 1;
  const day = date.getDate();
  if (month === 12 && day >= 1 && day <= 26) return { holiday: 'christmas', holiday_label: 'Holiday' };
  if ((month === 12 && day >= 27) || (month === 1 && day <= 2)) return { holiday: 'newyear', holiday_label: 'New Year' };
  if (month === 2 && day >= 10 && day <= 15) return { holiday: 'valentine', holiday_label: 'Valentine' };
  if (month === 7 && day >= 1 && day <= 5) return { holiday: 'july4', holiday_label: 'July 4th' };
  if (month === 10 && day >= 15 && day <= 31) return { holiday: 'halloween', holiday_label: 'Halloween' };
  return { holiday: 'seasonal', holiday_label: 'Seasonal' };
}

export function classifyWeather(code, tempF, snowfall, rain) {
  const weatherCode = Number(code);
  const temp = Number(tempF);
  const snow = Number(snowfall);
  const precip = Number(rain);
  const snowing = SNOW_CODES.has(weatherCode) || (Number.isFinite(snow) && snow > 0);
  const freezing = Number.isFinite(temp) && temp <= 34;
  if (snowing || freezing) {
    return { weather: 'snow', condition: snowing ? 'Snow' : 'Freezing' };
  }
  if (RAIN_CODES.has(weatherCode) || (Number.isFinite(precip) && precip > 0)) {
    return { weather: 'rain', condition: STORM_CODES.has(weatherCode) ? 'Storm' : 'Rain' };
  }
  if (CLOUDY_CODES.has(weatherCode)) {
    return { weather: 'cloudy', condition: MISTY_CODES.has(weatherCode) ? 'Misty' : 'Cloudy' };
  }
  return { weather: 'clear', condition: 'Clear' };
}

function finiteCoord(value, min, max) {
  const n = Number(value);
  return Number.isFinite(n) && n >= min && n <= max ? n : null;
}

function roundCoord(value) {
  return Math.round(value * 100) / 100;
}

export function visitorLocation(request) {
  const cf = request?.cf;
  const lat = finiteCoord(cf?.latitude, -90, 90);
  const lon = finiteCoord(cf?.longitude, -180, 180);
  const city = typeof cf?.city === 'string' ? cf.city.trim().slice(0, 80) : '';
  if (lat !== null && lon !== null) return { lat, lon, city };
  return { lat: FALLBACK_LAT, lon: FALLBACK_LON, city: '' };
}

function fallbackPayload(holiday, city = '') {
  return {
    holiday: holiday.holiday,
    holiday_label: holiday.holiday_label,
    weather: 'clear',
    condition: 'Clear',
    temp_f: null,
    city,
    is_day: true
  };
}

function cacheKey(lat, lon) {
  return roundCoord(lat) + ',' + roundCoord(lon);
}

async function fetchOpenMeteo(lat, lon, fetcher) {
  const key = cacheKey(lat, lon);
  const hit = weatherCache.get(key);
  if (hit && hit.expires > Date.now()) return hit.data;
  const url = 'https://api.open-meteo.com/v1/forecast?latitude=' + encodeURIComponent(String(lat)) +
    '&longitude=' + encodeURIComponent(String(lon)) +
    '&current=temperature_2m,weather_code,is_day,snowfall,rain&temperature_unit=fahrenheit';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetcher(url, {
      headers: { Accept: 'application/json' },
      redirect: 'manual',
      signal: controller.signal
    });
    if (!res.ok) throw Error('weather unavailable');
    const body = await res.json();
    const current = body?.current;
    if (!current || typeof current !== 'object') throw Error('weather unavailable');
    const data = {
      temp_f: Number.isFinite(Number(current.temperature_2m)) ? Number(current.temperature_2m) : null,
      weather_code: Number(current.weather_code),
      is_day: current.is_day === 1 || current.is_day === true,
      snowfall: Number(current.snowfall) || 0,
      rain: Number(current.rain) || 0
    };
    weatherCache.set(key, { expires: Date.now() + CACHE_TTL_MS, data });
    return data;
  } finally {
    clearTimeout(timer);
  }
}

export async function serveAtlasAtmosphere(request, baseline = {}, fetcher = fetch, now = new Date()) {
  const headers = {
    ...baseline,
    'Cache-Control': 'private, no-store',
    'Content-Type': 'application/json; charset=utf-8'
  };
  if (!['GET', 'HEAD'].includes(request.method)) {
    return Response.json({ error: 'Method not allowed' }, { status: 405, headers: { ...headers, Allow: 'GET, HEAD' } });
  }
  const holiday = classifyHoliday(now instanceof Date ? now : new Date(now));
  const { lat, lon, city } = visitorLocation(request);
  let payload = fallbackPayload(holiday, city);
  try {
    const current = await fetchOpenMeteo(lat, lon, fetcher);
    const classified = classifyWeather(current.weather_code, current.temp_f, current.snowfall, current.rain);
    payload = {
      holiday: holiday.holiday,
      holiday_label: holiday.holiday_label,
      weather: classified.weather,
      condition: classified.condition,
      temp_f: current.temp_f,
      city,
      is_day: current.is_day
    };
  } catch {
    payload = fallbackPayload(holiday, city);
  }
  if (request.method === 'HEAD') return new Response(null, { status: 200, headers });
  return Response.json(payload, { status: 200, headers });
}

// The weather over a place, hour by hour, from Open-Meteo (free, no key, CC BY 4.0), and what it does to the light.
import { sat, ease } from './hall/stage.js';

const HOUR = 36e5, FRESH = 30 * 6e4, RETRY = 5 * 6e4;
export const CLEAR = { low: 0, mid: 0, high: 0, wet: 0, code: 0 };

// skies to choose by hand
export const SKIES = {
  clear: CLEAR,
  broken: { low: 0.5, mid: 0.1, high: 0.2, wet: 0, code: 2 },
  overcast: { low: 0.95, mid: 0.6, high: 0.5, wet: 0, code: 3 },
  rain: { low: 1, mid: 0.9, high: 0.5, wet: 0.8, code: 63 },
  snow: { low: 0.95, mid: 0.7, high: 0.5, wet: 0.25, code: 73 },
};

export function describe(code) {
  if (code >= 95) return 'Thunderstorm';
  if (code >= 85) return 'Snow showers';
  if (code >= 80) return 'Showers';
  if (code >= 71) return 'Snow';
  if (code >= 61) return 'Rain';
  if (code >= 51) return 'Drizzle';
  if (code >= 45) return 'Fog';
  return ['Clear', 'Mostly clear', 'Partly cloudy', 'Overcast'][code] ?? 'Cloudy';
}

// ~10 km is all a cloud forecast can resolve, and all the service needs to know about where you are
export const urlFor = ({ lat, lon }) => 'https://api.open-meteo.com/v1/forecast?' + new URLSearchParams({
  latitude: lat.toFixed(1), longitude: lon.toFixed(1),
  hourly: 'cloud_cover_low,cloud_cover_mid,cloud_cover_high,weather_code,precipitation',
  past_days: 1, forecast_days: 2, timeformat: 'unixtime', timezone: 'GMT',
});

export function parse(json) {
  const h = json?.hourly;
  if (!Array.isArray(h?.time) || !h.time.length) throw new Error('unexpected weather reply');
  const n = (list, i) => { const v = Number(list?.[i]); return Number.isFinite(v) ? v : 0; };
  return h.time.map((t, i) => {
    const code = n(h.weather_code, i), snow = (code >= 71 && code <= 77) || code === 85 || code === 86, fog = code === 45 || code === 48;
    return {
      t: t * 1000, code,
      low: fog ? 1 : sat(n(h.cloud_cover_low, i) / 100), mid: sat(n(h.cloud_cover_mid, i) / 100), high: sat(n(h.cloud_cover_high, i) / 100),
      wet: code < 51 ? 0 : snow ? 0.25 : sat(0.35 + n(h.precipitation, i) / 5),
    };
  });
}

// the weather at a moment, between the hours either side; null outside what the forecast covers
export function sample(hours, t) {
  if (!hours?.length || t < hours[0].t || t > hours.at(-1).t + HOUR) return null;
  const i = Math.min(hours.length - 1, Math.floor((t - hours[0].t) / HOUR));
  const a = hours[i], b = hours[i + 1] ?? a, k = sat((t - a.t) / HOUR), out = { code: a.code };
  for (const key of ['low', 'mid', 'high', 'wet']) out[key] = a[key] + (b[key] - a[key]) * k;
  return out;
}

// smooth, even noise, 0 to 1
const hash = (i) => { const s = Math.sin(i * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
const noise = (x) => { const i = Math.floor(x); return hash(i) + (hash(i + 1) - hash(i)) * ease(x - i); };

// What gets through. `seconds` moves the clouds: with half cover the sun is out about half the time.
// null holds them still at their average.
export function through(w, seconds) {
  const thick = 1 - (1 - w.low) * (1 - w.mid * 0.85);          // cloud that can hide the sun
  const out = seconds === null ? 1 - thick : ease((noise(seconds / 14) * 0.75 + noise(seconds / 5.3 + 40) * 0.25 - (thick * 1.3 - 0.15)) / 0.16 + 0.5);
  return { sun: (0.02 + 0.98 * out) * (1 - 0.4 * w.high), cloud: sat(thick + w.high * 0.15), wet: w.wet };
}

// keeps the forecast for one place up to date; status: '' | 'loading' | 'ready' | 'failed'
export function createWeather(onChange) {
  let key = '', hours = null, due = 0, status = '';
  async function load(place, mine) {
    try {
      const r = await fetch(urlFor(place), { signal: AbortSignal.timeout?.(15000), credentials: 'omit' });
      if (!r.ok) throw new Error(`weather: ${r.status}`);
      const got = parse(await r.json());
      if (mine !== key) return;                                // the place changed while we waited
      hours = got; status = 'ready'; due = Date.now() + FRESH;
    } catch {
      if (mine !== key) return;
      status = hours ? 'ready' : 'failed';                     // an older forecast is still a forecast
      due = Date.now() + RETRY;
    }
    onChange();
  }
  return {
    get status() { return status; },
    tick(place) {
      const k = urlFor(place);
      if (k !== key) { key = k; hours = null; due = 0; status = 'loading'; }
      if (Date.now() >= due) { due = Date.now() + RETRY; load(place, k); }
    },
    at: (t) => sample(hours, t),
  };
}

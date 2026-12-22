// Where the sun and moon are, worked out from the time and place alone (no network).
// Good to a few hundredths of a degree for the sun and a few tenths for the moon.
const { sin, cos, tan, asin, atan2, PI, floor } = Math;
const R = PI / 180, DAY = 864e5;
const days = (ms) => ms / DAY - 10957.5;            // days since J2000 (2000-01-01 12:00 UTC)
const norm = (d) => ((d % 360) + 360) % 360;

// ecliptic longitude/latitude (degrees) to the sky above a place: azimuth clockwise from north, altitude
function horizontal(d, lon, lat, place) {
  const e = (23.4393 - 3.563e-7 * d) * R, l = lon * R, b = lat * R;
  const ra = atan2(sin(l) * cos(e) - tan(b) * sin(e), cos(l));
  const dec = asin(sin(b) * cos(e) + cos(b) * sin(e) * sin(l));
  const H = (280.46062 + 360.98564737 * d + place.lon) * R - ra;
  const phi = place.lat * R;
  const alt = asin(sin(phi) * sin(dec) + cos(phi) * cos(dec) * cos(H));
  const az = PI + atan2(sin(H), cos(H) * sin(phi) - tan(dec) * cos(phi));
  return { azimuth: norm(az / R), altitude: alt / R };
}

function sunLon(d) {
  const g = (357.529 + 0.98560028 * d) * R;
  return norm(280.459 + 0.98564736 * d + 1.915 * sin(g) + 0.02 * sin(2 * g));
}

export const sun = (ms, place) => { const d = days(ms); return horizontal(d, sunLon(d), 0, place); };

export function moon(ms, place) {
  const d = days(ms);
  const Lm = 218.316 + 13.176396 * d, M = (134.963 + 13.064993 * d) * R, F = (93.272 + 13.22935 * d) * R;
  const D = (297.85 + 12.190749 * d) * R, Ms = (357.529 + 0.98560028 * d) * R;
  const lon = Lm + 6.289 * sin(M) + 1.274 * sin(2 * D - M) + 0.658 * sin(2 * D) + 0.214 * sin(2 * M)
    - 0.186 * sin(Ms) - 0.114 * sin(2 * F) + 0.059 * sin(2 * D - 2 * M) + 0.057 * sin(2 * D - M - Ms)
    + 0.053 * sin(2 * D + M) + 0.046 * sin(2 * D - Ms) + 0.041 * sin(M - Ms) - 0.035 * sin(D) - 0.031 * sin(M + Ms);
  const lat = 5.128 * sin(F) + 0.281 * sin(M + F) + 0.278 * sin(M - F) + 0.173 * sin(2 * D - F);
  const p = horizontal(d, lon, lat, place);
  p.altitude -= 0.95 * cos(p.altitude * R);         // we stand on the surface, not at the Earth's centre
  p.lit = (1 - cos((lon - sunLon(d)) * R) * cos(lat * R)) / 2;   // lit part of the disc, 0 to 1
  return p;
}

// the sun's upper edge touches the horizon here (its half-width plus the bending of light by the air)
export const HORIZON = -0.833;

// every sunrise and sunset between two times: [{ t, rise }]
export function crossings(from, to, place) {
  const f = (t) => sun(t, place).altitude - HORIZON, out = [], STEP = 6e5;
  let a = from, fa = f(a);
  while (a < to) {
    const b = Math.min(a + STEP, to), fb = f(b);
    if (fa < 0 !== fb < 0) {
      let lo = a, hi = b;
      while (hi - lo > 500) { const m = (lo + hi) / 2; if (f(m) < 0 === fa < 0) lo = m; else hi = m; }
      out.push({ t: hi, rise: fb > fa });
    }
    a = b; fa = fb;
  }
  return out;
}

// ---- local days in a time zone
const fmts = {};
export function zoneOffset(ms, tz) {
  const f = fmts[tz] ??= new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
  const p = {};
  for (const { type, value } of f.formatToParts(ms)) p[type] = +value;
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - floor(ms / 1000) * 1000;
}
export function dayStart(ms, tz) {
  const o = zoneOffset(ms, tz), midnight = floor((ms + o) / DAY) * DAY;
  return midnight - zoneOffset(midnight - o, tz);
}
// the local day holding `ms`: 23 or 25 hours long when the clocks change
export function dayOf(ms, tz) {
  const from = dayStart(ms, tz);
  return { from, to: dayStart(from + 1.5 * DAY, tz) };
}

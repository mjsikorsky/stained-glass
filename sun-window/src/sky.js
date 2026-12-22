// What the light is like for a given sun and moon: how strong, what colour, and what the sky gives each wall.
import { sat } from './hall/stage.js';

const step = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
// colour stops: [value, colour], blended smoothly between neighbours
function ramp(stops, x) {
  if (x <= stops[0][0]) return stops[0][1];
  for (let i = 1; i < stops.length; i++) if (x < stops[i][0]) return mix(stops[i - 1][1], stops[i][1], step(stops[i - 1][0], stops[i][0], x));
  return stops.at(-1)[1];
}
// sunlight reddens as it comes through more air
const SUN = [[-1, [1, 0.3, 0.1]], [4, [1, 0.5, 0.22]], [12, [1, 0.72, 0.46]], [28, [1, 0.87, 0.7]], [55, [1, 0.95, 0.87]]];
// the sky overhead, by the sun's height
const SKY = [[-18, [0.012, 0.018, 0.045]], [-10, [0.03, 0.045, 0.13]], [-5, [0.1, 0.12, 0.32]], [0, [0.34, 0.33, 0.5]], [8, [0.55, 0.6, 0.78]], [30, [0.72, 0.84, 1]]];
// the band of sky near where the sun rises or sets
const BAND = [[-14, [0, 0, 0]], [-8, [0.12, 0.05, 0.1]], [-3, [0.75, 0.24, 0.12]], [1, [1.1, 0.5, 0.2]], [8, [0.5, 0.35, 0.2]], [20, [0, 0, 0]]];

// a compass bearing and height, as a direction in the hall (the rose is at -z and faces `rose` degrees)
export function toHall({ azimuth, altitude }, rose) {
  const a = (azimuth - rose) * Math.PI / 180, e = altitude * Math.PI / 180;
  return [Math.cos(e) * Math.sin(a), Math.sin(e), -Math.cos(e) * Math.cos(a)];
}

// weather: what weather.js lets through { sun, cloud, wet }, each 0 to 1
export function lightFor(sun, moon, rose, weather = { sun: 1, cloud: 0, wet: 0 }) {
  const h = sun.altitude;
  const sunK = step(-0.9, 7, h) * 0.75 + step(-0.9, 1.5, h) * 0.25;
  const night = 1 - step(-9, -4, h);
  const moonK = night * step(0, 8, moon.altitude) * (0.1 + 0.9 * moon.lit ** 1.4);
  const byMoon = h < -2;                         // both are dark at the hand-over, so the jump never shows
  const dir = toHall(byMoon ? { ...moon, altitude: Math.max(moon.altitude, 0.5) } : { ...sun, altitude: Math.max(h, 0.3) }, rose);
  const color = byMoon ? [0.55, 0.7, 1] : ramp(SUN, h);
  const direct = (byMoon ? moonK * 0.55 : sunK * 2.7) * weather.sun;
  // cloud greys the sky and dims it, rain cloud more so, and hides the glow of a low sun
  const blue = ramp(SKY, h), grey = (blue[0] + blue[1] + blue[2]) / 3, dim = 1 - 0.22 * weather.cloud - 0.25 * weather.wet;
  const sky = weather.cloud ? mix(blue, [grey * 0.97, grey, grey * 1.05], weather.cloud * 0.85).map((c) => c * dim) : blue;
  const band = ramp(BAND, h).map((c) => c * (1 - 0.85 * weather.cloud));
  const toSun = toHall({ azimuth: sun.azimuth, altitude: 0 }, rose);
  // each wall's glass: the sky it faces, the glow round a low sun, and the sun or moon itself behind it
  const wall = (nx, nz) => {
    const facing = Math.max(0, nx * toSun[0] + nz * toSun[2]);
    const through = Math.max(0, nx * dir[0] + nz * dir[2]);
    return [0, 1, 2].map((i) => 0.03 + sky[i] * 0.42 + band[i] * facing ** 1.5 * 0.7 + color[i] * direct * (0.12 * step(0, 0.1, through) + 0.3 * through));
  };
  return {
    dir, color, direct, sky, night, byMoon,
    left: wall(-1, 0), right: wall(1, 0), rose: wall(0, -1), back: wall(0, 1),
    candles: Math.max(1 - step(-5, 5, h), 0.75 * step(0.75, 1, weather.cloud) * (0.4 + 0.6 * weather.wet)),   // and on dark days
    wet: weather.wet,
    exposure: 1.02 + 0.5 * night * (1 - 0.5 * moonK),   // eyes open up in the dark
  };
}

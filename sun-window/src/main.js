import '@fontsource/grenze/latin-300.css';
import '@fontsource/grenze/latin-500.css';
import './style.css';
import { sun, moon, crossings, dayOf, HORIZON } from './astro.js';
import { lightFor } from './sky.js';
import { createWeather, through, describe, SKIES, CLEAR } from './weather.js';
import { createView } from './view.js';
import { PLACES } from './places.js';

const $ = (id) => document.getElementById(id);
const q = new URLSearchParams(location.search);
const MIN = 6e4, HOUR = 36e5;

// ---------------------------------------------------------------- what the viewer chose (kept in this browser)
const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
const asPlace = ([name, country, lat, lon, tz]) => ({ name, country, lat, lon, tz });
function guessPlace() {
  // the browser's time zone names a city; some browsers use the zone's older name
  const canon = (tz) => { try { return new Intl.DateTimeFormat('en', { timeZone: tz }).resolvedOptions().timeZone; } catch { return tz; } };
  const own = (p) => p[4].endsWith('/' + p[0].replaceAll(' ', '_'));
  const hit = PLACES.find((p) => own(p) && p[4] === zone) ?? PLACES.find((p) => own(p) && canon(p[4]) === zone);
  return asPlace(hit ?? PLACES.find((p) => p[0] === 'London'));
}
const saved = (() => { try { return JSON.parse(localStorage.getItem('sun-window')) ?? {}; } catch { return {}; } })();
const okPlace = (p) => p && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180 && p.name && p.tz;
const state = {
  place: okPlace(saved.place) ? saved.place : guessPlace(),
  rose: [0, 90, 180, 270].includes(saved.rose) ? saved.rose : 270,
  quiet: saved.quiet === true,
  sky: saved.sky in SKIES ? saved.sky : 'live',
};
const save = () => { try { localStorage.setItem('sun-window', JSON.stringify(state)); } catch { /* private window */ } };

// ---------------------------------------------------------------- time: live, held at a moment, or playing a day
let held = null;                 // null = live
let playing = null;              // { from, to, t0 }
const DAY_SECONDS = 60;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
function clock(ms) {
  if (playing) {
    const k = (ms - playing.t0) / (DAY_SECONDS * 1000);
    if (k < 1) return playing.at + k * playing.span;
    live();
  }
  return held ?? Date.now();
}
function live() { held = null; playing = null; showMode(); }
function showMode() {
  const now = held === null && !playing;
  $('live').hidden = now;
  $('play').textContent = playing ? 'Pause' : 'Play the day';
}

// ---------------------------------------------------------------- the words and the curve of the day
const fmt = {};
const say = (t, opts) => (fmt[state.place.tz + JSON.stringify(opts)] ??= new Intl.DateTimeFormat(undefined, { timeZone: state.place.tz, ...opts })).format(t);
const hm = (t) => say(t, { hour: 'numeric', minute: '2-digit' });
const span = (ms) => { const m = Math.max(1, Math.round(ms / MIN)), h = Math.floor(m / 60); return h ? `${h} h ${m % 60} min` : `${m} min`; };

// ---- the weather: live from the forecast, or a sky chosen by hand
const weather = createWeather(() => { dirty = true; });
const skyAt = (t) => (state.sky === 'live' ? weather.at(t) : SKIES[state.sky]);
let shownSky = CLEAR;                 // eased toward the real one, so a change never jumps
function easeSky(t, k) {
  const w = skyAt(t) ?? CLEAR, a = shownSky, to = (key) => a[key] + (w[key] - a[key]) * k;
  shownSky = { low: to('low'), mid: to('mid'), high: to('high'), wet: to('wet') };
}
function weatherWords(t) {
  const w = skyAt(t);
  if (state.sky !== 'live') return describe(w.code);
  if (w) return describe(w.code);
  return { loading: 'Checking the weather…', failed: 'Live weather not available' }[weather.status] ?? '';
}

let next = { key: '', list: [] };
function sentence(t, s, m) {
  const key = Math.floor(t / (10 * MIN)) + state.place.name + state.place.lat;
  if (key !== next.key) next = { key, list: crossings(t - 10 * MIN, t + 36 * HOUR, state.place) };
  const e = next.list.find((c) => c.t > t);
  const up = s.altitude > HORIZON;
  if (!e) return up ? 'The sun does not set here today.' : 'The sun does not rise here today.';
  if (up) return `Sunset in ${span(e.t - t)}, at ${hm(e.t)}`;
  const moonUp = s.altitude < -6 && m.altitude > 0 ? `Moon up, ${Math.round(m.lit * 100)}% lit. ` : '';
  return `${moonUp}Sunrise in ${span(e.t - t)}, at ${hm(e.t)}`;
}

let day = { key: '' };
function drawDay(t) {
  const svg = $('curve'), W = svg.clientWidth, H = svg.clientHeight, p = state.place;
  if (!W) return;
  if (!(t >= day.from && t < day.to) || day.key !== `${p.lat},${p.lon},${p.tz},${W}`) {
    const { from, to } = dayOf(t, p.tz);
    const x = (ms) => (ms - from) / (to - from) * W;
    const y = (alt) => H * 0.62 - alt / 90 * H * (alt > 0 ? 0.58 : 0.34);
    let line = '';
    for (let i = 0; i <= 96; i++) { const ms = from + (to - from) * i / 96; line += `${i ? 'L' : 'M'}${x(ms).toFixed(1)} ${y(sun(ms, p).altitude).toFixed(1)}`; }
    const ends = crossings(from, to, p);
    const marks = ends.map((e) => `<line x1="${x(e.t)}" x2="${x(e.t)}" y1="${y(0) - 5}" y2="${y(0) + 5}"/><text x="${Math.min(W - 34, Math.max(34, x(e.t)))}" y="${y(0) + 21}">${hm(e.t)}</text>`).join('');
    svg.innerHTML = `<defs><clipPath id="up"><rect x="0" y="0" width="${W}" height="${y(0)}"/></clipPath></defs>
      <line class="ground" x1="0" x2="${W}" y1="${y(0)}" y2="${y(0)}"/><path d="${line}"/><path class="up" clip-path="url(#up)" d="${line}"/>${marks}<circle id="dot" r="7"/>`;
    day = { key: `${p.lat},${p.lon},${p.tz},${W}`, from, to, x, y };
    $('scrub').max = String(Math.round((to - from) / MIN) - 1);
  }
  const s = sun(t, p);
  $('dot').setAttribute('cx', day.x(t));
  $('dot').setAttribute('cy', day.y(s.altitude));
  $('dot').classList.toggle('down', s.altitude < HORIZON);
  if (document.activeElement !== $('scrub') || held === null) $('scrub').value = String(Math.floor((t - day.from) / MIN));
}

const set = (id, text) => { if ($(id).textContent !== text) $(id).textContent = text; };
function words(t, s, m) {
  set('time', hm(t));
  set('where', state.place.name);
  set('date', say(t, { weekday: 'long', day: 'numeric', month: 'long' }));
  set('next', sentence(t, s, m));
  set('weather', weatherWords(t));
  $('weather').classList.toggle('minor', state.sky === 'live' && !skyAt(t));
  $('skyMsg').hidden = !(state.sky === 'live' && weather.status === 'failed');
  $('scrub').setAttribute('aria-valuetext', hm(t));
  drawDay(t);
}

// ---------------------------------------------------------------- controls
$('scrub').addEventListener('input', () => { playing = null; held = day.from + $('scrub').value * MIN; showMode(); dirty = true; });
$('live').addEventListener('click', live);
$('play').addEventListener('click', () => {
  const t = clock(performance.now());
  if (playing) { playing = null; held = t; } else { held = null; playing = { at: t, span: 24 * HOUR, t0: performance.now() }; }
  showMode();
});
const full = document.documentElement.requestFullscreen && document.fullscreenEnabled;
$('full').hidden = !full;
let lock = null;
$('full').addEventListener('click', async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else { await document.documentElement.requestFullscreen(); }
  } catch { $('full').hidden = true; }
});
async function keepAwake() {
  try { if (document.fullscreenElement && !document.hidden) lock = await navigator.wakeLock?.request('screen'); else { await lock?.release(); lock = null; } } catch { /* not allowed here */ }
}
document.addEventListener('fullscreenchange', () => { $('full').textContent = document.fullscreenElement ? 'Exit full screen' : 'Full screen'; keepAwake(); });
document.addEventListener('visibilitychange', keepAwake);

// ---- choosing a place
const panel = $('panel');
const plain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const INDEX = PLACES.map((p) => [plain(`${p[0]}, ${p[1]}`), p]);
const nearestZone = (lat, lon) => PLACES.reduce((best, p) => {
  const dx = ((p[3] - lon + 540) % 360 - 180) * Math.cos(lat * Math.PI / 180), d = dx * dx + (p[2] - lat) ** 2;
  return d < best.d ? { d, tz: p[4] } : best;
}, { d: Infinity, tz: 'UTC' }).tz;
function listPlaces() {
  const s = plain($('search').value.trim());
  const c = s.match(/^(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)$/);
  let found = INDEX.filter(([n]) => n.includes(s)).sort((a, b) => b[0].startsWith(s) - a[0].startsWith(s)).map(([, p]) => p);
  if (c && Math.abs(c[1]) <= 90 && Math.abs(c[2]) <= 180) found = [[`${+c[1]}, ${+c[2]}`, 'these coordinates', +c[1], +c[2], nearestZone(+c[1], +c[2])]];
  $('places').replaceChildren(...found.map((p) => {
    const b = document.createElement('button'), n = document.createElement('span'), k = document.createElement('small');
    b.type = 'button'; n.textContent = p[0]; k.textContent = p[1];
    b.append(n, k);
    b.addEventListener('click', () => choose(asPlace(p)));
    return b;
  }));
  $('none').hidden = found.length > 0;
}
function choose(place) { state.place = place; save(); live(); dirty = true; panel.close(); }
$('search').addEventListener('input', listPlaces);
$('search').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('places').querySelector('button')?.click(); } });
$('settings').addEventListener('click', () => {
  $('search').value = ''; listPlaces(); $('geoMsg').textContent = '';
  $('rose').value = String(state.rose); $('quiet').checked = state.quiet; $('sky').value = state.sky;
  panel.showModal();
});
$('close').addEventListener('click', () => panel.close());
panel.addEventListener('click', (e) => { if (e.target === panel) panel.close(); });
$('rose').addEventListener('change', () => { state.rose = +$('rose').value; save(); dirty = true; });
$('sky').addEventListener('change', () => { state.sky = $('sky').value; save(); dirty = true; });
$('quiet').addEventListener('change', () => { state.quiet = $('quiet').checked; save(); document.body.classList.toggle('quiet', state.quiet); });
document.body.classList.toggle('quiet', state.quiet);

const policy = document.permissionsPolicy ?? document.featurePolicy;
const geo = 'geolocation' in navigator && isSecureContext && (policy ? policy.allowsFeature('geolocation') : self === top);
$('here').hidden = !geo;
$('here').addEventListener('click', () => {
  $('geoMsg').textContent = 'Finding you…';
  navigator.geolocation.getCurrentPosition(
    ({ coords: { latitude, longitude } }) => choose({ name: 'My location', country: '', lat: +latitude.toFixed(2), lon: +longitude.toFixed(2), tz: zone }),
    () => { $('geoMsg').textContent = 'Your location is not available. Pick the nearest city instead.'; },
    { timeout: 15000, maximumAge: HOUR },
  );
});

// ---- the controls step aside when nobody is using them
let idle = 0;
const view = createView($('stage'), {
  onTurn() { document.body.classList.add('idle', 'turned'); clearTimeout(idle); try { localStorage.setItem('sun-window-turned', '1'); } catch { /* private window */ } },
  onChange(moved) { $('front').hidden = !moved; },
});
$('front').addEventListener('click', () => view.reset());
try { if (localStorage.getItem('sun-window-turned')) document.body.classList.add('turned'); } catch { /* private window */ }
function wake(e) {
  if (e?.type === 'pointermove' && view.dragging) return;      // nothing in the way while looking round

  document.body.classList.remove('idle');
  clearTimeout(idle);
  idle = setTimeout(() => { if (!panel.open && !document.activeElement?.matches(':focus-visible')) document.body.classList.add('idle'); else wake(); }, 5000);
}
for (const e of ['pointermove', 'pointerdown', 'keydown', 'focusin']) addEventListener(e, wake, { passive: true });
wake();
const aim = { x: 0, y: 0 }, look = { x: 0, y: 0 };
addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && !panel.open && !view.dragging) { aim.x = e.clientX / innerWidth * 2 - 1; aim.y = e.clientY / innerHeight * 2 - 1; } }, { passive: true });

// ---------------------------------------------------------------- run
let hall = null, dirty = true, lastWords = 0, lastLight = NaN, bodies = null, lastFrame = 0;
function update(ms) {
  const t = clock(ms);
  if (dirty || playing || ms - lastWords > 1000) {
    lastWords = ms;
    if (state.sky === 'live') weather.tick(state.place);
    const s = sun(t, state.place), m = moon(t, state.place);
    words(t, s, m);
    if (dirty || playing || !(Math.abs(t - lastLight) < 5000)) { lastLight = t; bodies = [s, m]; }
    dirty = false;
  }
  if (!hall) return;
  // every frame: clouds pass faster than the sun moves
  const still = reduced.matches;
  easeSky(t, still || playing ? 1 : 1 - Math.exp(-(ms - lastFrame) / 1200));
  lastFrame = ms;
  hall.setLight(lightFor(...bodies, state.rose, through(shownSky, still ? null : ms / 1000)));
}
new ResizeObserver(() => { dirty = true; }).observe($('curve'));
if (q.has('at')) { const t = Date.parse(q.get('at')); if (t) held = t; }
showMode();
update(performance.now());

try {
  const { createScene } = await import('./scene.js');
  hall = await createScene($('stage'), { forceWebGL: q.has('webgl') });
} catch (e) {
  console.error(e);
  $('loading').textContent = 'This browser could not draw the hall. It needs WebGL 2 or WebGPU; try a current Chrome, Edge, Safari or Firefox.';
}
if (hall) {
  dirty = true;
  let last = 0, shown = 0, slow = 0, frames = 0;
  const still = () => reduced.matches;
  const frame = (ms) => {
    requestAnimationFrame(frame);
    if (ms - last < 1000 / 31) return;                    // 30 frames a second is plenty for light this slow
    const dt = ms - last; last = ms;
    if (!shown) { shown = ms; document.body.classList.add('ready'); }
    // a machine that cannot keep up gets fewer pixels
    if (ms - shown > 4000 && dt < 1000) { slow += dt > 55; if (++frames === 60) { if (slow > 40) hall.coarser(); frames = slow = 0; } }
    look.x += (aim.x - look.x) * 0.04; look.y += (aim.y - look.y) * 0.04;
    update(ms);
    hall.fill(still() ? 1 : (ms - shown - 300) / 3500);
    hall.render(still() ? 0 : ms / 1000, view.step(Math.min(dt, 100) / 1000, still()), still() ? { x: 0, y: 0 } : look, still());
  };
  requestAnimationFrame(frame);
}

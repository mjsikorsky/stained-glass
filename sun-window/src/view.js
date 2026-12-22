// Looking round the hall: drag or one finger to orbit, wheel or two fingers to zoom, arrow keys and + / - too.
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const START = { yaw: 0, pitch: 0.16, zoom: 1 };
const LOW = -0.35, HIGH = 1.05, NEAR = 2.6;

// where the camera stands and what it looks at: it circles inside the nave, looking across the middle,
// and rises as it looks down
export function pose({ yaw, pitch }) {
  const s = Math.sin(yaw), c = Math.cos(yaw), p = Math.cos(pitch);
  const at = [4.3 * s, clamp(2.5 + (START.pitch - pitch) * 7, 1.5, 6), -0.4 + (c > 0 ? 9.6 : 8.2) * c];
  return { at, to: [at[0] - s * p * 10, at[1] + Math.sin(pitch) * 10, at[2] - c * p * 10] };
}

export function createView(el, { onTurn, onChange }) {
  const want = { ...START }, now = { ...START };
  const fingers = new Map();
  let travelled = 0, gap = 0;
  const moved = () => onChange(Math.abs(want.yaw) + Math.abs(want.pitch - START.pitch) + Math.abs(want.zoom - 1) > 0.02);
  function turn(dx, dy) {
    want.yaw -= dx; want.pitch = clamp(want.pitch + dy, LOW, HIGH);
    moved();
  }
  function zoom(k) { want.zoom = clamp(want.zoom * k, 1, NEAR); moved(); }
  const spread = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };

  el.addEventListener('pointerdown', (e) => {
    if (e.button > 0 || fingers.size === 2) return;
    try { el.setPointerCapture(e.pointerId); } catch { /* the finger has already gone */ }
    if (!fingers.size) travelled = 0;
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (fingers.size === 2) gap = spread();
  });
  el.addEventListener('pointermove', (e) => {
    const f = fingers.get(e.pointerId);
    if (!f) return;
    const dx = e.clientX - f.x, dy = e.clientY - f.y;
    f.x = e.clientX; f.y = e.clientY;
    travelled += Math.abs(dx) + Math.abs(dy);
    if (travelled < 6) return;                           // a tap, so far
    onTurn();
    // the scene follows the finger; a swipe across a phone or a wide window turns it about the same
    const k = 2.6 / Math.min(el.clientWidth, 900) / want.zoom / fingers.size;
    turn(dx * k, dy * k * 0.8);
    if (fingers.size === 2) { const g = spread(); if (gap > 20) zoom(g / gap); gap = g; }
  });
  const lift = (e) => { fingers.delete(e.pointerId); };
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(n, lift);
  el.addEventListener('wheel', (e) => { e.preventDefault(); zoom(Math.exp(-clamp(e.deltaY, -80, 80) * 0.003)); }, { passive: false });
  el.addEventListener('keydown', (e) => {
    const act = { ArrowLeft: () => turn(0.15, 0), ArrowRight: () => turn(-0.15, 0), ArrowUp: () => turn(0, 0.1), ArrowDown: () => turn(0, -0.1), '+': () => zoom(1.15), '=': () => zoom(1.15), '-': () => zoom(1 / 1.15) }[e.key];
    if (act && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); act(); }
  });

  return {
    get dragging() { return fingers.size > 0; },
    // glide toward where the viewer has dragged to; dt in seconds
    step(dt, still) {
      const k = still ? 1 : 1 - Math.exp(-dt * 7);
      for (const key in now) now[key] += (want[key] - now[key]) * k;
      return now;
    },
    reset() {
      now.yaw = Math.atan2(Math.sin(now.yaw), Math.cos(now.yaw));    // the short way back
      Object.assign(want, START); moved();
    },
  };
}

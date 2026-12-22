import test from 'node:test';
import assert from 'node:assert/strict';
import { sun, moon, crossings, dayOf } from '../src/astro.js';
import { toHall } from '../src/sky.js';

// reference positions from PyEphem (no refraction):
// [time ms, latitude, longitude, sun azimuth, sun altitude, moon azimuth, moon altitude, moon lit fraction]
const REF = [
  [1832499059834, -36.685, 15.923, 343.232, 71.422, 338.046, 70.879, 0.0],
  [1726815884235, 14.549, 45.259, 114.846, 60.115, 294.118, -29.977, 0.929],
  [1794103294715, -68.156, 121.489, 28.928, 36.146, 10.722, 37.151, 0.016],
  [1867321622007, -37.194, 178.432, 176.692, -46.544, 77.765, 45.027, 0.798],
  [1925923028144, 47.105, -8.513, 253.987, -14.956, 58.697, -16.184, 0.916],
  [2005413642210, -48.914, 48.55, 221.036, -56.366, 103.276, -27.611, 0.429],
  [1937151185014, 3.245, 86.851, 339.684, -64.89, 330.275, -62.88, 0.002],
  [1909270493932, -61.036, 92.963, 65.397, -12.781, 90.31, -18.341, 0.045],
  [2004539481059, -27.823, -168.836, 74.982, -20.591, 242.285, -12.036, 0.915],
  [2009151633435, -3.815, 78.777, 80.645, 13.162, 125.767, -56.041, 0.401],
  [1841180799509, 29.978, 151.596, 100.321, 50.379, 353.65, -67.684, 0.891],
  [2028860995491, 42.127, -19.936, 51.428, -21.671, 74.248, -15.362, 0.039],
  [1751269496857, 53.041, -144.916, 332.564, -9.589, 273.065, 7.32, 0.265],
  [1855483060041, -39.622, 167.573, 191.912, -39.728, 194.339, -33.654, 0.004],
  [1880159239500, 17.731, -71.631, 313.268, -39.277, 79.313, -2.763, 0.718],
  [1907178718771, -15.979, -53.672, 300.154, 15.885, 53.034, 61.946, 0.467],
  [1940820845040, 11.795, 145.513, 292.409, 52.198, 107.689, -30.683, 0.962],
  [2048094408362, 60.052, 128.304, 72.638, -33.652, 250.801, 27.832, 0.998],
  [2002841994936, 23.978, -121.284, 286.249, 23.733, 324.656, -60.186, 0.494],
  [1901635829190, 65.049, 145.691, 28.653, -15.815, 359.259, -6.549, 0.07],
  [1992764217356, 29.934, -103.995, 67.274, -50.049, 121.229, 12.798, 0.409],
  [1726097869351, 10.295, -77.415, 275.47, -7.09, 180.5, 50.455, 0.576],
  [1734796716317, 49.552, 176.33, 80.457, -39.214, 150.056, 42.75, 0.62],
  [1756406183721, 42.083, -32.234, 261.131, 23.61, 190.164, 28.334, 0.273],
];
const R = Math.PI / 180;
const apart = (a, b, c, d) => Math.acos(Math.min(1, Math.sin(b * R) * Math.sin(d * R) + Math.cos(b * R) * Math.cos(d * R) * Math.cos((a - c) * R))) / R;

test('sun and moon stand where an ephemeris puts them', () => {
  for (const [t, lat, lon, sa, sh, ma, mh, lit] of REF) {
    const s = sun(t, { lat, lon }), m = moon(t, { lat, lon });
    assert.ok(apart(s.azimuth, s.altitude, sa, sh) < 0.05);
    assert.ok(apart(m.azimuth, m.altitude, ma, mh) < 0.3);
    assert.ok(Math.abs(m.lit - lit) < 0.01);
  }
});

test('a day at the equator has one sunrise and one sunset; polar summer and winter have none', () => {
  const day = (iso, lat) => crossings(Date.parse(iso), Date.parse(iso) + 864e5, { lat, lon: 0 });
  assert.deepEqual(day('2026-03-21', 0).map((e) => e.rise), [true, false]);
  assert.equal(day('2026-06-21', 80).length, 0);
  assert.equal(day('2026-12-21', 80).length, 0);
});

test('local days follow the clocks when they change', () => {
  const hours = (iso, tz) => { const d = dayOf(Date.parse(iso), tz); return (d.to - d.from) / 36e5; };
  assert.equal(hours('2026-03-08T15:00Z', 'America/New_York'), 23);
  assert.equal(hours('2026-11-01T15:00Z', 'America/New_York'), 25);
  assert.equal(hours('2026-07-01T00:30Z', 'Asia/Kolkata'), 24);
  assert.equal(dayOf(Date.parse('2026-12-22T04:30Z'), 'America/New_York').from, Date.parse('2026-12-21T05:00Z'));
});

test('with the rose facing west, noon sun is on the left and sunset is dead ahead', () => {
  const [nx] = toHall({ azimuth: 180, altitude: 30 }, 270), [ex, , ez] = toHall({ azimuth: 270, altitude: 0 }, 270);
  assert.ok(nx < -0.8);
  assert.ok(Math.abs(ex) < 1e-9 && ez < -0.99);
});

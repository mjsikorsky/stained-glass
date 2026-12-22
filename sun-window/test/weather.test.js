import test from 'node:test';
import assert from 'node:assert/strict';
import { parse, sample, through, describe, urlFor, SKIES, CLEAR } from '../src/weather.js';
import { lightFor } from '../src/sky.js';

const reply = { hourly: { time: [3600, 7200, 10800], cloud_cover_low: [0, 100, null], cloud_cover_mid: [0, 0, 0], cloud_cover_high: [0, 0, 0], weather_code: [0, 3, 63], precipitation: [0, 0, 5] } };

test('reads a forecast and blends between hours', () => {
  const h = parse(reply);
  assert.equal(sample(h, 5400e3).low, 0.5);
  assert.equal(sample(h, 5400e3).code, 0);
  assert.equal(sample(h, 10800e3).wet, 1);
  assert.equal(sample(h, 0), null);
  assert.equal(sample(h, 1e12), null);
  assert.equal(sample(null, 5400e3), null);
  assert.throws(() => parse({ error: true }));
});

test('the sun is out for about as long as the cloud leaves it', () => {
  const share = (low) => { let n = 0; for (let s = 0; s < 40000; s += 2) n += through({ ...CLEAR, low }, s).sun > 0.5; return n / 20000; };
  assert.equal(share(0), 1);
  assert.equal(share(1), 0);
  assert.ok(share(0.25) > share(0.5) && share(0.5) > share(0.75));
  assert.ok(Math.abs(share(0.5) - 0.5) < 0.1, String(share(0.5)));
});

test('cloud dims the hall, and a clear sky changes nothing', () => {
  const sun = { azimuth: 200, altitude: 30 }, moon = { azimuth: 0, altitude: -20, lit: 0.5 };
  const clear = lightFor(sun, moon, 270), same = lightFor(sun, moon, 270, through(CLEAR, 5)), rain = lightFor(sun, moon, 270, through(SKIES.rain, 5));
  assert.ok(Math.abs(clear.direct - same.direct) < 1e-9);
  assert.deepEqual(clear.sky, same.sky);
  assert.ok(rain.direct < clear.direct * 0.05 && rain.left[1] < clear.left[1] && rain.candles > clear.candles);
});

test('names the weather and rounds the place', () => {
  assert.deepEqual([0, 3, 45, 55, 63, 75, 81, 86, 96].map(describe), ['Clear', 'Overcast', 'Fog', 'Drizzle', 'Rain', 'Snow', 'Showers', 'Snow showers', 'Thunderstorm']);
  assert.match(urlFor({ lat: 40.7128, lon: -74.006 }), /latitude=40\.7&longitude=-74\.0&/);
});

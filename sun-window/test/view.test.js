import test from 'node:test';
import assert from 'node:assert/strict';
import { pose } from '../src/view.js';

test('the camera stays inside the hall whichever way it is turned', () => {
  for (let yaw = -7; yaw < 7; yaw += 0.05) for (let pitch = -0.35; pitch <= 1.05; pitch += 0.1) {
    const { at: [x, y, z] } = pose({ yaw, pitch });
    assert.ok(Math.abs(x) < 4.6 && y >= 1.5 && y <= 6.1 && z > -9 && z < 9.6, `${yaw} ${pitch}: ${x} ${y} ${z}`);
  }
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import './helpers.js';

globalThis.navigator ??= { userAgent: '', maxTouchPoints: 0 };
const { guessInch, zoomOf } = await import('../site/js/ruler.js');

test('the ruler knows the screens it can know', () => {
  // [device, width, height, ratio, real CSS pixels in an inch, by how much the guess may miss]
  for (const [device, width, height, ratio, real, off] of [
    ['mac', 1728, 1117, 2, 127, 0.01], ['mac', 2056, 1329, 2, 151, 0.01], ['mac', 1512, 982, 2, 127, 0.01], ['mac', 1470, 956, 2, 128.6, 0.01], ['mac', 1710, 1107, 2, 133, 0.01], ['mac', 1204, 753, 2, 109.5, 0.01],
    ['mac', 2560, 1440, 2, 109, 0.01], ['mac', 2240, 1260, 2, 109, 0.01], ['mac', 1920, 1080, 1, 92, 0.2],
    ['ios', 390, 844, 3, 153.3, 0.01], ['ios', 844, 390, 3, 153.3, 0.01], ['ios', 402, 874, 3, 153.3, 0.01], ['ios', 320, 693, 3, 126, 0.03], ['ios', 744, 1133, 2, 163, 0.01], ['ios', 820, 1180, 2, 132, 0.01],
    // Pixel 9, Galaxy S24, Galaxy S24 Ultra
    ['android', 412, 923, 2.625, 160.8, 0.08], ['android', 360, 780, 3, 138.7, 0.08], ['android', 412, 891, 3.5, 143, 0.09],
    ['windows', 1920, 1080, 1, 92, 0.01], ['windows', 1536, 864, 1.25, 113, 0.01],
  ]) {
    const guess = guessInch({ device, width, height, ratio });
    assert.ok(Math.abs(guess / real - 1) <= off, `${device} ${width}x${height}: ${guess} for ${real}`);
  }
});

test('zooming the page is noticed, a side panel is not taken for it', () => {
  assert.equal(zoomOf({ outer: 1728, inner: 1728, ratio: 2 }), 1);
  assert.equal(zoomOf({ outer: 1728, inner: 1571, ratio: 2.2 }), 1.1);
  assert.equal(zoomOf({ outer: 1728, inner: 2579, ratio: 1.34 }), 0.67);
  assert.equal(zoomOf({ outer: 1728, inner: 864, ratio: 4 }), 2);
  assert.equal(zoomOf({ outer: 1728, inner: 1382, ratio: 2 }), 1);
  assert.equal(zoomOf({ outer: 0, inner: 1728, ratio: 2 }), 1);
});

// About how many CSS pixels make an inch on this screen, for the ruler on the home page.
// Browsers don't tell. CSS calls 96 pixels an inch whatever the screen, so this goes by the kind of device and the size of its screen.
import { detectDevice } from './install.js';

// Apple's Retina screens: how wide each one is in inches, and the sizes macOS can make it look like. Pixels across / pixels per inch, from Apple's specs.
const MACS = [
  [1204 / 109.5, ['1204x753']], // MacBook Neo
  [2560 / 227, ['1440x900', '1680x1050', '1280x800', '1024x640']], // MacBook Air and Pro 13, before the notch
  [2560 / 224, ['1470x956', '1710x1112', '1280x832', '1024x665']], // MacBook Air 13
  [2880 / 224, ['1710x1107', '1440x932', '1920x1243']], // MacBook Air 15
  [3024 / 254, ['1512x982', '1800x1169', '1352x878', '1147x745']], // MacBook Pro 14
  [3456 / 254, ['1728x1117', '2056x1329', '1496x967', '1312x848', '1168x755']], // MacBook Pro 16
  [3072 / 226, ['1792x1120', '2048x1280', '1536x960', '1344x840', '1152x720']], // MacBook Pro 16, Intel
];
/** Other computer screens, by how many pixels wide they look: the usual laptop or monitor of that width. */
const DESKS = [[1280, 105], [1366, 100], [1536, 113], [1920, 92], [2560, 109], [3440, 109]];

/**
 * A guess from the kind of device, for a page that isn't zoomed. Phones, tablets and Macs come in known sizes.
 * Android doesn't say how big a phone is, but nearly all of them are about as wide as a hand can hold. A monitor could be any size.
 */
export function guessInch({ device, width, height, ratio }) {
  const [short, long] = [width, height].sort((a, b) => a - b);
  if (device === 'ios') {
    // iPads have 264 pixels an inch, at two to a CSS pixel; the smaller iPad mini has 326.
    if (short >= 700) return short === 744 ? 163 : 132;
    // iPhones: 326 at two to a pixel, or about 460 at three. The Plus models draw larger than they show, and so does Display Zoom, which makes any iPhone 320 wide.
    if (short === 320) return ratio < 2.5 ? 139 : 128;
    return ratio < 2.5 ? 163 : short === 414 && long === 736 ? 154 : 153;
  }
  if (device === 'android') return short < 500 ? Math.round(short / 2.66) : 160;
  if (device === 'mac') {
    const known = MACS.find(([, looks]) => looks.includes(`${long}x${short}`));
    // The rest are iMacs and the monitors that go with them, or a MacBook newer than this list.
    return known ? Math.round((long / known[0]) * 2) / 2 : ratio >= 2 && long < 1900 ? 127 : 109;
  }
  return DESKS.find(([w]) => Math.abs(w - long) <= 4)?.[1] ?? 96;
}

const ZOOMS = [0.25, 0.33, 0.5, 0.67, 0.75, 0.8, 0.9, 1.1, 1.25, 1.33, 1.5, 1.7, 1.75, 2, 2.4, 2.5, 3, 4, 5], SCREENS = [1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 3];
/** How far a computer's browser is zoomed. A side panel makes the page narrower too, but then the pixel ratio left over fits no screen. */
export function zoomOf({ outer, inner, ratio }) {
  const near = (list, n) => list.find((x) => Math.abs(x - n) < 0.02 * x), zoom = near(ZOOMS, outer / inner);
  return zoom && near(SCREENS, ratio / zoom) ? zoom : 1;
}

const device = detectDevice();
const zoomNow = () => (device === 'ios' || device === 'android' ? 1 : zoomOf({ outer: outerWidth, inner: innerWidth, ratio: devicePixelRatio }));
const guess = () => guessInch({ device, width: screen.width, height: screen.height, ratio: devicePixelRatio / zoomNow() });
/** CSS pixels in an inch, as near as can be told. An estimate, so the page never claims that the ruler is life-size. */
export const pixelsPerInch = () => guess() / zoomNow();

// The measuring tape: two units printed on one strip, with a red line at the current amount.
import { formatNumber } from './tools/kit.js';

const MAJOR = 92;

/** The nearest 1, 2 or 5 times a power of ten, and how many small marks it divides into. */
function nice(size) {
  const power = 10 ** Math.floor(Math.log10(size)), n = size / power;
  const [lead, parts] = n < 1.5 ? [1, 10] : n < 3.5 ? [2, 4] : n < 7.5 ? [5, 5] : [10, 10];
  return { step: lead * power, parts };
}
const tidy = (n) => Number(n.toPrecision(10));

/** onDrag(amount) runs as someone pulls the tape. */
export function createTape(svg, onDrag) {
  // The stylesheet sets the height; a shorter tape has shorter marks. major: a long mark, foot: how far the lower numbers sit above the edge.
  let state = null, drag = null, height = 128, major = 34, foot = 22;

  /** Marks for one edge. place turns an amount into a position across the strip. */
  function edge(from, to, { step, parts }, place, min, top, line) {
    const small = step / parts, [low, high] = [Math.max(Math.min(from, to), min), Math.max(from, to)];
    let marks = '', labels = '', last = -Infinity;
    const taken = [];
    const first = Math.ceil(low / small - 1e-9), count = Math.min(Math.floor(high / small + 1e-9) - first, 600);
    for (let i = 0; i <= count; i++) {
      const k = first + i, x = place(tidy(k * small));
      if (!Number.isFinite(x)) continue;
      const long = k % parts === 0, length = long ? major : parts === 10 && k % 5 === 0 ? 22 : 12;
      marks += `M${x.toFixed(1)} ${top ? 0 : height}v${top ? length : -length}`;
      if (long && Math.abs(x - last) > 52) {
        const text = formatNumber(tidy(k * small)), room = text.length * 9 + 10;
        // The red line must never cover a number, so a number that would sit under it moves to the other side of its mark.
        const covered = line !== null && line > x + 2 && line < x + room;
        const start = covered ? x - 6 : Math.max(x + 6, line !== null && Math.abs(line - x) <= 2 ? line + 8 : 0), left = covered ? start - room + 10 : start, right = left + room - 10;
        // With no room on the other side either, the mark goes without its number.
        if (taken.some(([a, b]) => left < b + 4 && right > a - 4)) continue;
        taken.push([left, right]);
        labels += `<text x="${start.toFixed(1)}" y="${top ? major : height - foot}"${covered ? ' text-anchor="end"' : ''}>${text}</text>`;
        last = x;
      }
    }
    return `<path d="${marks}"/>${labels}`;
  }
  function draw() {
    if (!state) return;
    const width = svg.clientWidth || innerWidth;
    height = svg.clientHeight || 128;
    [major, foot] = height < 120 ? [28, 16] : [34, 22];
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    const { value, scale, symbols, resting } = state;
    const main = drag?.main ?? (resting ? { step: 1, parts: 8 } : nice(Math.max(Math.abs(value), 1e-6) / 10));
    if (value === 0 && !drag && !resting) Object.assign(main, { step: 1, parts: 10 });
    state.main = main;
    // At rest it is a real tape: an inch on it is an inch.
    const perUnit = (resting ? state.inch() : MAJOR) / main.step, middle = resting ? 0 : width / 2;
    state.perUnit = perUnit;
    const place = (x) => middle + (x - value) * perUnit;
    const amount = (x) => Math.max(value + (x - middle) / perUnit, scale.min);
    const reach = MAJOR / perUnit / 2;
    const other = resting ? { step: 1, parts: 10 } : nice(Math.abs(scale.forward(value + reach) - scale.forward(Math.max(value - reach, scale.min + reach / 50))) || 1);
    const near = Math.max(amount(0), scale.min + (Number.isFinite(scale.forward(scale.min)) ? 0 : reach / 5));
    const lowest = Math.min(scale.forward(near), scale.forward(amount(width)));
    svg.innerHTML = edge(amount(0), amount(width), main, place, scale.min, true, resting ? null : middle)
      + edge(scale.forward(near), scale.forward(amount(width)), other, (y) => place(scale.back(y)), lowest, false, resting ? null : middle)
      + (resting ? '' : `<path class="line" d="M${middle} 0v${height}"/>`)
      + symbols.map((s, i) => `<text class="unit" x="${width - 14}" y="${i ? height - foot - 22 : major + 20}" text-anchor="end">${s}</text>`).join('');
  }

  svg.addEventListener('pointerdown', (e) => {
    if (!state || state.resting) return;
    drag = { x: e.clientX, from: state.value, main: { ...state.main }, perUnit: state.perUnit };
    svg.setPointerCapture(e.pointerId);
  });
  svg.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const small = drag.main.step / drag.main.parts;
    const next = tidy(Math.max(Math.round((drag.from - (e.clientX - drag.x) / drag.perUnit) / small) * small, state.scale.min));
    if (next !== state.value) onDrag(next);
  });
  for (const type of ['pointerup', 'pointercancel']) svg.addEventListener(type, () => { drag = null; });
  addEventListener('resize', draw);

  return {
    /** state: { value, scale, symbols: [top, bottom], resting?, inch? }, or null to put the tape away. inch() gives the pixels in a real inch, for a tape at rest. */
    show(next) { state = next; svg.toggleAttribute('hidden', !next); svg.classList.toggle('pull', Boolean(next && !next.resting)); draw(); },
  };
}

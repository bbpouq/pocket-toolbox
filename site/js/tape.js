// The measuring tape: two units printed on one strip, with a red line at the current amount.
import { formatNumber } from './tools/kit.js';

const MAJOR = 92, GLIDE = 450;

/** The nearest 1, 2 or 5 times a power of ten, and how many small marks it divides into. */
function nice(size) {
  const power = 10 ** Math.floor(Math.log10(size)), n = size / power;
  const [lead, parts] = n < 1.5 ? [1, 10] : n < 3.5 ? [2, 4] : n < 7.5 ? [5, 5] : [10, 10];
  return { step: lead * power, parts };
}
const tidy = (n) => Number(n.toPrecision(10));
const SHORT = [[1e12, 'T'], [1e9, 'B'], [1e6, 'M']];
/** 130000000 as 130M. Every digit that sets it apart from its neighbors stays. */
export function shortNumber(n) {
  const [size, letter] = SHORT.find(([size]) => Math.abs(n) >= size) ?? [];
  return size && Math.abs(n) < 1e18 ? `${tidy(n / size)}${letter}` : formatNumber(n);
}
/** How wide a number is on the tape, or a little less. */
const widthOf = (text) => text.length * 9 + (/[A-Z]$/.test(text) ? 5 : 0);

/** onDrag(amount) runs as someone pulls the tape. */
export function createTape(svg, onDrag) {
  // The stylesheet sets the height; a shorter tape has shorter marks. major: a long mark, foot: how far the numbers stay from the edge, which leaves room for the mark in the middle.
  let state = null, drag = null, gliding = 0, height = 128, major = 34, foot = 22;

  /** On an even scale, how many long marks there are to a number: 1 unless the numbers are wider than the gaps between them. */
  function spread(first, count, small, parts, place) {
    const start = Math.ceil(first / parts) * parts, at = [0, 1, 2].map((i) => place(tidy((start + i * parts) * small))), gap = Math.abs(at[1] - at[0]);
    if (!(gap > 0) || Math.abs(Math.abs(at[2] - at[1]) - gap) > 0.5) return 1;
    let widest = 0;
    for (let k = start; k <= first + count; k += parts) widest = Math.max(widest, widthOf(shortNumber(tidy(k * small))));
    return [1, 2, 5, 10, 20, 50].find((n) => gap * n >= widest + 12) ?? 100;
  }
  /** Marks for one edge. place turns an amount into a position across the strip. */
  function edge(from, to, { step, parts }, place, min, top, line) {
    const small = step / parts, [low, high] = [Math.max(Math.min(from, to), min), Math.max(from, to)];
    let marks = '', labels = '', last = -Infinity;
    const taken = [], longs = [];
    const first = Math.ceil(low / small - 1e-9), count = Math.min(Math.floor(high / small + 1e-9) - first, 600);
    const every = spread(first, count, small, parts, place);
    for (let i = 0; i <= count; i++) {
      const k = first + i, x = place(tidy(k * small));
      if (!Number.isFinite(x)) continue;
      const mark = (length) => { marks += `M${x.toFixed(1)} ${top ? 0 : height}v${top ? length : -length}`; };
      if (k % parts) { mark(parts === 10 && k % 5 === 0 ? foot - 2 : 12); continue; }
      // A long mark never runs through a number: where the numbers need more room, there are fewer of both.
      if (k % (parts * every) || taken.some(([a, b]) => x > a - 3 && x < b + 3)) { mark(12); continue; }
      if (Math.abs(x - last) > 52) {
        const text = shortNumber(tidy(k * small)), room = widthOf(text) + 10;
        // The red line must never cover a number, so a number that would sit under it moves to the other side of its mark.
        const covered = line !== null && line > x + 2 && line < x + room;
        const start = covered ? x - 6 : Math.max(x + 6, line !== null && Math.abs(line - x) <= 2 ? line + 8 : 0), left = covered ? start - room + 10 : start, right = left + room - 10;
        // With no room on the other side of the red line either, the mark goes without its number.
        if (taken.some(([a, b]) => left < b + 4 && right > a - 4) || longs.some((m) => m > left - 3 && m < right + 3)) { if (covered) { mark(major); longs.push(x); } else mark(12); continue; }
        taken.push([left, right]);
        labels += `<text x="${start.toFixed(1)}" y="${top ? major : height - foot}"${covered ? ' text-anchor="end"' : ''}>${text}</text>`;
        last = x;
      }
      mark(major);
      longs.push(x);
    }
    return `<path d="${marks}"/>${labels}`;
  }
  /** Everything printed on the strip for one state: its marks and numbers, without the red line. */
  function strip(state, width, step) {
    const { value, scale, resting } = state;
    const main = drag?.main ?? step ?? (resting ? { step: 1, parts: 8 } : nice(Math.max(Math.abs(value), 1e-6) / 10));
    if (value === 0 && !drag && !step && !resting) Object.assign(main, { step: 1, parts: 10 });
    state.main = main;
    const perUnit = (resting ? state.inch() : MAJOR) / main.step, middle = resting ? 0 : width / 2, line = resting ? null : middle;
    state.perUnit = perUnit;
    const place = (x) => middle + (x - value) * perUnit;
    const amount = (x) => Math.max(value + (x - middle) / perUnit, scale.min);
    const reach = MAJOR / perUnit / 2;
    const other = resting ? { step: 1, parts: 10 } : nice(Math.abs(scale.forward(value + reach) - scale.forward(Math.max(value - reach, scale.min + reach / 50))) || 1);
    const near = Math.max(amount(0), scale.min + (Number.isFinite(scale.forward(scale.min)) ? 0 : reach / 5));
    const lowest = Math.min(scale.forward(near), scale.forward(amount(width)));
    return edge(amount(0), amount(width), main, place, scale.min, true, line)
      + edge(scale.forward(near), scale.forward(amount(width)), other, (y) => place(scale.back(y)), lowest, false, line);
  }
  function measure() {
    const width = svg.clientWidth || innerWidth;
    height = svg.clientHeight || 128;
    [major, foot] = height < 120 ? [28, 16] : [34, 22];
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    return width;
  }
  const redLine = (width) => `<path class="line" d="M${width / 2} 0v${height}"/>`;
  const names = ({ symbols }, width) => symbols.map((s, i) => `<text class="unit" x="${width - 14}" y="${i ? height - foot - 22 : major + 20}" text-anchor="end">${s}</text>`).join('');
  function draw() {
    cancelAnimationFrame(gliding);
    gliding = 0;
    if (!state) return;
    const width = measure();
    svg.innerHTML = strip(state, width) + (state.resting ? '' : redLine(width)) + names(state, width);
  }
  /** Runs frame(how far, 0 to 1) until it is there, then draws the state itself. */
  function animate(frame) {
    let start = null;
    const step = (now) => {
      start ??= now;
      const p = Math.min((now - start) / GLIDE, 1);
      if (p === 1) return draw();
      frame(1 - (1 - p) ** 3);
      gliding = requestAnimationFrame(step);
    };
    frame(0);
    gliding = requestAnimationFrame(step);
  }
  /** Moves the tape along to the state from another one, while the red line stays put. */
  function glide(from) {
    const width = measure();
    if (from.symbols.join() === state.symbols.join() && !from.resting) {
      // The same units: the numbers run past, from no further than one screen away.
      strip(state, width);
      const { main, perUnit, value } = state, away = Math.min(Math.max(from.value - value, -width / perUnit), width / perUnit);
      return animate((p) => {
        const at = Math.max(value + away * (1 - p), state.scale.min);
        svg.innerHTML = strip({ ...state, value: at }, width, { ...main }) + redLine(width) + names(state, width);
      });
    }
    // Other units: both stretches, as if they were printed on one long tape.
    const old = strip(from, width), fresh = strip(state, width);
    svg.innerHTML = `<g>${old}</g><g>${fresh}</g>${redLine(width)}${names(state, width)}`;
    const [out, into] = svg.querySelectorAll('g');
    return animate((p) => {
      out.setAttribute('transform', `translate(${-width * p})`);
      into.setAttribute('transform', `translate(${width * (1 - p)})`);
    });
  }

  svg.addEventListener('pointerdown', (e) => {
    if (!state || state.resting) return;
    if (gliding) draw();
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
    /**
     * state: { value, scale, symbols: [top, bottom], resting?, inch? }, or null to put the tape away.
     * A resting tape starts at 0 and points at nothing. inch() gives the pixels in an inch on it.
     * smooth: pull it there from where it was.
     */
    show(next, smooth = false) {
      const from = state;
      state = next;
      svg.toggleAttribute('hidden', !next);
      svg.classList.toggle('pull', Boolean(next && !next.resting));
      if (smooth && from && next && !next.resting && !drag) { cancelAnimationFrame(gliding); glide(from); } else draw();
    },
  };
}

import { getTool, runTool } from './tools/index.js';
import { ToolError } from './tools/kit.js';
import { words } from './i18n.js';

const LIMIT = 3000;
let worker;

/** Runs a tool like runTool, but moves slow ones off the page and stops them after three seconds. */
export function runSafely(id, inputs) {
  if (!getTool(id).slow) return runTool(id, inputs);
  worker?.terminate();
  const mine = worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
  return new Promise((resolve, reject) => {
    const finish = (settle, value) => { clearTimeout(timer); mine.terminate(); settle(value); };
    const timer = setTimeout(() => finish(reject, new ToolError(words.slow.en, words.slow.zh)), LIMIT);
    mine.onmessage = ({ data }) => (data.outputs ? finish(resolve, data.outputs) : finish(reject, data.error ? new ToolError(data.error.en, data.error.zh, ...(data.error.args ?? [])) : new Error(id)));
    mine.onerror = () => finish(reject, new Error(id));
    mine.postMessage({ id, inputs });
  });
}

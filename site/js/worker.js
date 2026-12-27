import { runTool } from './tools/index.js';

onmessage = async ({ data: { id, inputs } }) => {
  try { postMessage({ outputs: await runTool(id, inputs) }); } catch (e) { postMessage({ error: e.text ?? null }); }
};

process.env.TZ = 'America/Los_Angeles';
const { runTool } = await import('../site/js/tools/index.js');

const english = (v) => v?.en ?? v;
/** Run a tool and return { englishLabel: value }. */
export async function run(id, inputs) {
  const outputs = await runTool(id, inputs);
  return Object.fromEntries(outputs.map((o) => [o.label?.en ?? o.label, english(o.value)]));
}
/** The headline answer: the first output. */
export const main = async (id, inputs) => (await runTool(id, inputs))[0]?.value;
/** The English error a tool reports for bad input. */
export async function errorOf(id, inputs) {
  try { await runTool(id, inputs); } catch (e) { return e.text?.en.replace(/\{(\d)\}/g, (_, i) => e.text.args[i]) ?? `CRASH ${e.stack}`; }
  return null;
}

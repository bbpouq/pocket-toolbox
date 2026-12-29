// Puts a version into sw.js that depends only on what is in the app's files, so installed copies are told of an update when the app
// changes, and not when only the exchange rates do. Run: node scripts/stamp-version.js
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const site = fileURLToPath(new URL('../site', import.meta.url));
export function versionOf(root = site) {
  const hash = createHash('sha256');
  for (const file of readdirSync(root, { recursive: true }).map((f) => f.replaceAll('\\', '/')).filter((f) => f !== 'rates.json' && statSync(join(root, f)).isFile()).sort()) hash.update(`${file}\0`).update(readFileSync(join(root, file))).update('\0');
  return hash.digest('hex').slice(0, 20);
}
if (process.argv[1] === import.meta.filename) {
  const file = join(site, 'sw.js'), version = versionOf(), text = readFileSync(file, 'utf8'), stamped = text.replace("VERSION = 'dev'", `VERSION = '${version}'`);
  if (stamped === text) throw new Error('sw.js has no version to fill in');
  writeFileSync(file, stamped);
  console.log(version);
}

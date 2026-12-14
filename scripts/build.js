import { cp, mkdir } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const output = new URL('dist/', root);
await mkdir(output, { recursive: true });
for (const path of ['index.html', 'assets', 'src']) {
  await cp(new URL(path, root), new URL(path, output), { recursive: true });
}

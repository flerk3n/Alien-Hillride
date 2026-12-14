import { readFile, readdir } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';

const folders = ['src', 'api', 'server', 'test', 'scripts'];
for (const folder of folders) {
  for (const file of await readdir(folder, { recursive: true })) {
    if (!file.endsWith('.js')) continue;
    const path = folder + '/' + file;
    const result = spawnSync(process.execPath, ['--check', path], { stdio: 'inherit' });
    if (result.status !== 0) process.exitCode = 1;
    const source = await readFile(path, 'utf8');
    if (/[ \t]+$/m.test(source) || !source.endsWith('\n')) {
      console.error(path + ' has trailing whitespace or no final newline');
      process.exitCode = 1;
    }
  }
}

import { readdir, readFile, access } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';

async function scripts(directory) {
  const result = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = `${directory}/${entry.name}`;
    if (entry.isDirectory()) result.push(...await scripts(path));
    else if (entry.name.endsWith('.js')) result.push(path);
  }
  return result;
}
const manifest = JSON.parse(await readFile('module.json', 'utf8'));
for (const entry of [...manifest.esmodules, ...(manifest.styles ?? [])]) await access(entry);
const files = await scripts('scripts');
for (const file of files) {
  const result = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  if (result.status !== 0) throw new Error(result.stderr || `Syntax check failed: ${file}`);
}
console.log(`Validated ${files.length} module source files. No generated runtime code.`);

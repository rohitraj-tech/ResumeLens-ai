// Lightweight relative-import cycle check; dynamic imports and nonliteral imports are not covered.
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

const roots = ['server/src', 'client/src'].map((root) => path.resolve(root));
async function walk(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  return (
    await Promise.all(
      entries.map((item) =>
        item.isDirectory()
          ? walk(path.join(dir, item.name))
          : /\.[cm]?[jt]sx?$/.test(item.name)
            ? [path.join(dir, item.name)]
            : []
      )
    )
  ).flat();
}
const files = (await Promise.all(roots.map(walk))).flat();
const graph = new Map();
for (const file of files) {
  const source = await readFile(file, 'utf8');
  const imports = [
    ...source.matchAll(/(?:import|export)\s+(?:[^'";]*?\s+from\s*)?['"]([^'"]+)['"]/g)
  ].map((match) => match[1]);
  const dependencies = [];
  for (const name of imports) {
    const base = name.startsWith('@/')
      ? path.join(roots[1], name.slice(2))
      : name.startsWith('.')
        ? path.resolve(path.dirname(file), name)
        : null;
    if (!base) continue;
    for (const candidate of [
      base,
      `${base}.js`,
      `${base}.jsx`,
      path.join(base, 'index.js'),
      path.join(base, 'index.jsx')
    ]) {
      if (files.includes(candidate)) {
        dependencies.push(candidate);
        break;
      }
    }
  }
  graph.set(file, dependencies);
}
const done = new Set(),
  active = new Set(),
  stack = [],
  cycles = [];
function visit(file) {
  if (active.has(file)) {
    cycles.push(
      [...stack.slice(stack.indexOf(file)), file]
        .map((item) => path.relative(process.cwd(), item))
        .join(' -> ')
    );
    return;
  }
  if (done.has(file)) return;
  active.add(file);
  stack.push(file);
  for (const dependency of graph.get(file) || []) visit(dependency);
  stack.pop();
  active.delete(file);
  done.add(file);
}
for (const file of files) visit(file);
console.log(JSON.stringify({ files: files.length, cycles }, null, 2));
if (cycles.length) process.exitCode = 1;

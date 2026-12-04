import ts from 'typescript';
import {access, readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const cache = new Map();

// Загружает TypeScript-модуль вместе с зависимостями: каждый импорт
// превращается в data-URL, поэтому тестам не нужна сборка.
export async function loadModule(relative) {
  return import(await moduleUrl(path.resolve(root, relative), []));
}

async function moduleUrl(file, chain) {
  if (cache.has(file)) return cache.get(file);
  if (chain.includes(file)) throw new Error(`Circular import: ${[...chain, file].map((item) => path.relative(root, item)).join(' -> ')}`);

  const source = await readFile(file, 'utf8');
  const {outputText} = ts.transpileModule(source, {
    compilerOptions: {module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022},
  });

  let code = outputText;
  for (const [, quote, specifier] of outputText.matchAll(/from\s*(['"])([^'"]+)\1/g)) {
    if (!specifier.startsWith('.') && !specifier.startsWith('@/')) {
      throw new Error(`Unsupported import "${specifier}" in ${path.relative(root, file)}`);
    }
    const dependency = await moduleUrl(await resolveSpecifier(file, specifier), [...chain, file]);
    code = code.split(`from ${quote}${specifier}${quote}`).join(`from ${quote}${dependency}${quote}`);
  }

  const url = `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`;
  cache.set(file, url);
  return url;
}

async function resolveSpecifier(file, specifier) {
  const base = specifier.startsWith('@/') ? path.resolve(root, specifier.slice(2)) : path.resolve(path.dirname(file), specifier);

  for (const candidate of [base, `${base}.ts`, `${base}.tsx`, path.join(base, 'index.ts')]) {
    if (await exists(candidate)) return candidate;
  }

  throw new Error(`Cannot resolve "${specifier}" from ${path.relative(root, file)}`);
}

async function exists(file) {
  try {
    await access(file);
    return true;
  } catch {
    return false;
  }
}

/** CLAUDE.md rules 2 and 8: geometry is pure, imports only from its own folder, no network or storage. */
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const geometryDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const sources = readdirSync(geometryDir)
  .filter((f) => f.endsWith('.ts'))
  .map((f) => ({ file: f, text: readFileSync(join(geometryDir, f), 'utf8') }));

describe('geometry purity', () => {
  it('finds the geometry sources', () => {
    expect(sources.length).toBeGreaterThan(10);
  });

  it.each(sources)('$file imports only sibling modules', ({ text }) => {
    const specifiers = [...text.matchAll(/(?:import|export)[^'"]*from\s+['"]([^'"]+)['"]/g)].map((m) => m[1]);
    for (const s of specifiers) expect(s).toMatch(/^\.\/[\w-]+$/);
    expect(text).not.toMatch(/\bimport\s*\(/);
    expect(text).not.toMatch(/\brequire\s*\(/);
  });

  it.each(sources)('$file uses no browser, network or storage APIs', ({ text }) => {
    expect(text).not.toMatch(/\b(fetch|XMLHttpRequest|WebSocket|localStorage|sessionStorage|indexedDB|navigator|window|document)\b/);
    expect(text).not.toMatch(/Math\.random|Date\.now|new Date/);
  });
});

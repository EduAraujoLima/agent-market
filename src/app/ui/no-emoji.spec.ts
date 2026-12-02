import { describe, expect, it } from 'vitest';

// The unit-test build has no Node typings, so read the sources through Node's runtime API.
type Fs = {
  readdirSync(path: string, opts: { withFileTypes: true }): { name: string; isDirectory(): boolean }[];
  readFileSync(path: string, enc: 'utf8'): string;
};
const fs = (globalThis as unknown as { process: { getBuiltinModule(id: 'node:fs'): Fs } }).process.getBuiltinModule('node:fs');

const EXCLUDED = ['src/app/domain/whatsapp.ts', 'src/app/domain/model.ts'];
const EMOJI = /\p{Extended_Pictographic}/u;

function walk(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    const path = `${dir}/${e.name}`;
    return e.isDirectory() ? walk(path) : [path];
  });
}

// Whole component sources are scanned (templates, inline templates and the strings they render).
describe('UI sources', () => {
  const files = walk('src/app').filter(
    p => (p.endsWith('.html') || (p.endsWith('.ts') && !p.endsWith('.spec.ts'))) && !EXCLUDED.includes(p),
  );

  it('scans a meaningful set of templates', () => {
    expect(files.length).toBeGreaterThan(10);
    expect(files.filter(p => p.endsWith('.html')).length).toBeGreaterThan(3);
  });

  it('contains no emoji', () => {
    const offenders = files.filter(p => EMOJI.test(fs.readFileSync(p, 'utf8')));
    expect(offenders).toEqual([]);
  });
});

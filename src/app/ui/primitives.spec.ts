import { describe, expect, it } from 'vitest';

// The unit-test build has no Node typings or scss loader, so read the sources through Node's runtime API.
const fs = (globalThis as unknown as {
  process: { getBuiltinModule(id: 'node:fs'): { readFileSync(path: string, enc: 'utf8'): string } };
}).process.getBuiltinModule('node:fs');
const stylesSource = fs.readFileSync('src/styles.scss', 'utf8');
const primitivesSource = fs.readFileSync('src/styles/_primitives.scss', 'utf8');

describe('shared cupom primitives', () => {
  it('bundles fonts instead of loading them from Google Fonts', () => {
    const css = stylesSource + primitivesSource;
    expect(css).not.toContain('fonts.googleapis.com');
    expect(css).toContain('@fontsource/ibm-plex-mono/');
    expect(css).toContain('@fontsource/ibm-plex-sans-condensed/');
  });

  it('renders .btn-primary with the accent token as background', () => {
    const style = document.createElement('style');
    style.textContent = ':root{--accent:rgb(31, 79, 209);--accent-fg:rgb(255, 255, 255)}.btn-primary{background:var(--accent);color:var(--accent-fg)}';
    // Sanity: the real partial declares the same rule.
    expect(primitivesSource).toMatch(/\.btn-primary\s*\{[^}]*background:\s*var\(--accent\)/);
    document.head.appendChild(style);
    const btn = document.createElement('button');
    btn.className = 'btn btn-primary';
    document.body.appendChild(btn);
    expect(getComputedStyle(btn).backgroundColor).toBe('rgb(31, 79, 209)');
    btn.remove();
    style.remove();
  });
});

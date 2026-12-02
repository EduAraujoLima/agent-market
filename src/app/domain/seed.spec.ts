import { describe, expect, it } from 'vitest';
import { buildFactoryTemplates } from './seed';

describe('buildFactoryTemplates', () => {
  const templates = buildFactoryTemplates('2026-01-01T00:00:00.000Z');
  it('returns the two built-in templates', () => {
    expect(templates.map((t) => t.name)).toEqual(['Primeira compra da casa', 'Reposição da semana']);
    expect(templates.every((t) => t.builtIn && t.type === 'mercado')).toBe(true);
    expect(new Set(templates.map((t) => t.id)).size).toBe(2);
  });
  it('first purchase covers key sections with >= 30 items', () => {
    const t = templates[0];
    expect(t.items.length).toBeGreaterThanOrEqual(30);
    const sections = new Set(t.items.map((i) => i.section));
    for (const s of ['mercearia', 'limpeza', 'higiene', 'outros']) expect(sections.has(s as never)).toBe(true);
  });
  it('weekly template is non-empty', () => {
    expect(templates[1].items.length).toBeGreaterThan(5);
  });
});

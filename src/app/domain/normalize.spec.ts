import { describe, expect, it } from 'vitest';
import { normalizeName } from './normalize';

describe('normalizeName', () => {
  it('strips accents, lowercases, trims and collapses spaces', () => {
    expect(normalizeName('  Açúcar   Refinado ')).toBe('acucar refinado');
  });
  it('treats accent/case variants as equal', () => {
    expect(normalizeName('AÇÚCAR')).toBe(normalizeName('acucar'));
  });
  it('returns empty string for whitespace', () => {
    expect(normalizeName('   ')).toBe('');
  });
});

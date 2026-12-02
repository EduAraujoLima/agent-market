import { describe, expect, it } from 'vitest';
import { pickSubmission, rankSuggestions } from './autocomplete';

describe('rankSuggestions', () => {
  it('returns nothing for blank text', () => {
    expect(rankSuggestions('  ', ['Arroz'], ['Açúcar'])).toEqual([]);
  });

  it('prefix-matches on normalized text (accent and case insensitive)', () => {
    expect(rankSuggestions('ACU', [], ['Açúcar', 'Arroz'])).toEqual(['Açúcar']);
  });

  it('puts catalog names before dictionary names', () => {
    expect(rankSuggestions('ar', ['Arroz integral'], ['Arroz', 'Aveia'])).toEqual(['Arroz integral', 'Arroz']);
  });

  it('ranks an exact match first, even from the dictionary', () => {
    expect(rankSuggestions('arroz', ['Arroz integral'], ['Arroz'])).toEqual(['Arroz', 'Arroz integral']);
  });

  it('dedupes by normalized name, keeping the catalog spelling', () => {
    expect(rankSuggestions('acu', ['acucar'], ['Açúcar'])).toEqual(['acucar']);
  });

  it('caps at 5', () => {
    const dict = ['Pa1', 'Pa2', 'Pa3', 'Pa4', 'Pa5', 'Pa6', 'Pa7'];
    expect(rankSuggestions('pa', [], dict)).toEqual(['Pa1', 'Pa2', 'Pa3', 'Pa4', 'Pa5']);
  });
});

describe('pickSubmission (R9)', () => {
  it('uses the top suggestion when it is the only one', () => {
    expect(pickSubmission('dipi', ['Dipirona'])).toBe('Dipirona');
  });
  it('uses the top suggestion when the text matches it exactly after normalizing', () => {
    expect(pickSubmission('ACUCAR', ['Açúcar', 'Açúcar mascavo'])).toBe('Açúcar');
  });
  it('keeps the literal text when several suggestions exist and none equals it', () => {
    expect(pickSubmission('pão', ['Pão francês', 'Pão de forma'])).toBe('pão');
  });
  it('returns the literal text when there are no suggestions', () => {
    expect(pickSubmission('xyz', [])).toBe('xyz');
  });
});

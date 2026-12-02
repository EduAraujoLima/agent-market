import { normalizeName } from '../domain/normalize';

/**
 * Quick-add suggestions: catalog names first, then dictionary names, prefix match on the
 * normalized text. An exact match ranks first; duplicates (by normalized name) keep the first spelling.
 */
export function rankSuggestions(
  text: string,
  catalogNames: readonly string[],
  dictionaryNames: readonly string[],
  limit = 5,
): string[] {
  const q = normalizeName(text);
  if (!q) return [];
  const seen = new Set<string>();
  const hits: { name: string; exact: boolean }[] = [];
  for (const name of [...catalogNames, ...dictionaryNames]) {
    const key = normalizeName(name);
    if (!key.startsWith(q) || seen.has(key)) continue;
    seen.add(key);
    hits.push({ name, exact: key === q });
  }
  return [...hits.filter(h => h.exact), ...hits.filter(h => !h.exact)].slice(0, limit).map(h => h.name);
}

/**
 * What Enter / "+" submits: the top suggestion only when the typed text normalizes exactly to it or it is
 * the only suggestion; otherwise the literal text (no silent "Pão" -> "Pão francês" substitution).
 */
export function pickSubmission(text: string, suggestions: readonly string[]): string {
  const top = suggestions[0];
  if (top !== undefined && (suggestions.length === 1 || normalizeName(top) === normalizeName(text))) return top;
  return text;
}

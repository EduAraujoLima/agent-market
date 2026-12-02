import { describe, expect, it } from 'vitest';
import { ListItem, ShoppingList } from './model';
import { formatListForWhatsApp } from './whatsapp';

const list = (over: Partial<ShoppingList> = {}): ShoppingList => ({
  id: 'l', name: 'Compra da semana', type: 'mercado', status: 'active',
  createdAt: 't', updatedAt: 't', lastUsedAt: 't', ...over,
});
const item = (name: string, section: ListItem['section'], order: number, over: Partial<ListItem> = {}): ListItem => ({
  id: name, listId: 'l', name, normalizedName: name.toLowerCase(), section, checked: false, order,
  createdAt: 't', updatedAt: 't', ...over,
});

describe('formatListForWhatsApp', () => {
  const items = [
    item('Detergente', 'limpeza', 0),
    item('Cebola', 'hortifruti', 1),
    item('Tomate', 'hortifruti', 0, { quantity: '4' }),
  ];

  it('groups by section display order, then item order', () => {
    expect(formatListForWhatsApp(list(), items, { includeChecked: false })).toBe(
      '🛒 Compra da semana\n🥬 Hortifrúti\n☐ Tomate (4)\n☐ Cebola\n🧴 Limpeza\n☐ Detergente',
    );
  });

  it('renders a note after an em dash', () => {
    const out = formatListForWhatsApp(list(), [item('Leite', 'frios', 0, { note: 'integral' })], { includeChecked: false });
    expect(out).toContain('☐ Leite — integral');
  });

  it('renders quantity and note together', () => {
    const out = formatListForWhatsApp(list(), [item('Leite', 'frios', 0, { quantity: '2', note: 'integral' })], { includeChecked: false });
    expect(out).toContain('☐ Leite (2) — integral');
  });

  it('adds the occasion date as DD/MM without timezone shifts', () => {
    const out = formatListForWhatsApp(list({ name: 'Churrasco', occasionDate: '2026-12-12' }), items, { includeChecked: false });
    expect(out.split('\n')[0]).toBe('🛒 Churrasco · 12/12');
  });

  it('uses the icon of the list type', () => {
    const out = formatListForWhatsApp(list({ type: 'farmacia' }), [], { includeChecked: false });
    expect(out).toBe('💊 Compra da semana');
  });

  const withChecked = [...items, item('Pão', 'padaria', 0, { checked: true }), item('Alface', 'hortifruti', 2, { checked: true })];

  it('appends checked items under "No carrinho" when included', () => {
    expect(formatListForWhatsApp(list(), withChecked, { includeChecked: true })).toBe(
      '🛒 Compra da semana\n🥬 Hortifrúti\n☐ Tomate (4)\n☐ Cebola\n🧴 Limpeza\n☐ Detergente\n✅ No carrinho\n☑ Alface\n☑ Pão',
    );
  });

  it('omits checked items and sections containing only checked items when excluded', () => {
    const out = formatListForWhatsApp(list(), withChecked, { includeChecked: false });
    expect(out).not.toContain('Pão');
    expect(out).not.toContain('Alface');
    expect(out).not.toContain('Padaria');
    expect(out).not.toContain('No carrinho');
  });

  it('omits the "No carrinho" header when nothing is checked', () => {
    expect(formatListForWhatsApp(list(), items, { includeChecked: true })).not.toContain('No carrinho');
  });
});

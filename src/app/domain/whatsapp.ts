import { LIST_TYPES, ListItem, SECTIONS, ShoppingList } from './model';

function formatDate(iso: string): string {
  const [, month, day] = iso.split('-');
  return `${day}/${month}`;
}

function formatItem(item: ListItem, mark: string): string {
  const qty = item.quantity ? ` (${item.quantity})` : '';
  const note = item.note ? ` — ${item.note}` : '';
  return `${mark} ${item.name}${qty}${note}`;
}

const byOrder = (a: ListItem, b: ListItem) => a.order - b.order;

export function formatListForWhatsApp(
  list: ShoppingList,
  items: ListItem[],
  opts: { includeChecked: boolean },
): string {
  const icon = LIST_TYPES.find((t) => t.id === list.type)?.icon ?? '📝';
  const date = list.occasionDate ? ` · ${formatDate(list.occasionDate)}` : '';
  const lines = [`${icon} ${list.name}${date}`];

  const pending = items.filter((i) => !i.checked);
  for (const section of SECTIONS) {
    const inSection = pending.filter((i) => i.section === section.id).sort(byOrder);
    if (inSection.length === 0) continue;
    lines.push(`${section.icon} ${section.label}`);
    for (const item of inSection) lines.push(formatItem(item, '☐'));
  }

  if (opts.includeChecked) {
    const checked = items.filter((i) => i.checked);
    if (checked.length > 0) {
      lines.push('✅ No carrinho');
      const rank = (i: ListItem) => SECTIONS.findIndex((s) => s.id === i.section);
      for (const item of [...checked].sort((a, b) => rank(a) - rank(b) || byOrder(a, b))) {
        lines.push(formatItem(item, '☑'));
      }
    }
  }
  return lines.join('\n');
}

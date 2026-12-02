import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DICTIONARY } from '../../domain/dictionary';
import { LIST_TYPES, ShoppingList } from '../../domain/model';
import { ShoppingStore } from '../../state/shopping-store';
import { pickSubmission, rankSuggestions } from '../../ui/autocomplete';
import { BottomSheet } from '../../ui/bottom-sheet';
import { QuickAddBar } from '../../ui/quick-add-bar';
import { ToastService } from '../../ui/toast.service';

const DICTIONARY_NAMES = DICTIONARY.map(e => e.name);

@Component({
  selector: 'app-home',
  imports: [RouterLink, QuickAddBar, BottomSheet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './home.html',
  styleUrl: './home.scss',
})
export class Home {
  protected readonly store = inject(ShoppingStore);
  private readonly toast = inject(ToastService);

  protected readonly text = signal('');
  protected readonly sheetOpen = signal(false);
  private readonly overrideId = signal<string | null>(null);

  protected readonly suggestions = computed(() =>
    rankSuggestions(
      this.text(),
      [...this.store.catalog().values()].map(c => c.name),
      DICTIONARY_NAMES,
    ),
  );

  private readonly override = computed(
    () => this.store.activeLists().find(l => l.id === this.overrideId()) ?? null,
  );

  protected readonly targetLabel = computed(() => {
    const chosen = this.override();
    if (chosen) return `→ ${chosen.name}`;
    const list = this.store.quickAddTarget(pickSubmission(this.text(), this.suggestions()));
    return list ? `→ ${list.name}` : '→ Compras (nova)';
  });

  protected readonly showReminder = computed(
    () => this.store.showBackupReminder() && !this.store.backupReminderDismissed(),
  );

  protected readonly groups = computed(() =>
    LIST_TYPES.map(t => ({ ...t, lists: this.store.activeLists().filter(l => l.type === t.id) }))
      .filter(g => g.lists.length),
  );

  protected progress(list: ShoppingList): string {
    const items = this.store.itemsFor(list.id)();
    return `${items.filter(i => i.checked).length}/${items.length}`;
  }

  protected typeIcon(list: ShoppingList): string {
    return LIST_TYPES.find(t => t.id === list.type)?.icon ?? '';
  }

  protected occasion(list: ShoppingList): string {
    if (!list.occasionDate) return '';
    const [y, m, d] = list.occasionDate.split('-').map(Number);
    const date = new Date(y, m - 1, d);
    const weekday = new Intl.DateTimeFormat('pt-BR', { weekday: 'short' }).format(date).replace('.', '');
    return ` · ${weekday} ${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`;
  }

  protected pickTarget(list: ShoppingList): void {
    this.overrideId.set(list.id);
    this.sheetOpen.set(false);
  }

  protected async add(name: string): Promise<void> {
    const targetId = this.override()?.id;
    this.overrideId.set(null);
    let out;
    try {
      out = await this.store.quickAdd(name, targetId);
    } catch {
      this.toast.show(`Não foi possível adicionar “${name}”. Tente de novo.`);
      return;
    }
    const { result, list } = out;
    if (!list) return;
    if (result.kind === 'added') this.toast.show(`${result.item.name} adicionado em ${list.name}`);
    else if (result.kind === 'duplicate') this.toast.show(`${result.existing.name} já está em ${list.name}`);
  }
}

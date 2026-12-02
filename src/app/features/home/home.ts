import { ChangeDetectionStrategy, Component, HostListener, computed, inject, signal } from '@angular/core';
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
  /** Refreshes the date line when the app comes back to the foreground (e.g. after midnight). */
  @HostListener('document:visibilitychange')
  protected refreshDate(): void {
    if (!document.hidden) this.today.set(new Date());
  }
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
    if (chosen) return `destino: ${chosen.name} ▾`;
    const list = this.store.quickAddTarget(pickSubmission(this.text(), this.suggestions()));
    return list ? `destino: ${list.name} ▾` : 'destino: Compras (nova) ▾';
  });

  protected readonly showReminder = computed(
    () => this.store.showBackupReminder() && !this.store.backupReminderDismissed(),
  );

  /** Lists ordered with the most recently used first; the head is the quick-add default and the headline subject. */
  protected readonly lists = computed(() =>
    [...this.store.activeLists()].sort((a, b) => b.lastUsedAt.localeCompare(a.lastUsedAt)),
  );

  private static readonly DATE_FORMAT = new Intl.DateTimeFormat('pt-BR', {
    weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric',
  });
  private readonly today = signal(new Date());
  protected readonly dateLine = computed(() => Home.DATE_FORMAT.format(this.today()).replace(/[.,]/g, '').toUpperCase());

  protected readonly headline = computed(() => {
    const list = this.lists()[0];
    if (!list) return 'Nenhuma lista aberta';
    const items = this.store.itemsFor(list.id)();
    const left = items.filter(i => !i.checked).length;
    if (items.length === 0) return `Lista ${list.name} está vazia`;
    if (left === 0) return `Tudo no carrinho em ${list.name}`;
    return left === 1 ? `Falta 1 item em ${list.name}` : `Faltam ${left} itens em ${list.name}`;
  });

  /** Where chips add to: the sheet override, otherwise the most recent list. */
  protected readonly chipTarget = computed(() => this.override() ?? this.lists()[0] ?? null);

  protected readonly chips = computed(() => {
    const t = this.chipTarget();
    return t ? this.store.suggestionsFor(t.id).slice(0, 3).map(s => s.name) : [];
  });

  protected readonly rows = computed(() =>
    this.lists().map(list => {
      const items = this.store.itemsFor(list.id)();
      return {
        list,
        done: items.filter(i => i.checked).length,
        total: items.length,
        meta: `${LIST_TYPES.find(t => t.id === list.type)?.label ?? ''}${this.occasion(list)}`,
      };
    }),
  );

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

  protected async add(name: string, listId?: string): Promise<void> {
    const targetId = listId ?? this.override()?.id;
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

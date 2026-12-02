import { ChangeDetectionStrategy, Component, ElementRef, computed, effect, inject, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { DICTIONARY } from '../../domain/dictionary';
import { LIST_TYPES, ListItem, SECTIONS, SectionId } from '../../domain/model';
import { normalizeName } from '../../domain/normalize';
import { Suggestion } from '../../domain/suggestions';
import { formatListForWhatsApp } from '../../domain/whatsapp';
import { ShareService } from '../../platform/share.service';
import { ShoppingStore } from '../../state/shopping-store';
import { rankSuggestions } from '../../ui/autocomplete';
import { BottomSheet } from '../../ui/bottom-sheet';
import { ItemRow } from '../../ui/item-row';
import { QuickAddBar } from '../../ui/quick-add-bar';
import { ToastService } from '../../ui/toast.service';
import { CompleteSheet, UncheckedChoice } from './complete-sheet';
import { SuggestionsSheet } from './suggestions-sheet';

type Filter = 'pending' | 'cart';
type Sheet = 'edit' | 'share' | 'menu' | 'rename' | 'template' | 'delete' | 'suggest' | 'forgot' | 'unchecked';

const DICTIONARY_NAMES = DICTIONARY.map(e => e.name);
const HIGHLIGHT_MS = 1500;

@Component({
  selector: 'app-list-detail',
  imports: [RouterLink, BottomSheet, ItemRow, QuickAddBar, SuggestionsSheet, CompleteSheet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './list-detail.html',
  styleUrl: './list-detail.scss',
})
export class ListDetail {
  private readonly store = inject(ShoppingStore);
  private readonly router = inject(Router);
  private readonly shareSvc = inject(ShareService);
  private readonly toast = inject(ToastService);
  private readonly foot = viewChild<ElementRef<HTMLElement>>('foot');
  private readonly addBar = viewChild(QuickAddBar);
  private readonly addWrap = viewChild<ElementRef<HTMLElement>>('addWrap');
  private busy = false;
  private highlightTimer: ReturnType<typeof setTimeout> | undefined;

  protected readonly sections = SECTIONS;
  protected readonly filter = signal<Filter>('pending');
  protected readonly addOpen = signal(false);
  protected readonly sheet = signal<Sheet | null>(null);
  protected readonly text = signal('');
  protected readonly highlightId = signal<string | null>(null);
  protected readonly includeChecked = signal(false);
  protected readonly editing = signal<ListItem | null>(null);
  protected readonly draft = signal({ name: '', quantity: '', note: '', section: 'outros' as SectionId });
  protected readonly nameDraft = signal('');

  private readonly id = toSignal(inject(ActivatedRoute).paramMap.pipe(map(p => p.get('id'))), { initialValue: null });
  protected readonly list = computed(() => this.store.lists().find(l => l.id === this.id()));
  protected readonly readonly = computed(() => this.list()?.status === 'completed');
  protected readonly typeLabel = computed(() => LIST_TYPES.find(t => t.id === this.list()?.type)?.label ?? '');
  private readonly items = computed(() => {
    const id = this.id();
    return id ? this.store.itemsFor(id)() : [];
  });
  protected readonly pending = computed(() => this.items().filter(i => !i.checked));
  protected readonly cart = computed(() => {
    const rank = (i: ListItem) => SECTIONS.findIndex(s => s.id === i.section);
    return this.items().filter(i => i.checked).sort((a, b) => rank(a) - rank(b) || a.order - b.order);
  });
  /** Items shown by the current filter, in section order, grouped under section headings. */
  protected readonly groups = computed(() => {
    const group = (items: ListItem[], heading: boolean) =>
      SECTIONS.map(s => ({ ...s, items: items.filter(i => i.section === s.id), heading }))
        .filter(g => g.items.length)
        .map((g, n) => ({ ...g, key: `${heading ? 'c' : 'p'}-${g.id}`, heading: heading && n === 0 }));
    // A closed list has no filter: everything it kept is shown, still-open items first, then the checked ones.
    if (this.readonly()) return [...group(this.pending(), false), ...group(this.cart(), true)];
    return group(this.filter() === 'cart' ? this.cart() : this.pending(), false);
  });
  protected readonly suggestions = computed(() => {
    const l = this.list();
    return l ? this.store.suggestionsFor(l.id) : [];
  });
  protected readonly quickSuggestions = computed(() =>
    rankSuggestions(this.text(), [...this.store.catalog().values()].map(c => c.name), DICTIONARY_NAMES),
  );

  constructor() {
    // Publish the footer's height as --bar-h so the toast stacks above it (same contract as QuickAddBar).
    effect(onCleanup => {
      const foot = this.foot()?.nativeElement;
      if (!foot || typeof ResizeObserver === 'undefined') return;
      const root = document.documentElement;
      const ro = new ResizeObserver(() => root.style.setProperty(
        '--bar-h', `${Math.round(window.innerHeight - foot.getBoundingClientRect().top)}px`));
      ro.observe(foot);
      onCleanup(() => { ro.disconnect(); root.style.removeProperty('--bar-h'); });
    });
    effect(() => {
      if (this.id() && !this.list()) void this.router.navigateByUrl('/');
    });
  }

  protected toggle(item: ListItem): void {
    if (!this.readonly()) void this.store.toggleItem(item.id);
  }

  protected setFilter(f: Filter): void {
    this.filter.set(f);
  }

  protected toggleAdd(): void {
    const open = !this.addOpen();
    this.addOpen.set(open);
    if (open) {
      // iOS only raises the keyboard for a focus() made synchronously inside the tap, before change detection
      // would lift `inert` from the panel: lift it by hand, then focus.
      const wrap = this.addWrap()?.nativeElement;
      if (wrap) wrap.inert = false;
      this.addBar()?.focus();
    }
  }

  protected openForgot(): void {
    this.sheet.set('forgot');
  }

  protected async add(name: string): Promise<void> {
    const l = this.list();
    if (!l) return;
    try {
      const r = await this.store.addItem(l.id, { name });
      if (r.kind === 'duplicate') {
        // The existing row must be visible to be highlighted: it may be on the other tab.
        this.filter.set(r.existing.checked ? 'cart' : 'pending');
        this.highlight(r.existing.id);
        this.toast.show(`${r.existing.name} já está na lista`);
      }
    } catch {
      this.toast.show(`Não foi possível adicionar “${name}”. Tente de novo.`);
    }
  }

  private highlight(id: string): void {
    clearTimeout(this.highlightTimer);
    this.highlightId.set(id);
    setTimeout(() => document.getElementById(`item-${id}`)?.scrollIntoView?.({ block: 'center', behavior: 'smooth' }));
    this.highlightTimer = setTimeout(() => this.highlightId.set(null), HIGHLIGHT_MS);
  }

  protected openEdit(item: ListItem): void {
    this.editing.set(item);
    this.draft.set({ name: item.name, quantity: item.quantity ?? '', note: item.note ?? '', section: item.section });
    this.sheet.set('edit');
  }

  protected patchDraft(key: 'name' | 'quantity' | 'note' | 'section', e: Event): void {
    this.draft.update(d => ({ ...d, [key]: (e.target as HTMLInputElement).value }));
  }

  private async attempt(fn: () => Promise<void>): Promise<void> {
    try {
      await fn();
    } catch {
      this.toast.show('Algo deu errado. Tente de novo.');
    }
  }

  protected async saveEdit(): Promise<void> {
    const item = this.editing();
    const d = this.draft();
    const name = d.name.trim();
    if (!item || !name) return;
    const dup = this.items().find(i => i.id !== item.id && normalizeName(i.name) === normalizeName(name));
    if (dup) {
      this.toast.show(`${dup.name} já está na lista`);
      return;
    }
    const { quantity: _q, note: _n, ...rest } = item;
    const quantity = d.quantity.trim();
    const note = d.note.trim();
    this.sheet.set(null);
    await this.attempt(() => this.store.updateItem({
      ...rest, name, section: d.section, ...(quantity ? { quantity } : {}), ...(note ? { note } : {}),
    }));
  }

  protected async removeEdited(): Promise<void> {
    const item = this.editing();
    this.sheet.set(null);
    if (item) await this.attempt(() => this.store.deleteItem(item.id));
  }

  protected async share(): Promise<void> {
    const l = this.list();
    if (!l) return;
    this.sheet.set(null);
    const r = await this.shareSvc.shareText(formatListForWhatsApp(l, this.items(), { includeChecked: this.includeChecked() }));
    if (r === 'copied') this.toast.show('Lista copiada — cole no WhatsApp');
    else if (r === 'failed') this.toast.show('Não foi possível compartilhar a lista.');
  }

  protected openNameSheet(kind: 'rename' | 'template'): void {
    this.nameDraft.set(this.list()?.name ?? '');
    this.sheet.set(kind);
  }

  protected async saveName(): Promise<void> {
    const l = this.list();
    const name = this.nameDraft().trim();
    if (!l || !name) return;
    const kind = this.sheet();
    this.sheet.set(null);
    await this.attempt(async () => {
      if (kind === 'rename') await this.store.renameList(l.id, name);
      else {
        await this.store.saveListAsTemplate(l.id, name);
        this.toast.show('Modelo salvo');
      }
    });
  }

  protected async deleteList(): Promise<void> {
    const l = this.list();
    this.sheet.set(null);
    if (!l) return;
    await this.attempt(async () => {
      await this.store.deleteList(l.id);
      this.toast.show('Lista apagada');
    });
  }

  protected async repeat(): Promise<void> {
    const l = this.list();
    if (!l || this.busy) return;
    this.busy = true;
    await this.attempt(async () => {
      const copy = await this.store.createList({ name: l.name, type: l.type, fromListId: l.id });
      await this.router.navigateByUrl(`/lista/${copy.id}`);
    });
    this.busy = false;
  }

  protected addSuggestion(s: Suggestion): void {
    const l = this.list();
    if (l) void this.attempt(async () => { await this.store.addItem(l.id, { name: s.name, section: s.section }); });
  }

  protected dismissSuggestion(s: Suggestion): void {
    const l = this.list();
    if (l) void this.attempt(() => this.store.dismiss(l.id, s));
  }

  protected startComplete(): void {
    if (this.suggestions().length) this.sheet.set('suggest');
    else this.afterSuggestions();
  }

  protected afterSuggestions(): void {
    if (this.pending().length) this.sheet.set('unchecked');
    else void this.finish('keep');
  }

  protected async finish(choice: UncheckedChoice): Promise<void> {
    const l = this.list();
    this.sheet.set(null);
    if (!l || l.status !== 'active' || this.busy) return;
    this.busy = true;
    await this.attempt(async () => {
      await this.store.completeList(l.id, choice);
      this.toast.show('Compra fechada');
      await this.router.navigateByUrl('/');
    });
    this.busy = false;
  }
}

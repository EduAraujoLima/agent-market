import { computed, Injectable, inject, signal } from '@angular/core';
import { ShoppingRepository } from '../data/shopping-repository';
import { BackupData, BackupFile, buildBackup, needsBackupReminder, ParseResult } from '../domain/backup';
import { dismissSuggestion, learnFromAdd, learnFromCompletion, learnSectionChange } from '../domain/catalog';
import { AddItemResult, addItemToList } from '../domain/items';
import {
  CatalogEntry, ListItem, ListType, SectionId, Settings, ShoppingList, Template, TemplateItem,
} from '../domain/model';
import { normalizeName } from '../domain/normalize';
import { resolveQuickAddTarget, resolveQuickAddType } from '../domain/routing';
import { buildFactoryTemplates } from '../domain/seed';
import { computeSuggestions, Suggestion } from '../domain/suggestions';

const EMPTY_SETTINGS: Settings = {
  id: 'settings', firstUseAt: '', installHintDismissed: false, seeded: false, completedCounts: {}, updatedAt: '',
};

@Injectable({ providedIn: 'root' })
export class ShoppingStore {
  private readonly repo = inject(ShoppingRepository);

  private readonly listsSig = signal<ShoppingList[]>([]);
  private readonly allItems = signal<ListItem[]>([]);
  private readonly templatesSig = signal<Template[]>([]);
  private readonly catalogSig = signal<Map<string, CatalogEntry>>(new Map());
  private readonly settingsSig = signal<Settings>(EMPTY_SETTINGS);
  private readonly loaded = signal(false);
  private readonly itemSignals = new Map<string, ReturnType<typeof computed<ListItem[]>>>();

  readonly lists = this.listsSig.asReadonly();
  readonly activeLists = computed(() => this.listsSig().filter(l => l.status === 'active'));
  readonly completedLists = computed(() => this.listsSig().filter(l => l.status === 'completed'));
  readonly templates = this.templatesSig.asReadonly();
  readonly catalog = this.catalogSig.asReadonly();
  readonly settings = this.settingsSig.asReadonly();
  private readonly reminderDismissed = signal(false);
  /** The home banner is dismissed for the rest of the session (memory only). */
  readonly backupReminderDismissed = this.reminderDismissed.asReadonly();
  readonly showBackupReminder = computed(
    () => this.loaded() && needsBackupReminder(this.settingsSig(), new Date()),
  );

  private readonly initErrorSig = signal(false);
  /** True when the local database could not be opened (e.g. IndexedDB blocked in a private tab). */
  readonly initError = this.initErrorSig.asReadonly();

  dismissBackupReminder(): void {
    this.reminderDismissed.set(true);
  }

  async init(): Promise<void> {
    await this.repo.transaction(async () => {
      const existing = await this.repo.getSettings();
      if (existing?.seeded) return;
      const now = this.now();
      await this.repo.putSettings({
        ...EMPTY_SETTINGS, ...existing, firstUseAt: existing?.firstUseAt ?? now, seeded: true, updatedAt: now,
      });
      for (const t of buildFactoryTemplates(now)) await this.repo.putTemplate(this.cloneTemplate(t));
    });
    await this.reload();
    this.loaded.set(true);
  }

  /** Like init(), but never rejects: a failure is exposed through initError so the shell can explain it. */
  async initSafely(): Promise<void> {
    try {
      await this.init();
    } catch {
      this.initErrorSig.set(true);
    }
  }

  async dismissInstallHint(): Promise<void> {
    const now = this.now();
    await this.repo.putSettings({
      ...((await this.repo.getSettings()) ?? this.settingsSig()), installHintDismissed: true, updatedAt: now,
    });
    await this.reload();
  }

  itemsFor(listId: string) {
    let s = this.itemSignals.get(listId);
    if (!s) {
      s = computed(() => this.allItems().filter(i => i.listId === listId).sort((a, b) => a.order - b.order));
      this.itemSignals.set(listId, s);
    }
    return s;
  }

  quickAddTarget(name: string): ShoppingList | null {
    const t = resolveQuickAddTarget(name, this.activeLists(), this.catalogSig());
    return 'list' in t ? t.list : null;
  }

  async quickAdd(name: string, targetListId?: string): Promise<{ result: AddItemResult; list: ShoppingList | null }> {
    if (!name.trim()) return { result: { kind: 'ignored' }, list: null };
    const out = await this.repo.transaction(async () => {
      // Resolve inside the transaction from stored data, so concurrent quick-adds cannot both create "Compras".
      const active = (await this.repo.getLists()).filter(l => l.status === 'active');
      const cat = await this.catalogMap();
      const chosen = targetListId ? active.find(l => l.id === targetListId) : undefined;
      let list = chosen;
      if (!list) {
        const t = resolveQuickAddTarget(name, active, cat);
        list = 'list' in t ? t.list : await this.newList({ name: 'Compras', type: 'mercado' });
      }
      // Learn the type only when the user picked the destination, or routing's wanted type was honored.
      const learnType = !!chosen || list.type === resolveQuickAddType(name, cat);
      return { list, result: await this.addInTx(list, { name }, learnType) };
    });
    await this.reload();
    return { result: out.result, list: this.listsSig().find(l => l.id === out.list.id) ?? out.list };
  }

  async addItem(
    listId: string, input: { name: string; quantity?: string; note?: string; section?: SectionId },
  ): Promise<AddItemResult> {
    const list = this.requireList(listId);
    const result = await this.repo.transaction(() => this.addInTx(list, input));
    await this.reload();
    return result;
  }

  async updateItem(item: ListItem): Promise<void> {
    const now = this.now();
    const old = this.allItems().find(i => i.id === item.id);
    const next: ListItem = { ...item, normalizedName: normalizeName(item.name), updatedAt: now };
    await this.repo.transaction(async () => {
      await this.repo.putItems([next]);
      if (old && old.section !== next.section) {
        await this.repo.putCatalog([learnSectionChange(this.catalogSig().get(next.normalizedName), next, now)]);
      }
      await this.touch(next.listId, now);
    });
    await this.reload();
  }

  async toggleItem(itemId: string): Promise<void> {
    const it = this.allItems().find(i => i.id === itemId);
    if (!it) return;
    const now = this.now();
    await this.repo.transaction(async () => {
      await this.repo.putItems([{ ...it, checked: !it.checked, updatedAt: now }]);
      await this.touch(it.listId, now);
    });
    await this.reload();
  }

  async deleteItem(itemId: string): Promise<void> {
    const it = this.allItems().find(i => i.id === itemId);
    if (!it) return;
    await this.repo.transaction(async () => {
      await this.repo.deleteItems([itemId]);
      await this.touch(it.listId, this.now());
    });
    await this.reload();
  }

  async createList(input: {
    name: string; type: ListType; occasionDate?: string; fromTemplateId?: string; fromListId?: string;
  }): Promise<ShoppingList> {
    const now = this.now();
    const list = await this.repo.transaction(async () => {
      const l = await this.newList(input);
      const tpl = input.fromTemplateId ? this.templatesSig().find(t => t.id === input.fromTemplateId) : undefined;
      const src = tpl
        ? tpl.items.map(i => ({ name: i.name, quantity: i.quantity, section: i.section }))
        : input.fromListId
          ? [...this.itemsFor(input.fromListId)()].map(i => ({
              name: i.name, quantity: i.quantity, note: i.note, section: i.section,
            }))
          : [];
      await this.repo.putItems(src.map((s, order) => this.makeItem(l.id, s, order, now)));
      return l;
    });
    await this.reload();
    return list;
  }

  async renameList(id: string, name: string): Promise<void> {
    const l = this.requireList(id);
    const now = this.now();
    await this.repo.putList({ ...l, name: name.trim() || l.name, updatedAt: now, lastUsedAt: now });
    await this.reload();
  }

  async deleteList(id: string): Promise<void> {
    await this.repo.deleteList(id);
    this.itemSignals.delete(id);
    await this.reload();
  }

  async completeList(id: string, unchecked: 'move' | 'keep' | 'discard'): Promise<{ movedToListId?: string }> {
    const now = this.now();
    const movedToListId = await this.repo.transaction(async () => {
      const list = await this.repo.getList(id);
      if (!list || list.status !== 'active') return undefined;
      const items = (await this.repo.getItems(id)).sort((a, b) => a.order - b.order);
      const open = items.filter(i => !i.checked);
      await this.repo.putList({ ...list, status: 'completed', completedAt: now, updatedAt: now, lastUsedAt: now });
      const s = (await this.repo.getSettings()) ?? this.settingsSig();
      await this.repo.putSettings({
        ...s, updatedAt: now,
        completedCounts: { ...s.completedCounts, [list.type]: (s.completedCounts[list.type] ?? 0) + 1 },
      });
      await this.repo.putCatalog(learnFromCompletion(await this.catalogMap(), items.filter(i => i.checked), list.type, now));
      if (!open.length || unchecked === 'keep') return undefined;
      await this.repo.deleteItems(open.map(i => i.id));
      if (unchecked === 'discard') return undefined;
      const target = await this.newList({ name: list.name, type: list.type, occasionDate: list.occasionDate });
      await this.repo.putItems(open.map((i, order) => this.makeItem(target.id, i, order, now)));
      return target.id;
    });
    await this.reload();
    return movedToListId ? { movedToListId } : {};
  }

  suggestionsFor(listId: string): Suggestion[] {
    const list = this.requireList(listId);
    return computeSuggestions(
      list.type, this.itemsFor(listId)(), [...this.catalogSig().values()],
      this.settingsSig().completedCounts[list.type] ?? 0, this.now(),
    );
  }

  async dismiss(listId: string, s: Suggestion): Promise<void> {
    const list = this.requireList(listId);
    const entry = this.catalogSig().get(normalizeName(s.name));
    await this.repo.putCatalog([dismissSuggestion(entry, s.name, s.section, list.type, this.now())]);
    await this.reload();
  }

  async saveListAsTemplate(listId: string, name: string): Promise<Template> {
    const list = this.requireList(listId);
    const now = this.now();
    const items: TemplateItem[] = this.itemsFor(listId)().map(i => ({
      name: i.name, ...(i.quantity ? { quantity: i.quantity } : {}), section: i.section,
    }));
    const t: Template = {
      id: crypto.randomUUID(), name: name.trim(), type: list.type, items, builtIn: false, createdAt: now, updatedAt: now,
    };
    await this.repo.putTemplate(t);
    await this.reload();
    return t;
  }

  async upsertTemplate(t: Template): Promise<void> {
    await this.repo.putTemplate({ ...this.cloneTemplate(t), updatedAt: this.now() });
    await this.reload();
  }

  async deleteTemplate(id: string): Promise<void> {
    await this.repo.deleteTemplate(id);
    await this.reload();
  }

  /** The catalog id is the normalized name, so renaming re-keys (and merges into) the entry. */
  async renameCatalogEntry(id: string, name: string): Promise<void> {
    const trimmed = name.trim();
    if (!trimmed) return;
    const newId = normalizeName(trimmed);
    await this.repo.transaction(async () => {
      const cat = await this.catalogMap();
      const e = cat.get(id);
      if (!e) return;
      const target = newId !== id ? cat.get(newId) : undefined;
      const now = this.now();
      let merged: CatalogEntry = { ...e, id: newId, name: trimmed, updatedAt: now };
      if (target) {
        const counts: CatalogEntry['purchaseCounts'] = { ...target.purchaseCounts };
        for (const [t, c] of Object.entries(e.purchaseCounts) as [ListType, number][]) {
          counts[t] = (counts[t] ?? 0) + c;
        }
        const last = [e.lastPurchasedAt, target.lastPurchasedAt].filter((x): x is string => !!x).sort().pop();
        merged = {
          ...target, name: trimmed, purchaseCounts: counts, section: target.section,
          dismissedFor: [...new Set([...target.dismissedFor, ...e.dismissedFor])],
          ...(last ? { lastPurchasedAt: last } : {}), updatedAt: now,
        };
      }
      if (newId !== id) await this.repo.deleteCatalogEntry(id);
      await this.repo.putCatalog([merged]);
    });
    await this.reload();
  }

  async setCatalogSection(id: string, s: SectionId): Promise<void> {
    const e = this.catalogSig().get(id);
    if (!e) return;
    await this.repo.putCatalog([{ ...e, section: s, updatedAt: this.now() }]);
    await this.reload();
  }

  async deleteCatalogEntry(id: string): Promise<void> {
    await this.repo.deleteCatalogEntry(id);
    await this.reload();
  }

  /** Builds the backup file without touching stored data; call markBackupDone() once it was actually saved. */
  async exportBackup(): Promise<BackupFile> {
    const now = this.now();
    const snap = this.snapshot();
    return buildBackup({ ...snap, settings: { ...snap.settings, lastBackupAt: now } }, now);
  }

  async markBackupDone(): Promise<void> {
    const now = this.now();
    await this.repo.putSettings({ ...((await this.repo.getSettings()) ?? this.settingsSig()), lastBackupAt: now, updatedAt: now });
    await this.reload();
  }

  async importBackup(data: ParseResult & { ok: true }): Promise<void> {
    await this.repo.replaceAll(data.data);
    this.itemSignals.clear();
    await this.reload();
  }

  private snapshot(): BackupData {
    return {
      lists: this.listsSig(), items: this.allItems(), templates: this.templatesSig(),
      catalog: [...this.catalogSig().values()], settings: this.settingsSig(),
    };
  }

  private async reload(): Promise<void> {
    const [lists, items, templates, catalog, settings] = await Promise.all([
      this.repo.getLists(), this.repo.getAllItems(), this.repo.getTemplates(), this.repo.getCatalog(),
      this.repo.getSettings(),
    ]);
    this.listsSig.set(lists);
    this.allItems.set(items);
    this.templatesSig.set(templates);
    this.catalogSig.set(new Map(catalog.map(c => [c.id, c])));
    this.settingsSig.set(settings ?? EMPTY_SETTINGS);
  }

  private async catalogMap(): Promise<Map<string, CatalogEntry>> {
    return new Map((await this.repo.getCatalog()).map(c => [c.id, c]));
  }

  private now(): string {
    return new Date().toISOString();
  }

  private requireList(id: string): ShoppingList {
    const l = this.listsSig().find(x => x.id === id);
    if (!l) throw new Error(`List not found: ${id}`);
    return l;
  }

  private cloneTemplate(t: Template): Template {
    return { ...t, items: t.items.map(i => ({ ...i })) };
  }

  private async newList(input: { name: string; type: ListType; occasionDate?: string }): Promise<ShoppingList> {
    const now = this.now();
    const l: ShoppingList = {
      id: crypto.randomUUID(), name: input.name.trim() || 'Nova lista', type: input.type,
      ...(input.occasionDate ? { occasionDate: input.occasionDate } : {}),
      status: 'active', createdAt: now, updatedAt: now, lastUsedAt: now,
    };
    await this.repo.putList(l);
    return l;
  }

  private makeItem(
    listId: string, s: { name: string; quantity?: string; note?: string; section: SectionId }, order: number, now: string,
  ): ListItem {
    return {
      id: crypto.randomUUID(), listId, name: s.name, normalizedName: normalizeName(s.name),
      ...(s.quantity ? { quantity: s.quantity } : {}), ...(s.note ? { note: s.note } : {}),
      section: s.section, checked: false, order, createdAt: now, updatedAt: now,
    };
  }

  private async touch(listId: string, now: string): Promise<void> {
    const l = this.listsSig().find(x => x.id === listId) ?? await this.repo.getList(listId);
    if (l) await this.repo.putList({ ...l, lastUsedAt: now, updatedAt: now });
  }

  /** Adds an item inside an open transaction; learns from the add and touches the list. */
  private async addInTx(
    list: ShoppingList, input: { name: string; quantity?: string; note?: string; section?: SectionId },
    learnType = true,
  ): Promise<AddItemResult> {
    const now = this.now();
    const existing = await this.repo.getItems(list.id);
    const cat = await this.catalogMap();
    const res = addItemToList(input, list, existing, cat, now, () => crypto.randomUUID());
    if (res.kind === 'ignored') return res;
    if (res.kind === 'added') {
      const note = input.note?.trim();
      const item = note ? { ...res.item, note } : res.item;
      await this.repo.putItems([item]);
      await this.repo.putCatalog([learnFromAdd(cat, item, list.type, now, learnType)]);
      res.item = item;
    }
    const l = await this.repo.getList(list.id);
    if (l) await this.repo.putList({ ...l, lastUsedAt: now, updatedAt: now });
    return res;
  }
}

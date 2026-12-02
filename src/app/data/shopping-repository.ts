import { Inject, Injectable, InjectionToken } from '@angular/core';
import type { CatalogEntry, ListItem, Settings, ShoppingList, Template } from '../domain/model';
import { DEFAULT_DB_NAME, ListaMercadoDb } from './db';

export const DB_NAME = new InjectionToken<string>('DB_NAME', {
  providedIn: 'root',
  factory: () => DEFAULT_DB_NAME,
});

export interface AllData {
  lists: ShoppingList[];
  items: ListItem[];
  templates: Template[];
  catalog: CatalogEntry[];
  settings: Settings;
}

@Injectable({ providedIn: 'root' })
export class ShoppingRepository {
  private readonly db: ListaMercadoDb;

  constructor(@Inject(DB_NAME) readonly dbName: string = DEFAULT_DB_NAME) {
    this.db = new ListaMercadoDb(dbName);
  }

  close(): void {
    this.db.close();
  }

  getLists(): Promise<ShoppingList[]> {
    return this.db.lists.toArray();
  }
  getList(id: string): Promise<ShoppingList | undefined> {
    return this.db.lists.get(id);
  }
  async putList(l: ShoppingList): Promise<void> {
    await this.db.lists.put(l);
  }
  deleteList(id: string): Promise<void> {
    return this.db.transaction('rw', this.db.lists, this.db.items, async () => {
      await this.db.items.where('listId').equals(id).delete();
      await this.db.lists.delete(id);
    });
  }

  getItems(listId: string): Promise<ListItem[]> {
    return this.db.items.where('listId').equals(listId).toArray();
  }
  getAllItems(): Promise<ListItem[]> {
    return this.db.items.toArray();
  }
  async putItems(items: ListItem[]): Promise<void> {
    await this.db.items.bulkPut(items);
  }
  deleteItems(ids: string[]): Promise<void> {
    return this.db.items.bulkDelete(ids);
  }

  getTemplates(): Promise<Template[]> {
    return this.db.templates.toArray();
  }
  async putTemplate(t: Template): Promise<void> {
    await this.db.templates.put(t);
  }
  deleteTemplate(id: string): Promise<void> {
    return this.db.templates.delete(id);
  }

  getCatalog(): Promise<CatalogEntry[]> {
    return this.db.catalog.toArray();
  }
  async putCatalog(entries: CatalogEntry[]): Promise<void> {
    await this.db.catalog.bulkPut(entries);
  }
  deleteCatalogEntry(id: string): Promise<void> {
    return this.db.catalog.delete(id);
  }

  getSettings(): Promise<Settings | undefined> {
    return this.db.settings.get('settings');
  }
  async putSettings(s: Settings): Promise<void> {
    await this.db.settings.put(s);
  }

  /** Read-write transaction over all tables; nested repository calls join it. */
  transaction<T>(fn: () => Promise<T>): Promise<T> {
    const { lists, items, templates, catalog, settings } = this.db;
    return this.db.transaction('rw', [lists, items, templates, catalog, settings], fn);
  }

  /** Atomically replaces all data; on any failure the previous data is untouched. */
  replaceAll(data: AllData): Promise<void> {
    return this.transaction(async () => {
      await Promise.all([
        this.db.lists.clear(),
        this.db.items.clear(),
        this.db.templates.clear(),
        this.db.catalog.clear(),
        this.db.settings.clear(),
      ]);
      await this.db.lists.bulkPut(data.lists);
      await this.db.items.bulkPut(data.items);
      await this.db.templates.bulkPut(data.templates);
      await this.db.catalog.bulkPut(data.catalog);
      await this.db.settings.put(data.settings);
    });
  }
}

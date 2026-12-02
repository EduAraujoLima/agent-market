import Dexie, { type Table } from 'dexie';
import type { CatalogEntry, ListItem, Settings, ShoppingList, Template } from '../domain/model';

export const DEFAULT_DB_NAME = 'lista-mercado';

export class ListaMercadoDb extends Dexie {
  lists!: Table<ShoppingList, string>;
  items!: Table<ListItem, string>;
  templates!: Table<Template, string>;
  catalog!: Table<CatalogEntry, string>;
  settings!: Table<Settings, string>;

  constructor(name: string = DEFAULT_DB_NAME) {
    super(name);
    this.version(1).stores({
      lists: 'id,status,type,lastUsedAt',
      items: 'id,listId',
      templates: 'id',
      catalog: 'id',
      settings: 'id',
    });
  }
}

export type ListType = 'mercado' | 'farmacia' | 'feira' | 'casa' | 'outro';
export type SectionId =
  | 'hortifruti' | 'padaria' | 'acougue' | 'frios' | 'mercearia' | 'bebidas'
  | 'congelados' | 'limpeza' | 'higiene' | 'pet' | 'outros';

export const LIST_TYPES: readonly { id: ListType; label: string; icon: string }[] = [
  { id: 'mercado', label: 'Mercado', icon: '🛒' },
  { id: 'farmacia', label: 'Farmácia', icon: '💊' },
  { id: 'feira', label: 'Feira/Hortifrúti', icon: '🥬' },
  { id: 'casa', label: 'Casa/Utilidades', icon: '🏠' },
  { id: 'outro', label: 'Outro', icon: '📝' },
];

export const SECTIONS: readonly { id: SectionId; label: string; icon: string }[] = [
  { id: 'hortifruti', label: 'Hortifrúti', icon: '🥬' },
  { id: 'padaria', label: 'Padaria', icon: '🥖' },
  { id: 'acougue', label: 'Açougue/Peixaria', icon: '🥩' },
  { id: 'frios', label: 'Frios e Laticínios', icon: '🧀' },
  { id: 'mercearia', label: 'Mercearia', icon: '🥫' },
  { id: 'bebidas', label: 'Bebidas', icon: '🥤' },
  { id: 'congelados', label: 'Congelados', icon: '🧊' },
  { id: 'limpeza', label: 'Limpeza', icon: '🧴' },
  { id: 'higiene', label: 'Higiene', icon: '🧼' },
  { id: 'pet', label: 'Pet', icon: '🐾' },
  { id: 'outros', label: 'Outros', icon: '📦' },
];

export interface ShoppingList {
  id: string;
  name: string;
  type: ListType;
  occasionDate?: string; // YYYY-MM-DD
  status: 'active' | 'completed';
  createdAt: string;
  updatedAt: string;
  lastUsedAt: string;
  completedAt?: string;
}

export interface ListItem {
  id: string;
  listId: string;
  name: string;
  normalizedName: string;
  quantity?: string;
  note?: string;
  section: SectionId;
  checked: boolean;
  order: number;
  createdAt: string;
  updatedAt: string;
}

export interface TemplateItem {
  name: string;
  quantity?: string;
  section: SectionId;
}

export interface Template {
  id: string;
  name: string;
  type: ListType;
  items: TemplateItem[];
  builtIn: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CatalogEntry {
  id: string; // = normalizedName
  name: string;
  section: SectionId;
  preferredType?: ListType;
  purchaseCounts: Partial<Record<ListType, number>>;
  lastPurchasedAt?: string;
  dismissedFor: ListType[];
  updatedAt: string;
}

export interface Settings {
  id: 'settings';
  firstUseAt: string;
  lastBackupAt?: string;
  installHintDismissed: boolean;
  seeded: boolean;
  completedCounts: Partial<Record<ListType, number>>;
  updatedAt: string;
}

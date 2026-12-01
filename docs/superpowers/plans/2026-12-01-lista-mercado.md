# Lista de Mercado — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An offline-first Angular PWA for one person's shopping lists (by type and occasion) with instant quick-add, anti-forgetting suggestions, WhatsApp sharing, and file backup. Deployed to Cloudflare Pages.

**Architecture:** All data lives in IndexedDB (Dexie), behind a single `ShoppingRepository`. The domain rules are pure functions in `src/app/domain/` and are unit-tested without Angular: name normalization, section inference, quick-add routing, catalog learning, suggestions, WhatsApp text, and the backup format. A signals-based `ShoppingStore` orchestrates the repository and domain for the standalone feature components. `@angular/service-worker` gives offline support and update prompts.

**Tech Stack:** Angular 22 (standalone, signals, zoneless default), Dexie 4, Vitest via `ng test` (Angular unit-test builder) + `fake-indexeddb`, Playwright for one offline smoke test, plain SCSS (no UI library), Cloudflare Pages.

**Spec:** `docs/superpowers/specs/2026-12-01-lista-mercado-design.md`

## Global Constraints

- The UI is entirely in **pt-BR**. Code identifiers are in English.
- No backend, no login, and no network calls at runtime besides loading the app itself.
- After the first visit, every feature works offline.
- Every entity has a client-generated UUID (`crypto.randomUUID()`) and `updatedAt` (ISO string). This is the "door open to C" requirement.
- All persistence goes through `ShoppingRepository`. Components and the store never touch Dexie directly.
- List types: `mercado` 🛒 Mercado, `farmacia` 💊 Farmácia, `feira` 🥬 Feira/Hortifrúti, `casa` 🏠 Casa/Utilidades, `outro` 📝 Outro.
- Sections, in this display order: `hortifruti` 🥬 Hortifrúti, `padaria` 🥖 Padaria, `acougue` 🥩 Açougue/Peixaria, `frios` 🧀 Frios e Laticínios, `mercearia` 🥫 Mercearia, `bebidas` 🥤 Bebidas, `congelados` 🧊 Congelados, `limpeza` 🧴 Limpeza, `higiene` 🧼 Higiene, `pet` 🐾 Pet, `outros` 📦 Outros.
- Adding an item from quick-add takes ≤ 3 taps, and the only required field is the name.
- The app never reloads itself on update. It shows "Nova versão disponível — atualizar" and waits.
- Backup file name: `lista-mercado-backup-AAAA-MM-DD.json` (local date), `formatVersion: 1`.
- Backup reminder threshold: 14 days. Suggestions: at most 10. "Frequent" means `purchaseCounts[type] >= 2`. Dictionary basics are seeded while `completedCounts[type] < 3`.
- Touch targets ≥ 44px. Light and dark themes follow `prefers-color-scheme`.

## Review Focus

1. **Accent, case, and spacing variants** ("Açúcar", "acucar ", "AÇÚCAR") must count as the same item for dedupe, catalog lookup, and dictionary lookup. Pinned in Task 2 (`normalizeName`) and Task 4 (`addItemToList` dedupe).
2. **A corrupt, foreign, or newer-version backup file** must be rejected with a message, and existing data must stay untouched. Pinned in Task 8 (`parseBackup`) and Task 3 (`replaceAll` is transactional).
3. **Quick-add when there are no active lists** (fresh install, or everything completed) creates "Compras" (mercado) and adds the item there, instead of failing. Pinned in Task 5 and Task 9.
4. **The share sheet is cancelled or unavailable.** If the user cancels (`AbortError`), the app shows no error and does not copy anything. If sharing is unavailable, it copies the text and shows a toast. Pinned in Task 7.
5. **A blank or whitespace-only item name** is ignored and never creates an empty item. Pinned in Task 4.

---

## File Structure

```
angular.json, package.json, tsconfig*.json           (scaffold)
public/_headers, public/_redirects                   Cloudflare Pages config
public/manifest.webmanifest, public/icons/*          PWA
ngsw-config.json
src/index.html                                       apple meta tags, lang="pt-BR"
src/styles.scss                                      tokens, light/dark, base
src/app/app.config.ts, app.routes.ts, app.ts
src/app/domain/
  model.ts            types + LIST_TYPES + SECTIONS metadata
  normalize.ts        normalizeName
  dictionary.ts       DICTIONARY data + lookupDictionary + inferSection
  seed.ts             factory templates
  catalog.ts          catalog learning (pure)
  items.ts            addItemToList (pure dedupe/build)
  routing.ts          resolveQuickAddTarget (pure)
  suggestions.ts      computeSuggestions (pure)
  whatsapp.ts         formatListForWhatsApp (pure)
  backup.ts           buildBackup, parseBackup, backupFileName, needsBackupReminder
src/app/data/
  db.ts               Dexie schema
  shopping-repository.ts
src/app/platform/
  share.service.ts    shareText, shareFile (Web Share + fallbacks)
  pwa.service.ts      update prompt, install hint, storage.persist
src/app/state/shopping-store.ts
src/app/ui/           toast, bottom-sheet, quick-add-bar, item-row
src/app/features/
  home/  list-detail/  new-list/  templates/  template-editor/  history/  settings/
e2e/smoke.spec.ts, playwright.config.ts
README.md
```

Unit tests sit next to their source as `*.spec.ts`.

---

### Task 1: Scaffold the project, PWA, and test tooling

**Files:**
- Create: Angular workspace at repo root (`package.json` name `lista-mercado`), `ngsw-config.json`, `public/manifest.webmanifest`, `src/test-setup.ts`
- Modify: `src/index.html`, `angular.json` (test `setupFiles`)

**Interfaces:**
- Produces: a working `npm test`, `npm run build`, and `npm start`. `src/test-setup.ts` imports `fake-indexeddb/auto`.

- [ ] **Step 1:** Run `npx -y @angular/cli@22 new lista-mercado --directory . --routing --style=scss --ssr=false --skip-git --defaults`. Then run `npx ng add @angular/pwa --skip-confirmation` and `npm i dexie && npm i -D fake-indexeddb @playwright/test`.
- [ ] **Step 2:** Configure the files:
  - `src/index.html`: `lang="pt-BR"`, `<title>Lista de Mercado</title>`, `apple-mobile-web-app-capable=yes`, `apple-mobile-web-app-status-bar-style=default`, `apple-mobile-web-app-title="Mercado"`, `apple-touch-icon` → `icons/icon-192x192.png`, `viewport-fit=cover`.
  - Manifest: `name: "Lista de Mercado"`, `short_name: "Mercado"`, `lang: "pt-BR"`, `display: "standalone"`, `start_url: "./"`.
  - Add `src/test-setup.ts` to the test builder's `setupFiles`.
- [ ] **Step 3:** Replace the generated `app.spec.ts` with a single test: `App` creates and renders a `<router-outlet>`. Run `npm test -- --watch=false`. Expected: 1 passing test.
- [ ] **Step 4:** Run `npm run build`. Expected: success, and `dist/lista-mercado/browser/ngsw-worker.js` exists.
- [ ] **Step 5:** Commit: `chore: scaffold Angular PWA with Vitest and Dexie`.

### Task 2: Domain model, normalization, dictionary, factory templates

**Files:**
- Create: `src/app/domain/model.ts`, `normalize.ts`, `dictionary.ts`, `seed.ts` + specs for `normalize`, `dictionary`, `seed`

**Interfaces:**
- Produces (`model.ts`):
```ts
export type ListType = 'mercado'|'farmacia'|'feira'|'casa'|'outro';
export type SectionId = 'hortifruti'|'padaria'|'acougue'|'frios'|'mercearia'|'bebidas'|'congelados'|'limpeza'|'higiene'|'pet'|'outros';
export const LIST_TYPES: readonly { id: ListType; label: string; icon: string }[];   // order + values from Global Constraints
export const SECTIONS: readonly { id: SectionId; label: string; icon: string }[];    // display order from Global Constraints
export interface ShoppingList { id: string; name: string; type: ListType; occasionDate?: string /* YYYY-MM-DD */; status: 'active'|'completed'; createdAt: string; updatedAt: string; lastUsedAt: string; completedAt?: string; }
export interface ListItem { id: string; listId: string; name: string; normalizedName: string; quantity?: string; note?: string; section: SectionId; checked: boolean; order: number; createdAt: string; updatedAt: string; }
export interface TemplateItem { name: string; quantity?: string; section: SectionId; }
export interface Template { id: string; name: string; type: ListType; items: TemplateItem[]; builtIn: boolean; createdAt: string; updatedAt: string; }
export interface CatalogEntry { id: string /* = normalizedName */; name: string; section: SectionId; preferredType?: ListType; purchaseCounts: Partial<Record<ListType, number>>; lastPurchasedAt?: string; dismissedFor: ListType[]; updatedAt: string; }
export interface Settings { id: 'settings'; firstUseAt: string; lastBackupAt?: string; installHintDismissed: boolean; seeded: boolean; completedCounts: Partial<Record<ListType, number>>; updatedAt: string; }
```
- `normalizeName(name: string): string`
- `interface DictionaryEntry { name: string; section: SectionId; defaultType: ListType; basic: boolean }`, `DICTIONARY: readonly DictionaryEntry[]`, `lookupDictionary(name: string): DictionaryEntry | undefined`, `inferSection(name: string, catalog: ReadonlyMap<string, CatalogEntry>): SectionId`
- `buildFactoryTemplates(now: string): Template[]`

- [ ] **Step 1: Write failing tests**
  - `normalizeName`: `'  Açúcar   Refinado '` → `'acucar refinado'`; `'AÇÚCAR'` === `normalizeName('acucar')`; `'   '` → `''`.
  - `lookupDictionary('Dipirona')?.defaultType` → `'farmacia'`; `lookupDictionary('sabonete')` → `{section:'higiene', defaultType:'mercado'}`; plural fallback: `lookupDictionary('Tomates')?.name` → `'Tomate'`; `lookupDictionary('xyzabc')` → `undefined`.
  - `inferSection`: a catalog entry wins over the dictionary (`detergente` in the catalog as `outros` → `'outros'`); dictionary only → `'limpeza'`; unknown → `'outros'`.
  - Dictionary integrity: every list type except `outro` has ≥ 8 entries with `basic: true`, and there are no duplicate normalized names.
  - `buildFactoryTemplates`: returns exactly "Primeira compra da casa" (mercado, ≥ 30 items covering mercearia, limpeza, higiene, and at least one utensil item under `outros`) and "Reposição da semana" (mercado). Both have `builtIn: true`.
- [ ] **Step 2:** Run `npm test -- --watch=false`. Expected: FAIL (modules missing).
- [ ] **Step 3:** Implement the pieces:
  - `normalizeName`: NFD + strip combining marks, lowercase, trim, collapse whitespace.
  - `lookupDictionary`: exact normalized match first, then retry with a trailing `s` removed.
  - `DICTIONARY`: ~150 common Brazilian household items. The builder chooses the content.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit: `feat(domain): model, normalization, dictionary, factory templates`.

### Task 3: Dexie database and ShoppingRepository

**Files:**
- Create: `src/app/data/db.ts`, `src/app/data/shopping-repository.ts`, `shopping-repository.spec.ts`

**Interfaces:**
- Consumes: the `model.ts` types.
- Produces: `@Injectable({providedIn:'root'}) class ShoppingRepository`:
```ts
getLists(): Promise<ShoppingList[]>;  getList(id: string): Promise<ShoppingList|undefined>;
putList(l: ShoppingList): Promise<void>;  deleteList(id: string): Promise<void>; // also deletes its items
getItems(listId: string): Promise<ListItem[]>;  getAllItems(): Promise<ListItem[]>;
putItems(items: ListItem[]): Promise<void>;  deleteItems(ids: string[]): Promise<void>;
getTemplates(): Promise<Template[]>;  putTemplate(t: Template): Promise<void>;  deleteTemplate(id: string): Promise<void>;
getCatalog(): Promise<CatalogEntry[]>;  putCatalog(entries: CatalogEntry[]): Promise<void>;  deleteCatalogEntry(id: string): Promise<void>;
getSettings(): Promise<Settings|undefined>;  putSettings(s: Settings): Promise<void>;
transaction<T>(fn: () => Promise<T>): Promise<T>;   // rw over all tables
replaceAll(data: { lists: ShoppingList[]; items: ListItem[]; templates: Template[]; catalog: CatalogEntry[]; settings: Settings }): Promise<void>;
```
- Dexie DB name `lista-mercado`, version 1. Tables: `lists: 'id,status,type,lastUsedAt'`, `items: 'id,listId'`, `templates: 'id'`, `catalog: 'id'`, `settings: 'id'`.
- The constructor accepts an optional DB name, so each test can use a fresh DB.

- [ ] **Step 1: Write failing tests:** a list round-trip; `deleteList` removes its items; `getItems` filters by `listId`. For `replaceAll`, use a `putList` spy (or an invalid record that makes a mid-transaction write throw). If any write throws, the previous data is fully intact; after a successful run, only the new data exists.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement with Dexie. `replaceAll` clears and bulk-puts all tables inside one `db.transaction('rw', ...)`.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit: `feat(data): Dexie repository with transactional replaceAll`.

### Task 4: Adding items and catalog learning (pure)

**Files:**
- Create: `src/app/domain/items.ts`, `src/app/domain/catalog.ts` + specs

**Interfaces:**
- Consumes: `normalizeName`, `inferSection`, the types.
- Produces:
```ts
// items.ts
export type AddItemResult = { kind: 'added'; item: ListItem } | { kind: 'duplicate'; existing: ListItem } | { kind: 'ignored' };
export function addItemToList(input: { name: string; quantity?: string; section?: SectionId }, list: ShoppingList, existing: ListItem[], catalog: ReadonlyMap<string, CatalogEntry>, now: string, newId: () => string): AddItemResult;
// catalog.ts
export function learnFromAdd(catalog: ReadonlyMap<string, CatalogEntry>, item: ListItem, listType: ListType, now: string): CatalogEntry;
export function learnSectionChange(entry: CatalogEntry | undefined, item: ListItem, now: string): CatalogEntry;
export function learnFromCompletion(catalog: ReadonlyMap<string, CatalogEntry>, checked: ListItem[], listType: ListType, now: string): CatalogEntry[];
export function dismissSuggestion(entry: CatalogEntry | undefined, name: string, section: SectionId, type: ListType, now: string): CatalogEntry;
```

- [ ] **Step 1: Write failing tests**
  - `addItemToList` with `'   '` → `{kind:'ignored'}`.
  - `'Açúcar'` when the list has `'acucar'` → `{kind:'duplicate', existing}`. The same name checked in the list still counts as a duplicate.
  - `'Detergente'` → added with section `limpeza`, `checked:false`, `order` = max existing + 1, trimmed name.
  - An explicit `section` wins over inference.
  - `learnFromAdd` sets `preferredType` to the list's type, the latest display name, and the section, and keeps existing `purchaseCounts`.
  - `learnFromCompletion` increments `purchaseCounts[type]` by 1 per checked item and sets `lastPurchasedAt = now`. It creates missing entries.
  - `dismissSuggestion` adds the type to `dismissedFor` without duplicating it.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement the functions with the signatures above.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit: `feat(domain): item add with dedupe and catalog learning`.

### Task 5: Quick-add routing (pure)

**Files:**
- Create: `src/app/domain/routing.ts` + spec

**Interfaces:**
- Produces: `resolveQuickAddTarget(name: string, activeLists: ShoppingList[], catalog: ReadonlyMap<string, CatalogEntry>): { list: ShoppingList } | { createDefault: { name: 'Compras'; type: 'mercado' } }`

The item type is the catalog's `preferredType`, else the dictionary's `defaultType`, else none. If the type is known and an active list of that type exists, the target is the list of that type with the highest `lastUsedAt`. Otherwise it is the active list with the highest `lastUsedAt`. With no active lists, the result is `createDefault`.

- [ ] **Step 1: Write failing tests**
  - `'dipirona'` with active Mercado (newer) and Farmácia (older) lists → Farmácia.
  - The catalog `preferredType: 'casa'` beats the dictionary.
  - Unknown item → the most recently used list.
  - A known type with no list of that type → the most recently used list.
  - `[]` → `createDefault` (Review Focus 3).
  - An empty name with active lists → the most recently used list.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement `resolveQuickAddTarget`.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit: `feat(domain): quick-add destination routing`.

### Task 6: Anti-forgetting suggestions (pure)

**Files:**
- Create: `src/app/domain/suggestions.ts` + spec

**Interfaces:**
- Produces: `interface Suggestion { name: string; section: SectionId; reason: 'frequent' | 'basic' }`, `computeSuggestions(type: ListType, listItems: ListItem[], catalog: CatalogEntry[], completedCount: number, now: string): Suggestion[]`

The algorithm:
- Exclude any item whose normalized name is already in `listItems` (checked or not), and any item with `type` in its `dismissedFor`.
- Frequent: catalog entries with `purchaseCounts[type] >= 2`, sorted by count descending, then by `lastPurchasedAt` ascending (longest since last purchase first).
- If `completedCount < 3`, append dictionary entries with `basic && defaultType === type` that are not already included. A catalog entry dismissed for this type still excludes its dictionary twin.
- Cap the result at 10.

- [ ] **Step 1: Write failing tests**
  - Frequent ordering.
  - An item in the list is excluded even when checked.
  - Dismissed items are excluded, including their dictionary basics.
  - With `completedCount = 0` and an empty catalog, the result is basics of that type only, length ≤ 10.
  - With `completedCount = 3`, no basics are returned.
  - The cap is 10 even with 15 frequent items.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement `computeSuggestions`.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit: `feat(domain): anti-forgetting suggestions with first-home basics`.

### Task 7: WhatsApp text and share service

**Files:**
- Create: `src/app/domain/whatsapp.ts`, `src/app/platform/share.service.ts` + specs

**Interfaces:**
- Produces:
  - `formatListForWhatsApp(list: ShoppingList, items: ListItem[], opts: { includeChecked: boolean }): string`
  - `ShareService.shareText(text: string): Promise<'shared'|'copied'|'cancelled'|'failed'>`
  - `ShareService.shareFile(file: File): Promise<'shared'|'downloaded'|'cancelled'>`

- [ ] **Step 1: Write failing tests**
  - For list "Compra da semana" (mercado) with Tomate (qty "4", hortifruti), Cebola (hortifruti), Detergente (limpeza), the output is exactly:
    ```
    🛒 Compra da semana
    🥬 Hortifrúti
    ☐ Tomate (4)
    ☐ Cebola
    🧴 Limpeza
    ☐ Detergente
    ```
    Items follow section display order, then `order`. A note renders as `☐ Name — note`. With `occasionDate: '2026-12-12'`, the header becomes `🛒 Churrasco · 12/12`.
  - With `includeChecked: true`, checked items are appended after a line `✅ No carrinho` as `☑ Name`. With `false`, they are omitted, and a section with only checked items is omitted too.
  - `shareText` (stub `navigator`):
    - `share` resolves → `'shared'`.
    - `share` rejects with `DOMException('','AbortError')` → `'cancelled'`, and the clipboard is not called (Review Focus 4).
    - No `share` → `clipboard.writeText` is called → `'copied'`.
  - `shareFile`:
    - `canShare({files})` true → `'shared'`.
    - `canShare` false → an anchor download is triggered → `'downloaded'`.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement. `ShareService` reads `navigator` through an injectable `NAVIGATOR` token (default `globalThis.navigator`), so the tests can stub it.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit: `feat: WhatsApp formatting and share service with fallbacks`.

### Task 8: Backup format

**Files:**
- Create: `src/app/domain/backup.ts` + spec

**Interfaces:**
- Produces:
```ts
export const BACKUP_FORMAT_VERSION = 1;
export interface BackupFile { formatVersion: 1; exportedAt: string; lists: (ShoppingList & { items: ListItem[] })[]; templates: Template[]; catalog: CatalogEntry[]; settings: Settings; }
export function buildBackup(data: { lists: ShoppingList[]; items: ListItem[]; templates: Template[]; catalog: CatalogEntry[]; settings: Settings }, now: string): BackupFile;
export type ParseResult = { ok: true; data: { lists: ShoppingList[]; items: ListItem[]; templates: Template[]; catalog: CatalogEntry[]; settings: Settings }; summary: { lists: number; templates: number; catalog: number } } | { ok: false; error: string };
export function parseBackup(text: string): ParseResult;
export function backupFileName(now: Date): string;              // local date
export function needsBackupReminder(settings: Settings, now: Date): boolean; // (lastBackupAt ?? firstUseAt) older than 14 days
```

- [ ] **Step 1: Write failing tests**
  - Round trip: `parseBackup(JSON.stringify(buildBackup(d)))` gives back `d`, with items flattened.
  - Error cases (Review Focus 2):
    - `'not json'` → `{ok:false, error:'Arquivo inválido: não é um backup da Lista de Mercado.'}`.
    - `{}` → the same error.
    - `formatVersion: 2` → `{ok:false, error:'Este backup é de uma versão mais nova do app. Atualize o app e tente de novo.'}`.
    - `lists` that is not an array → the invalid error.
  - Summary counts are correct.
  - `backupFileName(new Date(2026, 11, 1, 23, 59))` → `'lista-mercado-backup-2026-12-01.json'`.
  - `needsBackupReminder`: false at 13 days, true at 15 days (from `lastBackupAt`, and from `firstUseAt` when there has never been a backup).
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement. Validation checks the top-level shape and the required string fields `id` and `name` on lists, items, and templates. No schema library.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit: `feat(domain): versioned backup format and reminder`.

### Task 9: ShoppingStore (signals orchestration)

**Files:**
- Create: `src/app/state/shopping-store.ts` + spec (real repository on fake-indexeddb, fresh DB per test)

**Interfaces:**
- Consumes: Tasks 2–8.
- Produces: `@Injectable({providedIn:'root'}) class ShoppingStore`:
```ts
readonly lists: Signal<ShoppingList[]>; readonly activeLists: Signal<ShoppingList[]>; readonly completedLists: Signal<ShoppingList[]>;
readonly templates: Signal<Template[]>; readonly catalog: Signal<Map<string, CatalogEntry>>; readonly settings: Signal<Settings>;
readonly showBackupReminder: Signal<boolean>;
init(): Promise<void>;   // load all; first run: create Settings{firstUseAt=now, seeded:true}, factory templates
itemsFor(listId: string): Signal<ListItem[]>;
quickAddTarget(name: string): ShoppingList | null;  // null => "Compras" will be created
quickAdd(name: string, targetListId?: string): Promise<{ result: AddItemResult; list: ShoppingList }>;
addItem(listId: string, input: { name: string; quantity?: string; note?: string; section?: SectionId }): Promise<AddItemResult>;
updateItem(item: ListItem): Promise<void>;          // section change -> learnSectionChange
toggleItem(itemId: string): Promise<void>;          deleteItem(itemId: string): Promise<void>;
createList(input: { name: string; type: ListType; occasionDate?: string; fromTemplateId?: string; fromListId?: string }): Promise<ShoppingList>;
renameList(id: string, name: string): Promise<void>;  deleteList(id: string): Promise<void>;
completeList(id: string, unchecked: 'move'|'keep'|'discard'): Promise<{ movedToListId?: string }>;
suggestionsFor(listId: string): Suggestion[];  dismiss(listId: string, s: Suggestion): Promise<void>;
saveListAsTemplate(listId: string, name: string): Promise<Template>;
upsertTemplate(t: Template): Promise<void>;  deleteTemplate(id: string): Promise<void>;
renameCatalogEntry(id: string, name: string): Promise<void>; setCatalogSection(id: string, s: SectionId): Promise<void>; deleteCatalogEntry(id: string): Promise<void>;
exportBackup(): Promise<BackupFile>;               // also sets settings.lastBackupAt
importBackup(data: ParseResult & { ok: true }): Promise<void>;
```
- Behaviors pinned by the spec:
  - Every mutation touching a list sets its `lastUsedAt = now`.
  - `quickAdd` with no target creates "Compras" (mercado).
  - When the user picks a target different from the resolved one, `catalog.preferredType` is updated (via `learnFromAdd` with the chosen list's type).
  - `completeList` sets the status to `completed`, increments `settings.completedCounts[type]`, and runs `learnFromCompletion` on checked items. Unchecked items:
    - `move`: a new active list with the same name and type receives them, unchecked.
    - `keep`: they stay in the completed list.
    - `discard`: they are deleted.
  - Creating from a template or a past list copies its items unchecked, with new ids.
  - Each multi-entity mutation runs inside `repo.transaction`.

- [ ] **Step 1: Write failing tests**
  - `init` on an empty DB seeds 2 templates once (a second `init` does not duplicate them).
  - `quickAdd('Arroz')` with no lists creates "Compras" containing Arroz.
  - `quickAdd('Dipirona')` lands in the active Farmácia list.
  - A quick-add overridden to a 'casa' list sets `preferredType='casa'`.
  - `completeList(..., 'move')` produces a new active list with the unchecked items, increments the counts, and makes catalog `purchaseCounts.mercado` 1 for checked items.
  - `createList({fromListId})` copies the items unchecked.
  - `exportBackup` sets `lastBackupAt`.
  - `importBackup` replaces everything.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement. The store holds `signal`s refreshed from the repository after each mutation (a simple reload of the touched tables is fine at this data size).
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit: `feat(state): ShoppingStore orchestrating repository and domain`.

### Task 10: App shell, shared UI, and Home with quick-add

**Files:**
- Create: `src/app/ui/toast.service.ts` + `toast.ts`, `ui/bottom-sheet.ts`, `ui/quick-add-bar.ts`, `features/home/home.ts`
- Modify: `app.ts`, `app.routes.ts`, `app.config.ts` (`provideAppInitializer(() => inject(ShoppingStore).init())`), `styles.scss`

**Interfaces:**
- Routes: `''` Home, `'lista/:id'` ListDetail, `'nova'` NewList, `'modelos'` Templates, `'modelos/:id'` TemplateEditor, `'historico'` History, `'config'` Settings, `'**'` → `''`.
- `ToastService.show(message: string, action?: { label: string; run: () => void }): void`
- `QuickAddBar` inputs: `placeholder: string`, `targetLabel: string | null`, `suggestions: string[]`. Outputs: `submitted: string`, `targetClick: void`, `textChange: string`. After submit, it clears the field and keeps focus.
- `BottomSheet`: content projection plus `open` input and `closed` output.

- [ ] **Step 1: Write failing component tests (`home.spec.ts`)**
  - Active lists render grouped by type, with an icon and progress text like `3/12`.
  - Typing "dipi" shows the arrow label `→ Reposição` (the Farmácia list).
  - In the list screen, adding a duplicate scrolls to and briefly highlights the existing row (covered in Task 11).
  - Pressing Enter calls `store.quickAdd`, shows the toast `Dipirona adicionado em Reposição`, and the input is empty and still focused.
  - A duplicate shows the toast `Dipirona já está em Reposição`.
  - Tapping the target opens a sheet listing the active lists. Choosing one makes the next submit pass that `targetListId`.
  - With no lists, the label reads `→ Compras (nova)`.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement the UI:
  - Home layout follows the spec sketch §8.2.
  - Footer links: 📋 Modelos, 🕘 Histórico, ⚙️ Config.
  - A floating "Nova lista" button.
  - The quick-add bar is fixed at the bottom with safe-area padding.
  - Autocomplete suggestions come from catalog names: prefix match on the normalized name, top 5.
  - Design tokens live in `styles.scss` as CSS custom properties, with dark-mode overrides.
- [ ] **Step 4:** Run the tests. Expected: PASS. Then run `npm start` and check manually at a 390×844 viewport.
- [ ] **Step 5:** Commit: `feat(ui): app shell, home and quick-add`.

### Task 11: List detail screen

**Files:**
- Create: `src/app/features/list-detail/list-detail.ts`, `ui/item-row.ts`, `features/list-detail/complete-sheet.ts`, `features/list-detail/suggestions-sheet.ts` + `list-detail.spec.ts`

**Interfaces:**
- Consumes: `ShoppingStore`, `ShareService`, `formatListForWhatsApp`, `ToastService`, `QuickAddBar`, `BottomSheet`.

- [ ] **Step 1: Write failing component tests**
  - Items are grouped under section headers in display order.
  - Tapping a row toggles `checked`, and the item moves to a "No carrinho (n)" group at the bottom.
  - The header shows `n/total`.
  - Adding a name already in the list adds nothing and the existing row gets a highlight class for ~1.5s.
  - Tapping an item opens an edit sheet (name, quantidade, observação, seção). Saving calls `updateItem`.
  - "Compartilhar" calls `shareText` with the formatted text. `'copied'` → the toast `Lista copiada — cole no WhatsApp`. `'cancelled'` → no toast.
  - "Concluir compra" first shows the suggestions sheet titled `Não está esquecendo nada?`, with one-tap add and "não preciso". It then shows the unchecked-items question with the options `Mover para nova lista` / `Manter nesta lista` / `Descartar` (skipped when everything is checked). Finally it calls `completeList` and navigates home.
  - The "O que estou esquecendo?" button opens the same suggestions sheet.
  - The overflow menu has `Salvar como modelo`, `Renomear`, and `Apagar` (with a confirm).
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement. An "Incluir itens marcados" toggle sits in the share sheet. A completed list opens read-only, with a "Repetir" button (→ `createList({fromListId})`).
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit: `feat(ui): list detail with share, suggestions and completion`.

### Task 12: New list, templates, template editor, history

**Files:**
- Create: `features/new-list/new-list.ts`, `features/templates/templates.ts`, `features/template-editor/template-editor.ts`, `features/history/history.ts` + one spec each

- [ ] **Step 1: Write failing component tests**
  - New list: only the name is required. Type chips (default Mercado) and an optional date are offered. "Começar com": Vazia / one of the templates / one of the last 5 completed lists. Creating navigates to `lista/:id`. The `?modelo=<id>` query preselects a template.
  - Templates: lists all templates with their item count. "Usar" → `nova?modelo=id`. Tap → the editor.
  - Template editor: rename, change the type, add an item (section inferred), remove an item, save via `upsertTemplate`, delete with a confirm. Built-in templates are editable too.
  - History: completed lists, newest first, showing the date and `n itens`. "Repetir" creates a list and navigates to it. "Apagar" asks for confirmation, then deletes.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement the four screens.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit: `feat(ui): new list, templates and history`.

### Task 13: Settings, backup, catalog management, reminder banner

**Files:**
- Create: `features/settings/settings.ts` + spec
- Modify: `features/home/home.ts` (reminder banner)

- [ ] **Step 1: Write failing component tests**
  - "Exportar backup" builds a `File` named per `backupFileName` (`application/json`), calls `shareFile`, and the screen then shows `Último backup: hoje`.
  - "Importar backup" (file input `accept=".json,application/json"`):
    - Invalid file → the `parseBackup` error appears and `importBackup` is not called.
    - Valid file → a confirm with `5 listas, 2 modelos, 84 itens no catálogo. Isso substitui todos os dados atuais.`, then `importBackup`.
  - Catalog section: searchable list. Each entry can be renamed, have its section changed, or be deleted.
  - Home shows the banner `Faz tempo que você não faz backup` with an "Exportar" link when `showBackupReminder()` is true. The banner can be dismissed for the session.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement the settings screen and the banner.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit: `feat(ui): backup, catalog management and reminder`.

### Task 14: PWA behaviors, Cloudflare config, offline smoke test, README

**Files:**
- Create: `src/app/platform/pwa.service.ts` + spec, `public/_headers`, `public/_redirects`, `playwright.config.ts`, `e2e/smoke.spec.ts`, `README.md`
- Modify: `ngsw-config.json`, `app.ts`, `package.json` scripts (`e2e`)

**Interfaces:**
- `PwaService`:
  - `updateAvailable: Signal<boolean>` (from `SwUpdate.versionUpdates`, `VERSION_READY`)
  - `applyUpdate(): Promise<void>` (`activateUpdate` then `document.location.reload()`)
  - `showInstallHint: Signal<boolean>` (iOS user agent && `!navigator.standalone` && `!settings.installHintDismissed`)
  - `requestPersistence(): Promise<void>` (`navigator.storage?.persist?.()`, called once in `init`)

- [ ] **Step 1: Write failing tests**
  - A `VERSION_READY` event sets `updateAvailable` and never calls reload by itself (Review Focus: no auto-reload).
  - `showInstallHint` is false when `navigator.standalone === true`.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement the remaining pieces:
  - The service, plus a banner in `app.ts`: `Nova versão disponível — atualizar`. The install hint reads `Para instalar: toque em Compartilhar e depois em "Adicionar à Tela de Início"` and has a "Entendi" button that persists the dismissal.
  - `_redirects`: `/* /index.html 200`.
  - `_headers`: `/index.html`, `/ngsw.json`, `/ngsw-worker.js`, `/manifest.webmanifest` → `Cache-Control: no-cache`; `/*.js` and `/*.css` → `Cache-Control: public, max-age=31536000, immutable`.
  - `ngsw-config.json`: keep the generated defaults (app asset group `installMode: prefetch`, default navigation strategy).
- [ ] **Step 4:** Write `e2e/smoke.spec.ts` against `npm run build` served by `npx serve -s dist/lista-mercado/browser -l 4300` (as the Playwright `webServer`). The test:
  - Opens `/` and waits for `navigator.serviceWorker.ready`.
  - Quick-adds "Arroz" and expects the text `Compras` and `Arroz`.
  - Sets `context.setOffline(true)` and reloads. Expects the app still renders with `Arroz` present.
  - Quick-adds "Feijão" while offline and expects it to appear.

  Run `npm run e2e -- --trace off`. Expected: PASS.
- [ ] **Step 5:** Write `README.md` (pt-BR):
  - What the app is.
  - `npm start`, `npm test`, and `npm run e2e`.
  - Cloudflare Pages setup: connect the GitHub repo, framework preset None, build command `npm run build`, output dir `dist/lista-mercado/browser`, env `NODE_VERSION=22`.
  - How to install on the iPhone.
  - Backup advice.
- [ ] **Step 6:** Run the full suite `npm test -- --watch=false && npm run build && npm run e2e -- --trace off`. Expected: all green.
- [ ] **Step 7:** Commit: `feat(pwa): update prompt, install hint, Cloudflare config, offline e2e`.

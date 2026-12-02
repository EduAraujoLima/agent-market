# Redesign "Cupom + Uma mão" — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Restyle the whole app to the approved "Cupom + Uma mão" direction, with new Home and List layouts and swipe-to-check.

**Architecture:** Change only the presentation. Global design tokens and shared primitives (receipt surface, buttons, inputs, segmented control) go in `src/styles.scss` plus partials. Home and ListDetail templates are rebuilt to the mockups. A swipe directive gives the toggle gesture. Store, domain and data stay untouched.

**Tech Stack:** Angular 22, SCSS, @fontsource/ibm-plex-mono, @fontsource/ibm-plex-sans-condensed, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-02-redesign-cupom-uma-mao-design.md`. Mockups: `docs/superpowers/specs/2026-12-02-redesign-mockups/*.dc.html`.

## Global Constraints

- Every color comes from a CSS custom property (token); no hex literals in component styles except inside `styles.scss` token blocks.
- Tokens, light values: `--bg #E4E6EA`, `--paper #FFFFFF`, `--ink #23262B`, `--muted #5F646B`, `--rule #C3C7CD`, `--accent #1F4FD1`, `--accent-tint #EAF0FF`, `--accent-fg #FFFFFF`. Dark mode is under `prefers-color-scheme: dark`, and every text pair is ≥ 4.5:1.
- Fonts are bundled from @fontsource. No requests to fonts.googleapis.com.
- Touch targets are ≥ 44px. Keyboard focus stays visible. `prefers-reduced-motion` is respected.
- No emoji in the UI. The WhatsApp text export keeps its emoji.
- Copy: "Fechar compra" (button) and "Compra fechada" (toast and history note). Placeholders: "lembrei de algo…" (Home) and "adicionar item…" (List).
- Every existing behavior keeps working: routing, dedupe, R9 suggestion pick, completion flow, error toasts, share results, backup.

## Review Focus

1. **Swipe vs. vertical scroll:** swiping a row inside the scrolling receipt must not hijack vertical scrolling. The swipe activates only when |dx| > |dy| and |dx| > 10px.
2. **Swipe threshold and cancel:** releasing before 35% of the row width springs back and does not toggle. A pointercancel also springs back.
3. **Tap still toggles and ✎ still edits:** a swipe that crossed the threshold must not also fire the tap toggle (no double toggle).
4. **Dark mode contrast:** the accent on paper, muted on paper and accent-fg on accent all pass 4.5:1 in both themes.
5. **Home headline edge cases:** no active lists, 1 item left (singular) and all checked.

---

### Task 1: Design tokens, bundled fonts, shared primitives

**Files:** `package.json`, `src/styles.scss` (+ optional `src/styles/*.scss` partials), `src/app/ui/toast.ts`, `src/app/ui/bottom-sheet.ts`, `src/app/ui/quick-add-bar.ts` (styles only), `src/app/app.scss`/`app.html` (banner styles)

**Produces:**
- Global classes, used by later tasks:
  - `.receipt`: a paper surface with serrated top and bottom edges via `::before`/`::after` masks;
  - `.receipt-row` (min-height 54px);
  - `.leader` (dotted flex filler);
  - `.meta` (12–13px mono, muted, uppercase);
  - `.btn`, `.btn-primary`, `.btn-outline`, `.btn-icon` (56px square);
  - `.field` (input);
  - `.segmented` with `button[aria-pressed]`;
  - `.chip-add` (dashed chip).
- Typography variables `--font-mono` and `--font-display`.

- [ ] Step 1: `npm i @fontsource/ibm-plex-mono @fontsource/ibm-plex-sans-condensed` (pinned). Import the 400/500/600 mono and 500/700 condensed weights at the top of `styles.scss`.
- [ ] Step 2: Replace the token block with the spec's tokens, light and dark. Keep the `--bar-h`, spacing and radius tokens (radius-lg 6px, radius-xl 6px). Map the old names (`--surface`, `--text`, `--text-muted`, `--border`, `--surface-2`) to the new ones so untouched components keep rendering.
- [ ] Step 3: Add the primitives above, and restyle the toast, bottom sheet and quick-add bar to the cupom look (2px ink borders, small radius, mono input).
- [ ] Step 4: Spec `src/app/ui/primitives.spec.ts`: the stylesheet contains no `fonts.googleapis.com`. A rendered `.btn-primary` resolves `background-color` to the accent variable. Keep it light: one or two assertions.
- [ ] Step 5: `npm test -- --watch=false && npm run build` green. Commit: `style: cupom design tokens, bundled Plex fonts, shared primitives`.

### Task 2: Home in the one-hand layout

**Files:** `src/app/features/home/home.{ts,html,scss,spec.ts}`

**Consumes:** Task 1 primitives; `ShoppingStore` (activeLists, itemsFor, suggestionsFor, quickAddTarget, quickAdd); QuickAddBar.

**Implementation notes:**
- Implement `headline(): string` as a computed on Home. Against the target list (the most recent active list by `lastUsedAt`), it returns:
  - `Faltam N itens na <nome>`, or `Falta 1 item na <nome>` for a single item;
  - `Tudo no carrinho em <nome>` when every item is checked;
  - `Nenhuma lista aberta` when there are no active lists.
- The date line comes from `Intl.DateTimeFormat('pt-BR', {weekday:'short', day:'2-digit', month:'2-digit', year:'numeric'})`, uppercased, without dots.
- Layout per the mockup: the lists receipt is anchored above the nav links and the quick-add panel. Each list row shows name, leader, `n/total`, a meta line with the type label and date, and a progress bar (`role="progressbar"`, `aria-valuenow`) only when n > 0.
- Quick-add chips: up to 3 `+ NOME` chips from `suggestionsFor(target.id)`. Tapping one quick-adds that name to the target, then shows the usual toast.
- The destination line reads `destino: <nome> ▾` and opens the existing target sheet.

- [ ] Step 1: Failing specs:
  - the headline in all 4 cases;
  - list rows render `n/total` and the type label as text, with no emoji;
  - a chip appears for a suggestion and tapping it adds the item to the target;
  - the destination line opens the sheet.
  Keep the existing Home specs green, updating selectors and copy only.
- [ ] Step 2: Implement until green. Take a 390×844 Playwright screenshot (light and dark) of a built and served app into the scratchpad, then compare against the mockup.
- [ ] Step 3: Commit: `feat(ui): Home in the cupom one-hand layout`.

### Task 3: List detail in the one-hand layout, swipe-to-check, Fechar compra

**Files:** `src/app/features/list-detail/*`, `src/app/ui/item-row.ts`, `src/app/ui/swipe-toggle.directive.ts` (+ spec)

**Produces:** `SwipeToggleDirective`, selector `[appSwipeToggle]`.
- Output: `(swiped)`.
- Input: `swipeLabel` (default `'NO CARRINHO'`).
- Uses Pointer Events on the host. It translates the row's content element (`.swipe-content` child) and shows a `.swipe-bg` underlay.
- Release past `0.35 * host width` emits `swiped` and springs back. Otherwise it springs back.
- Activates only when `|dx| > |dy| && |dx| > 10`. Uses `touch-action: pan-y`.
- After an emitted swipe, it suppresses the next click on the host.
- With reduced motion, no transition.

**Implementation notes:**
- ListDetail gets a `filter: 'pending' | 'cart'` signal (default `'pending'`) and a segmented control labeled `Falta N` / `No carrinho N`.
- The receipt is grouped by section, with `.meta` section headings. The filter decides which items appear.
- Item row format: `[ ] NAME`, leader, quantity. Checked items show `[x]` in accent, struck through. The ✎ edit button stays.
- The swipe and tap both call `store.toggleItem`.
- The footer has:
  - an add button that toggles an add panel holding QuickAddBar (`targetLabel` null) and focuses it;
  - a share button that opens the existing share sheet;
  - a primary button `Fechar compra` that starts the existing flow.
- The toast reads `Compra fechada`.
- "O que estou esquecendo?" moves into the ⋯ menu.
- The hint `deslize o item → para carimbar` shows while no item is checked.
- A completed list stays read-only with "Repetir". Its note reads `Compra fechada.`

- [ ] Step 1: Failing specs:
  - Directive (in a host test component):
    - a pointer sequence past the threshold emits;
    - a short drag does not;
    - a vertical drag does not;
    - the click after an emitted swipe is suppressed;
    - pointercancel springs back.
  - ListDetail:
    - the filter switches between pending and cart items, and the counts show in the labels;
    - swiping an item (dispatching pointer events) toggles it via the store;
    - the `Fechar compra` flow ends with the toast `Compra fechada`;
    - the forgetting button is in the ⋯ menu;
    - the add button reveals a focused input.
  - Update the existing specs' copy from `Concluir compra`/`Compra concluída` to `Fechar compra`/`Compra fechada`.
- [ ] Step 2: Implement until green, plus a screenshot check like Task 2.
- [ ] Step 3: Commit: `feat(ui): list detail one-hand layout with swipe-to-check`.

### Task 4: Restyle remaining screens, e2e, dark mode pass

**Files:** `src/app/features/{new-list,templates,template-editor,history,settings}/*`, `src/app/app.html|scss` (fatal screen and banners), `e2e/smoke.spec.ts`

- [ ] Step 1: Restyle each screen with the tokens and primitives. Rows in Templates and History become receipt rows. Config sections become receipt blocks. Type chips use small-radius outline chips. Remove every emoji from the UI (grep the templates for emoji code points; the WhatsApp formatter is excluded).
- [ ] Step 2: Update the e2e selectors and copy to the new UI, still checking: the SW controls the page, quick-add "Arroz" goes to "Compras", offline reload keeps it, and an offline add of "Feijão" works.
- [ ] Step 3: Add a spec that checks no component template contains emoji. Scan `src/app/**/*.html` and the inline templates with a regex over `\p{Extended_Pictographic}`, excluding `domain/whatsapp.ts` and `domain/model.ts` icons.
- [ ] Step 4: Take screenshots, light and dark, of every screen at 390×844, and check contrast with a small script (or by reasoning on the token pairs).
- [ ] Step 5: `npm test -- --watch=false && npm run build && npm run e2e -- --trace off` green. Commit: `style: cupom look across remaining screens; e2e updated`.

import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { inferSection } from '../../domain/dictionary';
import { LIST_TYPES, ListType, SECTIONS, TemplateItem } from '../../domain/model';
import { normalizeName } from '../../domain/normalize';
import { ShoppingStore } from '../../state/shopping-store';
import { BottomSheet } from '../../ui/bottom-sheet';
import { ToastService } from '../../ui/toast.service';

@Component({
  selector: 'app-template-editor',
  imports: [RouterLink, BottomSheet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (template(); as t) {
      <main>
        <header class="top">
          <a class="back" routerLink="/modelos" aria-label="Voltar">←</a>
          <h1>Editar modelo</h1>
        </header>

        <label for="tpl-name">Nome</label>
        <input id="tpl-name" type="text" autocomplete="off" [value]="name()" (input)="name.set($any($event.target).value)" />

        <h2>Tipo</h2>
        <div class="chips">
          @for (ty of types; track ty.id) {
            <button type="button" class="type-chip" [attr.aria-pressed]="type() === ty.id" (click)="type.set(ty.id)">
              <span aria-hidden="true">{{ ty.icon }}</span> {{ ty.label }}
            </button>
          }
        </div>

        <h2>Itens ({{ items().length }})</h2>
        @for (i of items(); track i.name) {
          <div class="tpl-item">
            <span class="icon" aria-hidden="true">{{ sectionIcon(i.section) }}</span>
            <span class="name">{{ i.name }}</span>
            @if (i.quantity) { <span class="qty">{{ i.quantity }}</span> }
            <button type="button" class="remove" [attr.aria-label]="'Remover ' + i.name" (click)="remove(i)">✕</button>
          </div>
        } @empty {
          <p class="empty">Nenhum item ainda.</p>
        }

        <div class="add">
          <input id="tpl-add" type="text" autocomplete="off" placeholder="Adicionar item…" [value]="addText()"
            (input)="addText.set($any($event.target).value)" (keydown.enter)="add()" />
          <button type="button" class="add-btn" (click)="add()">Adicionar</button>
        </div>

        <button type="button" class="primary" [disabled]="!name().trim() || busy()" (click)="save()">Salvar</button>
        <button type="button" class="plain danger" (click)="confirming.set(true)">Apagar modelo</button>
      </main>

      <app-bottom-sheet [open]="confirming()" (closed)="confirming.set(false)">
        <h2 class="sheet-title">Apagar “{{ t.name }}”?</h2>
        <p class="hint">O modelo será apagado. As listas já criadas com ele não mudam.</p>
        <button type="button" class="primary danger-bg" (click)="deleteTemplate()">Apagar</button>
        <button type="button" class="plain" (click)="confirming.set(false)">Cancelar</button>
      </app-bottom-sheet>
    }
  `,
  styles: `
    :host { display: block; }
    main { padding: var(--space-3) var(--space-4) var(--space-6); max-width: 640px; margin: 0 auto; }
    .top { display: flex; align-items: center; gap: var(--space-2); min-height: 56px; }
    h1 { margin: 0; font-size: 1.3rem; font-weight: 700; }
    h2 { margin: var(--space-4) 0 var(--space-2); font-size: .8rem; font-weight: 600; text-transform: uppercase;
      letter-spacing: .06em; color: var(--text-muted); }
    .sheet-title { font-size: 1.1rem; text-transform: none; letter-spacing: 0; color: var(--text); margin: 0 0 var(--space-2); }
    .hint { color: var(--text-muted); margin: 0 0 var(--space-3); }
    .back { display: grid; place-items: center; width: 44px; height: 44px; color: var(--text); font-size: 1.5rem; text-decoration: none; }
    label { display: block; margin: var(--space-3) 0 var(--space-1); font-size: .85rem; color: var(--text-muted); }
    input { width: 100%; min-height: 48px; padding: 0 var(--space-3); border-radius: var(--radius-lg); border: 1px solid var(--border);
      background: var(--surface-2); color: var(--text); font: inherit; font-size: 16px; }
    .chips { display: flex; flex-wrap: wrap; gap: var(--space-2); }
    .type-chip { min-height: 44px; padding: 0 var(--space-4); border-radius: 999px; border: 1px solid var(--border);
      background: var(--surface); color: var(--text); font: inherit; font-size: .95rem; cursor: pointer; }
    .type-chip[aria-pressed='true'] { background: var(--accent); border-color: var(--accent); color: var(--accent-fg); }
    .tpl-item { display: flex; align-items: center; gap: var(--space-3); min-height: 52px; border-bottom: 1px solid var(--border); }
    .tpl-item .name { flex: 1; min-width: 0; overflow-wrap: anywhere; }
    .qty { color: var(--text-muted); font-size: .85rem; }
    .remove { width: 44px; height: 44px; border: 0; background: none; color: var(--text-muted); font-size: 1.1rem; cursor: pointer; }
    .empty { color: var(--text-muted); }
    .add { display: flex; gap: var(--space-2); margin-top: var(--space-3); }
    .add-btn { min-height: 48px; padding: 0 var(--space-4); border: 1px solid var(--border); border-radius: var(--radius-lg);
      background: var(--surface-2); color: var(--text); font: inherit; font-weight: 600; cursor: pointer; }
    .primary, .plain { display: block; width: 100%; min-height: 52px; margin-top: var(--space-3); border-radius: var(--radius-lg);
      font: inherit; font-weight: 600; cursor: pointer; }
    main .primary { margin-top: var(--space-5); }
    .primary { border: 0; background: var(--accent); color: var(--accent-fg); }
    .primary:disabled { opacity: .5; cursor: default; }
    .danger-bg { background: var(--danger); color: var(--danger-fg); }
    .plain { border: 1px solid var(--border); background: var(--surface-2); color: var(--text); }
    .plain.danger { color: var(--danger); }
  `,
})
export class TemplateEditor {
  private readonly store = inject(ShoppingStore);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  protected readonly types = LIST_TYPES;
  protected readonly name = signal('');
  protected readonly type = signal<ListType>('mercado');
  protected readonly items = signal<TemplateItem[]>([]);
  protected readonly addText = signal('');
  protected readonly confirming = signal(false);
  protected readonly busy = signal(false);

  private readonly id = toSignal(inject(ActivatedRoute).paramMap.pipe(map(p => p.get('id'))), { initialValue: null });
  protected readonly template = computed(() => this.store.templates().find(t => t.id === this.id()));
  private loadedId: string | null = null;

  constructor() {
    effect(() => {
      const t = this.template();
      if (!t) {
        if (this.id() && !this.busy()) void this.router.navigateByUrl('/modelos');
        return;
      }
      // Load the draft once per template; later store reloads must not clobber edits.
      if (this.loadedId === t.id) return;
      this.loadedId = t.id;
      untracked(() => {
        this.name.set(t.name);
        this.type.set(t.type);
        this.items.set(t.items.map(i => ({ ...i })));
      });
    });
  }

  protected sectionIcon(id: string): string {
    return SECTIONS.find(s => s.id === id)?.icon ?? '📦';
  }

  protected add(): void {
    const name = this.addText().trim();
    if (!name) return;
    const key = normalizeName(name);
    const dup = this.items().find(i => normalizeName(i.name) === key);
    if (dup) {
      this.toast.show(`${dup.name} já está no modelo`);
      return;
    }
    this.items.update(l => [...l, { name, section: inferSection(name, this.store.catalog()) }]);
    this.addText.set('');
  }

  protected remove(item: TemplateItem): void {
    this.items.update(l => l.filter(i => i !== item));
  }

  protected async save(): Promise<void> {
    const t = this.template();
    const name = this.name().trim();
    if (!t || !name || this.busy()) return;
    this.busy.set(true);
    try {
      await this.store.upsertTemplate({ ...t, name, type: this.type(), items: this.items() });
      await this.router.navigateByUrl('/modelos');
    } catch {
      this.toast.show('Algo deu errado. Tente de novo.');
    } finally {
      this.busy.set(false);
    }
  }

  protected async deleteTemplate(): Promise<void> {
    const t = this.template();
    this.confirming.set(false);
    if (!t || this.busy()) return;
    this.busy.set(true);
    try {
      await this.store.deleteTemplate(t.id);
      await this.router.navigateByUrl('/modelos');
    } catch {
      this.toast.show('Algo deu errado. Tente de novo.');
    } finally {
      this.busy.set(false);
    }
  }
}

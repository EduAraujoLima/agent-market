import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { inferSection } from '../../domain/dictionary';
import { LIST_TYPES, ListType, TemplateItem } from '../../domain/model';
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
        <header class="page-head">
          <div class="top">
            <a class="back-link" routerLink="/modelos" aria-label="Voltar">←</a>
            <p class="meta">Modelo · {{ items().length === 1 ? '1 item' : items().length + ' itens' }}</p>
          </div>
          <h1>Editar modelo</h1>
        </header>

        <div class="receipt form-receipt">
          <div class="body">
            <label class="meta" for="tpl-name">Nome</label>
            <input id="tpl-name" class="field" type="text" autocomplete="off" [value]="name()" (input)="name.set($any($event.target).value)" />

            <h2 class="meta section-label">Tipo</h2>
            <div class="chips">
              @for (ty of types; track ty.id) {
                <button type="button" class="chip type-chip" [attr.aria-pressed]="type() === ty.id" (click)="type.set(ty.id)">{{ ty.label }}</button>
              }
            </div>

            <h2 class="meta section-label">Itens ({{ items().length }})</h2>
          </div>
          <div class="rows">
            @for (i of items(); track i.name) {
              <div class="tpl-item receipt-row">
                <span class="name">{{ i.name }}</span>
                <span class="leader" aria-hidden="true"></span>
                @if (i.quantity) { <span class="qty">{{ i.quantity }}</span> }
                <button type="button" class="remove" [attr.aria-label]="'Remover ' + i.name" (click)="remove(i)">✕</button>
              </div>
            } @empty {
              <p class="empty">Nenhum item ainda.</p>
            }
          </div>
          <div class="add">
            <input id="tpl-add" class="field" type="text" autocomplete="off" placeholder="Adicionar item…" [value]="addText()"
              (input)="addText.set($any($event.target).value)" (keydown.enter)="add()" />
            <button type="button" class="btn btn-outline add-btn" (click)="add()">Adicionar</button>
          </div>
        </div>

        <button type="button" class="btn btn-primary btn-block primary" [disabled]="!name().trim() || busy()" (click)="save()">Salvar</button>
        <button type="button" class="btn btn-outline btn-block plain danger" (click)="confirming.set(true)">Apagar modelo</button>
      </main>

      <app-bottom-sheet [open]="confirming()" (closed)="confirming.set(false)">
        <h2 class="sheet-title">Apagar “{{ t.name }}”?</h2>
        <p class="hint">O modelo será apagado. As listas já criadas com ele não mudam.</p>
        <button type="button" class="btn btn-danger btn-block primary danger-bg" (click)="deleteTemplate()">Apagar</button>
        <button type="button" class="btn btn-outline btn-block plain" (click)="confirming.set(false)">Cancelar</button>
      </app-bottom-sheet>
    }
  `,
  styles: `
    :host { display: block; }
    main { padding: var(--space-3) var(--space-3) var(--space-6); max-width: 640px; margin: 0 auto; }
    .body { padding: var(--space-2) var(--space-4) 0; display: flex; flex-direction: column; }
    .body > label.meta { margin: var(--space-2) 0 var(--space-2); }
    .chips { display: flex; flex-wrap: wrap; gap: var(--space-2); }
    .rows { padding: 0 0 4px; display: flex; flex-direction: column; }
    .tpl-item { min-height: 52px; }
    .tpl-item + .tpl-item { border-top: 2px dashed var(--rule-soft); }
    .tpl-item .name { min-width: 0; overflow-wrap: anywhere; }
    .qty { color: var(--muted); font-size: 14px; }
    .remove { flex: none; width: 44px; height: 44px; margin-right: -12px; border: 0; background: none; color: var(--muted); font-size: 1.1rem; cursor: pointer; }
    .remove:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
    .empty { margin: 0; padding: var(--space-3) var(--space-4); color: var(--muted); }
    .add { display: flex; gap: var(--space-2); padding: var(--space-2) var(--space-4) var(--space-2); }
    .add-btn { min-height: 48px; flex: none; font-size: 14px; }
    .primary { margin-top: var(--space-5); }
    .plain { margin-top: var(--space-3); }
    .plain.danger { color: var(--danger); border-color: var(--danger); }
    .sheet-title { font-size: 1.1rem; margin: 0 0 var(--space-2); }
    .hint { color: var(--muted); margin: 0 0 var(--space-3); }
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

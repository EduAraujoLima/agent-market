import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { LIST_TYPES } from '../../domain/model';
import { ShoppingStore } from '../../state/shopping-store';

@Component({
  selector: 'app-templates',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main>
      <header class="page-head">
        <div class="top">
          <a class="back-link" routerLink="/" aria-label="Voltar">←</a>
          <p class="meta">{{ store.templates().length === 1 ? '1 modelo' : store.templates().length + ' modelos' }}</p>
        </div>
        <h1>Modelos</h1>
      </header>
      @if (store.templates().length) {
        <div class="receipt">
          <div class="rows">
            @for (t of store.templates(); track t.id) {
              <div class="tpl-row">
                <button type="button" class="open" (click)="open(t.id)">
                  <span class="line">
                    <span class="name">{{ t.name }}</span>
                    <span class="leader" aria-hidden="true"></span>
                    <span class="count">{{ t.items.length }}</span>
                  </span>
                  <span class="meta">{{ typeLabel(t.type) }} · {{ t.items.length === 1 ? '1 item' : t.items.length + ' itens' }}</span>
                </button>
                <button type="button" class="btn btn-primary use" (click)="use(t.id)">Usar</button>
              </div>
            }
          </div>
        </div>
      } @else {
        <p class="empty">Nenhum modelo. Salve uma lista como modelo pelo menu ⋯ dela.</p>
      }
    </main>
  `,
  styles: `
    :host { display: block; }
    main { padding: var(--space-3) var(--space-3) var(--space-6); max-width: 640px; margin: 0 auto; }
    .rows { padding: 4px 0 6px; display: flex; flex-direction: column; }
    .tpl-row { display: flex; align-items: center; gap: var(--space-2); min-height: 64px; padding: 6px 12px 6px 16px; }
    .tpl-row + .tpl-row { border-top: 2px dashed var(--rule-soft); }
    .open { flex: 1; min-width: 0; display: flex; flex-direction: column; justify-content: center; gap: 6px; min-height: 56px;
      padding: 0; border: 0; background: none; color: var(--ink); text-align: left; cursor: pointer; }
    .open:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
    .line { display: flex; align-items: baseline; gap: 6px; font: 600 18px/1.25 var(--font-mono); text-transform: uppercase; }
    .line .name { overflow-wrap: anywhere; }
    .line .leader { transform: translateY(-4px); align-self: auto; }
    .count { font-variant-numeric: tabular-nums; }
    .use { min-height: 48px; min-width: 72px; font-size: 16px; }
    .empty { color: var(--muted); line-height: 1.5; padding: var(--space-4); }
  `,
})
export class Templates {
  protected readonly store = inject(ShoppingStore);
  private readonly router = inject(Router);

  protected typeLabel(type: string): string {
    return LIST_TYPES.find(t => t.id === type)?.label ?? 'Lista';
  }
  protected open(id: string): void {
    void this.router.navigateByUrl(`/modelos/${id}`);
  }
  protected use(id: string): void {
    void this.router.navigateByUrl(`/nova?modelo=${id}`);
  }
}

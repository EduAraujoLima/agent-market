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
      <header class="top">
        <a class="back" routerLink="/" aria-label="Voltar">←</a>
        <h1>Modelos</h1>
      </header>
      @for (t of store.templates(); track t.id) {
        <div class="tpl-row">
          <button type="button" class="open" (click)="open(t.id)">
            <span class="icon" aria-hidden="true">{{ icon(t.type) }}</span>
            <span class="text">
              <span class="name">{{ t.name }}</span>
              <span class="count">{{ t.items.length === 1 ? '1 item' : t.items.length + ' itens' }}</span>
            </span>
          </button>
          <button type="button" class="use" (click)="use(t.id)">Usar</button>
        </div>
      } @empty {
        <p class="empty">Nenhum modelo. Salve uma lista como modelo pelo menu ⋯ dela.</p>
      }
    </main>
  `,
  styles: `
    :host { display: block; }
    main { padding: var(--space-3) var(--space-4) var(--space-6); max-width: 640px; margin: 0 auto; }
    .top { display: flex; align-items: center; gap: var(--space-2); min-height: 56px; }
    h1 { margin: 0; font-size: 1.3rem; font-weight: 700; }
    .back { display: grid; place-items: center; width: 44px; height: 44px; color: var(--text); font-size: 1.5rem; text-decoration: none; }
    .tpl-row { display: flex; align-items: center; gap: var(--space-2); min-height: 64px; border-bottom: 1px solid var(--border); }
    .open { flex: 1; min-width: 0; display: flex; align-items: center; gap: var(--space-3); min-height: 56px; padding: 0;
      border: 0; background: none; color: var(--text); font: inherit; text-align: left; cursor: pointer; }
    .icon { font-size: 1.4rem; }
    .text { display: flex; flex-direction: column; min-width: 0; }
    .name { font-weight: 600; overflow-wrap: anywhere; }
    .count { font-size: .85rem; color: var(--text-muted); }
    .use { min-width: 64px; min-height: 44px; padding: 0 var(--space-4); border: 0; border-radius: var(--radius-lg);
      background: var(--accent); color: var(--accent-fg); font: inherit; font-weight: 600; cursor: pointer; }
    .empty { color: var(--text-muted); padding: var(--space-5) 0; }
  `,
})
export class Templates {
  protected readonly store = inject(ShoppingStore);
  private readonly router = inject(Router);

  protected icon(type: string): string {
    return LIST_TYPES.find(t => t.id === type)?.icon ?? '📝';
  }
  protected open(id: string): void {
    void this.router.navigateByUrl(`/modelos/${id}`);
  }
  protected use(id: string): void {
    void this.router.navigateByUrl(`/nova?modelo=${id}`);
  }
}

import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { LIST_TYPES, ShoppingList } from '../../domain/model';
import { ShoppingStore } from '../../state/shopping-store';
import { BottomSheet } from '../../ui/bottom-sheet';
import { ToastService } from '../../ui/toast.service';

@Component({
  selector: 'app-history',
  imports: [RouterLink, BottomSheet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main>
      <header class="top">
        <a class="back" routerLink="/" aria-label="Voltar">←</a>
        <h1>Histórico</h1>
      </header>
      @for (l of lists(); track l.id) {
        <div class="hist-row">
          <button type="button" class="open" (click)="open(l)">
            <span class="icon" aria-hidden="true">{{ icon(l) }}</span>
            <span class="text">
              <span class="name">{{ l.name }}</span>
              <span class="meta">{{ date(l) }} · {{ count(l) }}</span>
            </span>
          </button>
          <button type="button" class="act" (click)="repeat(l)">Repetir</button>
          <button type="button" class="act danger" (click)="deleting.set(l)">Apagar</button>
        </div>
      } @empty {
        <p class="empty">Nenhuma compra concluída ainda.</p>
      }
    </main>

    <app-bottom-sheet [open]="!!deleting()" (closed)="deleting.set(null)">
      <h2 class="sheet-title">Apagar “{{ deleting()?.name }}”?</h2>
      <p class="hint">A lista e todos os itens dela serão apagados.</p>
      <button type="button" class="primary" (click)="confirmDelete()">Apagar lista</button>
      <button type="button" class="plain" (click)="deleting.set(null)">Cancelar</button>
    </app-bottom-sheet>
  `,
  styles: `
    :host { display: block; }
    main { padding: var(--space-3) var(--space-4) var(--space-6); max-width: 640px; margin: 0 auto; }
    .top { display: flex; align-items: center; gap: var(--space-2); min-height: 56px; }
    h1 { margin: 0; font-size: 1.3rem; font-weight: 700; }
    .back { display: grid; place-items: center; width: 44px; height: 44px; color: var(--text); font-size: 1.5rem; text-decoration: none; }
    .hist-row { display: flex; align-items: center; gap: var(--space-1); min-height: 64px; border-bottom: 1px solid var(--border); }
    .open { flex: 1; min-width: 0; display: flex; align-items: center; gap: var(--space-3); min-height: 56px; padding: 0;
      border: 0; background: none; color: var(--text); font: inherit; text-align: left; cursor: pointer; }
    .icon { font-size: 1.4rem; }
    .text { display: flex; flex-direction: column; min-width: 0; }
    .name { font-weight: 600; overflow-wrap: anywhere; }
    .meta { font-size: .85rem; color: var(--text-muted); font-variant-numeric: tabular-nums; }
    .act { min-height: 44px; padding: 0 var(--space-3); border: 0; background: none; color: var(--accent); font: inherit;
      font-weight: 600; cursor: pointer; }
    .act.danger { color: var(--danger); }
    .empty { color: var(--text-muted); padding: var(--space-5) 0; }
    .sheet-title { font-size: 1.1rem; margin: 0 0 var(--space-2); }
    .hint { color: var(--text-muted); margin: 0 0 var(--space-3); }
    .primary, .plain { display: block; width: 100%; min-height: 52px; margin-top: var(--space-3); border-radius: var(--radius-lg);
      font: inherit; font-weight: 600; cursor: pointer; }
    .primary { border: 0; background: var(--danger); color: var(--danger-fg); }
    .plain { border: 1px solid var(--border); background: var(--surface-2); color: var(--text); }
  `,
})
export class History {
  private readonly store = inject(ShoppingStore);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private busy = false;

  protected readonly deleting = signal<ShoppingList | null>(null);
  protected readonly lists = computed(() =>
    [...this.store.completedLists()].sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? '')),
  );

  protected icon(l: ShoppingList): string {
    return LIST_TYPES.find(t => t.id === l.type)?.icon ?? '📝';
  }

  protected date(l: ShoppingList): string {
    if (!l.completedAt) return '';
    const d = new Date(l.completedAt);
    return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
  }

  protected count(l: ShoppingList): string {
    const n = this.store.itemsFor(l.id)().length;
    return n === 1 ? '1 item' : `${n} itens`;
  }

  protected open(l: ShoppingList): void {
    void this.router.navigateByUrl(`/lista/${l.id}`);
  }

  protected async repeat(l: ShoppingList): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      const copy = await this.store.createList({ name: l.name, type: l.type, fromListId: l.id });
      await this.router.navigateByUrl(`/lista/${copy.id}`);
    } catch {
      this.toast.show('Algo deu errado. Tente de novo.');
    } finally {
      this.busy = false;
    }
  }

  protected async confirmDelete(): Promise<void> {
    const l = this.deleting();
    this.deleting.set(null);
    if (!l) return;
    try {
      await this.store.deleteList(l.id);
      this.toast.show('Lista apagada');
    } catch {
      this.toast.show('Algo deu errado. Tente de novo.');
    }
  }
}

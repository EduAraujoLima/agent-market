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
      <header class="page-head">
        <div class="top">
          <a class="back-link" routerLink="/" aria-label="Voltar">←</a>
          <p class="meta">{{ lists().length === 1 ? '1 compra' : lists().length + ' compras' }}</p>
        </div>
        <h1>Histórico</h1>
      </header>
      @if (lists().length) {
        <div class="receipt">
          <div class="rows">
            @for (l of lists(); track l.id) {
              <div class="hist-row">
                <button type="button" class="open" (click)="open(l)">
                  <span class="name">{{ l.name }}</span>
                  <span class="meta">{{ typeLabel(l) }} · {{ date(l) }} · {{ count(l) }}</span>
                </button>
                <button type="button" class="act" (click)="repeat(l)">Repetir</button>
                <button type="button" class="act danger" (click)="deleting.set(l)">Apagar</button>
              </div>
            }
          </div>
        </div>
      } @else {
        <p class="empty">Nenhuma compra concluída ainda.</p>
      }
    </main>

    <app-bottom-sheet [open]="!!deleting()" (closed)="deleting.set(null)">
      <h2 class="sheet-title">Apagar “{{ deleting()?.name }}”?</h2>
      <p class="hint">A lista e todos os itens dela serão apagados.</p>
      <button type="button" class="btn btn-danger btn-block sheet-btn" (click)="confirmDelete()">Apagar lista</button>
      <button type="button" class="btn btn-outline btn-block sheet-btn" (click)="deleting.set(null)">Cancelar</button>
    </app-bottom-sheet>
  `,
  styles: `
    :host { display: block; }
    main { padding: var(--space-3) var(--space-3) var(--space-6); max-width: 640px; margin: 0 auto; }
    .rows { padding: 4px 0 6px; display: flex; flex-direction: column; }
    .hist-row { display: flex; align-items: center; gap: var(--space-1); min-height: 64px; padding: 6px 8px 6px 16px; }
    .hist-row + .hist-row { border-top: 2px dashed var(--rule-soft); }
    .open { flex: 1; min-width: 0; display: flex; flex-direction: column; justify-content: center; gap: 4px; min-height: 56px;
      padding: 0; border: 0; background: none; color: var(--ink); text-align: left; cursor: pointer; }
    .open:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
    .name { font: 600 18px/1.25 var(--font-mono); text-transform: uppercase; overflow-wrap: anywhere; }
    .meta { font-variant-numeric: tabular-nums; }
    .act { min-height: 44px; padding: 0 var(--space-2); border: 0; background: none; color: var(--accent);
      font: 600 14px/1 var(--font-mono); text-transform: uppercase; cursor: pointer; }
    .act:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
    .act.danger { color: var(--danger); }
    .empty { color: var(--muted); line-height: 1.5; padding: var(--space-4); }
    .sheet-title { font-size: 1.1rem; margin: 0 0 var(--space-2); }
    .hint { color: var(--muted); margin: 0 0 var(--space-3); }
    .sheet-btn { margin-top: var(--space-3); }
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

  protected typeLabel(l: ShoppingList): string {
    return LIST_TYPES.find(t => t.id === l.type)?.label ?? 'Lista';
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

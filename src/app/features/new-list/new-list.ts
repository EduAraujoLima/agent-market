import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { LIST_TYPES, ListType } from '../../domain/model';
import { ShoppingStore } from '../../state/shopping-store';
import { ToastService } from '../../ui/toast.service';

type Source = { kind: 'empty' } | { kind: 'template'; id: string } | { kind: 'list'; id: string };
const RECENT_LISTS = 5;

@Component({
  selector: 'app-new-list',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main>
      <header class="top">
        <a class="back" routerLink="/" aria-label="Voltar">←</a>
        <h1>Nova lista</h1>
      </header>

      <label for="list-name">Nome</label>
      <input id="list-name" type="text" autocomplete="off" placeholder="ex.: Compra da semana" [value]="name()"
        (input)="name.set($any($event.target).value)" (keydown.enter)="create()" />

      <h2>Tipo</h2>
      <div class="chips">
        @for (t of types; track t.id) {
          <button type="button" class="type-chip" [attr.aria-pressed]="type() === t.id" (click)="type.set(t.id)">
            <span aria-hidden="true">{{ t.icon }}</span> {{ t.label }}
          </button>
        }
      </div>

      <label for="list-date">Data (opcional)</label>
      <input id="list-date" type="date" [value]="date()" (input)="date.set($any($event.target).value)" />

      <h2>Começar com</h2>
      <div class="sources">
        <button type="button" class="source" [attr.aria-pressed]="source().kind === 'empty'" (click)="pick({ kind: 'empty' })">
          Vazia
        </button>
        @for (t of store.templates(); track t.id) {
          <button type="button" class="source" [attr.aria-pressed]="isPicked('template', t.id)"
            (click)="pick({ kind: 'template', id: t.id })">
            <span aria-hidden="true">📋</span> {{ t.name }}
          </button>
        }
        @for (l of recent(); track l.id) {
          <button type="button" class="source" [attr.aria-pressed]="isPicked('list', l.id)"
            (click)="pick({ kind: 'list', id: l.id })">
            <span aria-hidden="true">🕘</span> {{ l.name }}
          </button>
        }
      </div>

      <button type="button" class="create" [disabled]="!name().trim() || busy()" (click)="create()">Criar lista</button>
    </main>
  `,
  styles: `
    :host { display: block; }
    main { padding: var(--space-3) var(--space-4) var(--space-6); max-width: 640px; margin: 0 auto; }
    .top { display: flex; align-items: center; gap: var(--space-2); min-height: 56px; }
    h1 { margin: 0; font-size: 1.3rem; font-weight: 700; }
    h2 { margin: var(--space-4) 0 var(--space-2); font-size: .8rem; font-weight: 600; text-transform: uppercase;
      letter-spacing: .06em; color: var(--text-muted); }
    .back { display: grid; place-items: center; width: 44px; height: 44px; color: var(--text); font-size: 1.5rem; text-decoration: none; }
    label { display: block; margin: var(--space-3) 0 var(--space-1); font-size: .85rem; color: var(--text-muted); }
    input { width: 100%; min-height: 48px; padding: 0 var(--space-3); border-radius: var(--radius-lg); border: 1px solid var(--border);
      background: var(--surface-2); color: var(--text); font: inherit; font-size: 16px; }
    .chips, .sources { display: flex; flex-wrap: wrap; gap: var(--space-2); }
    .type-chip, .source { min-height: 44px; padding: 0 var(--space-4); border-radius: 999px; border: 1px solid var(--border);
      background: var(--surface); color: var(--text); font: inherit; font-size: .95rem; cursor: pointer; text-align: left; }
    .type-chip[aria-pressed='true'], .source[aria-pressed='true'] { background: var(--accent); border-color: var(--accent); color: var(--accent-fg); }
    .create { display: block; width: 100%; min-height: 52px; margin-top: var(--space-5); border: 0; border-radius: var(--radius-lg);
      background: var(--accent); color: var(--accent-fg); font: inherit; font-weight: 700; cursor: pointer; }
    .create:disabled { opacity: .5; cursor: default; }
  `,
})
export class NewList {
  protected readonly store = inject(ShoppingStore);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly queryParams = inject(ActivatedRoute).snapshot.queryParamMap;

  protected readonly types = LIST_TYPES;
  protected readonly name = signal('');
  protected readonly type = signal<ListType>('mercado');
  protected readonly date = signal('');
  protected readonly source = signal<Source>({ kind: 'empty' });
  protected readonly busy = signal(false);
  protected readonly recent = computed(() =>
    [...this.store.completedLists()]
      .sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? ''))
      .slice(0, RECENT_LISTS),
  );

  constructor() {
    const id = this.queryParams.get('modelo');
    const tpl = id ? this.store.templates().find(t => t.id === id) : undefined;
    if (tpl) this.pick({ kind: 'template', id: tpl.id });
  }

  protected isPicked(kind: 'template' | 'list', id: string): boolean {
    const s = this.source();
    return s.kind === kind && s.id === id;
  }

  protected pick(s: Source): void {
    this.source.set(s);
    if (s.kind === 'template' && !this.name().trim()) {
      const t = this.store.templates().find(x => x.id === s.id);
      if (t) {
        this.name.set(t.name);
        this.type.set(t.type);
      }
    }
  }

  protected async create(): Promise<void> {
    const name = this.name().trim();
    if (!name || this.busy()) return;
    this.busy.set(true);
    const s = this.source();
    try {
      const list = await this.store.createList({
        name, type: this.type(), ...(this.date() ? { occasionDate: this.date() } : {}),
        ...(s.kind === 'template' ? { fromTemplateId: s.id } : {}),
        ...(s.kind === 'list' ? { fromListId: s.id } : {}),
      });
      await this.router.navigateByUrl(`/lista/${list.id}`);
    } catch {
      this.toast.show('Algo deu errado. Tente de novo.');
    } finally {
      this.busy.set(false);
    }
  }
}

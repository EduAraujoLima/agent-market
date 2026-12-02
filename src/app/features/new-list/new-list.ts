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
      <header class="page-head">
        <div class="top">
          <a class="back-link" routerLink="/" aria-label="Voltar">←</a>
          <p class="meta">Nome, tipo e origem</p>
        </div>
        <h1>Nova lista</h1>
      </header>

      <div class="receipt form-receipt">
        <div class="body">
          <label class="meta" for="list-name">Nome</label>
          <input id="list-name" class="field" type="text" autocomplete="off" placeholder="ex.: Compra da semana" [value]="name()"
            (input)="name.set($any($event.target).value)" (keydown.enter)="create()" />

          <h2 class="meta section-label">Tipo</h2>
          <div class="chips">
            @for (t of types; track t.id) {
              <button type="button" class="chip type-chip" [attr.aria-pressed]="type() === t.id" (click)="type.set(t.id)">{{ t.label }}</button>
            }
          </div>

          <label class="meta section-label" for="list-date">Data (opcional)</label>
          <input id="list-date" class="field" type="date" [value]="date()" (input)="date.set($any($event.target).value)" />

          <h2 class="meta section-label">Começar com</h2>
          <div class="chips">
            <button type="button" class="chip source" [attr.aria-pressed]="source().kind === 'empty'" (click)="pick({ kind: 'empty' })">
              Vazia
            </button>
            @for (t of store.templates(); track t.id) {
              <button type="button" class="chip source" [attr.aria-pressed]="isPicked('template', t.id)"
                (click)="pick({ kind: 'template', id: t.id })">Modelo: {{ t.name }}</button>
            }
            @for (l of recent(); track l.id) {
              <button type="button" class="chip source" [attr.aria-pressed]="isPicked('list', l.id)"
                (click)="pick({ kind: 'list', id: l.id })">Anterior: {{ l.name }}</button>
            }
          </div>
        </div>
      </div>

      <button type="button" class="btn btn-primary btn-block create" [disabled]="!name().trim() || busy()" (click)="create()">Criar lista</button>
    </main>
  `,
  styles: `
    :host { display: block; }
    main { padding: var(--space-3) var(--space-3) var(--space-6); max-width: 640px; margin: 0 auto; }
    .body { padding: var(--space-2) var(--space-4) var(--space-3); display: flex; flex-direction: column; }
    .body > label.meta { margin: var(--space-2) 0 var(--space-2); }
    .chips { display: flex; flex-wrap: wrap; gap: var(--space-2); }
    .create { margin-top: var(--space-5); }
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

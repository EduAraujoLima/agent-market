import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { ListItem } from '../domain/model';

/** One list row: a big tap area toggles the item, a separate button opens the editor. */
@Component({
  selector: 'app-item-row',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="row" [class.checked]="item().checked" [class.highlight]="highlight()" [attr.id]="'item-' + item().id">
      <button type="button" class="toggle" [disabled]="readonly()" [attr.aria-pressed]="item().checked"
        (click)="toggled.emit()">
        <span class="box" aria-hidden="true">{{ item().checked ? '✓' : '' }}</span>
        <span class="text">
          <span class="name">{{ item().name }}</span>
          @if (meta()) {
            <span class="meta">{{ meta() }}</span>
          }
        </span>
      </button>
      @if (!readonly()) {
        <button type="button" class="edit" [attr.aria-label]="'Editar ' + item().name" (click)="edit.emit()">✎</button>
      }
    </div>
  `,
  styles: `
    :host { display: block; }
    .row { display: flex; align-items: stretch; min-height: 56px; border-bottom: 1px solid var(--border);
      transition: background .3s; }
    .row.highlight { background: var(--highlight); }
    .toggle { flex: 1; min-width: 0; display: flex; align-items: center; gap: var(--space-3); min-height: 56px;
      padding: 0 var(--space-2); border: 0; background: none; color: var(--text); font: inherit; text-align: left;
      cursor: pointer; }
    .toggle:active { background: var(--surface-2); }
    .box { flex: none; display: grid; place-items: center; width: 28px; height: 28px; border-radius: 50%;
      border: 2px solid var(--text-muted); color: var(--accent-fg); font-weight: 700; }
    .checked .box { background: var(--accent); border-color: var(--accent); }
    .text { display: grid; min-width: 0; }
    .name { font-size: 1.05rem; overflow-wrap: anywhere; }
    .meta { font-size: .85rem; color: var(--text-muted); overflow-wrap: anywhere; }
    .checked .name { text-decoration: line-through; color: var(--text-muted); }
    .edit { flex: none; width: 48px; border: 0; background: none; color: var(--text-muted); font-size: 1.15rem; cursor: pointer; }
    button:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
  `,
})
export class ItemRow {
  readonly item = input.required<ListItem>();
  readonly readonly = input(false);
  readonly highlight = input(false);
  protected readonly meta = computed(() => [this.item().quantity, this.item().note].filter(Boolean).join(' · '));
  readonly toggled = output<void>();
  readonly edit = output<void>();
}

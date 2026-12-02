import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { ListItem } from '../domain/model';
import { SwipeToggleDirective } from './swipe-toggle.directive';

/**
 * One receipt line: `[ ] NAME ..... QTY`. A tap on the line toggles the item, a swipe to the right toggles it
 * too (see SwipeToggleDirective), and a separate button opens the editor.
 */
@Component({
  selector: 'app-item-row',
  imports: [SwipeToggleDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="row" [class.checked]="item().checked" [class.highlight]="highlight()" [attr.id]="'item-' + item().id"
      appSwipeToggle [swipeLabel]="item().checked ? 'FALTA' : 'NO CARRINHO'" [swipeDisabled]="readonly()"
      (swiped)="toggled.emit()">
      <div class="swipe-content">
        <button type="button" class="toggle" [disabled]="readonly()" [attr.aria-pressed]="item().checked"
          (click)="toggled.emit()">
          <span class="box" aria-hidden="true">{{ item().checked ? '[x]' : '[ ]' }}</span>
          <span class="text">
            <span class="name">{{ item().name }}</span>
            @if (item().note) {
              <span class="meta note">{{ item().note }}</span>
            }
          </span>
          @if (item().quantity) {
            <span class="leader" aria-hidden="true"></span>
            <span class="qty">{{ item().quantity }}</span>
          }
        </button>
        @if (!readonly()) {
          <button type="button" class="edit" [attr.aria-label]="'Editar ' + item().name" (click)="edit.emit()">✎</button>
        }
      </div>
    </div>
  `,
  styles: `
    :host { display: block; }
    .row { min-height: 54px; transition: background .3s; }
    .row.highlight { background: var(--accent-tint); }
    .swipe-content { position: relative; display: flex; align-items: stretch; min-height: 54px; background: var(--paper); }
    .swipe-content.is-dragging { will-change: transform; }
    .row.highlight .swipe-content { background: var(--accent-tint); }
    .toggle { flex: 1; min-width: 0; display: flex; align-items: center; gap: 10px; min-height: 54px; padding: 0 0 0 16px;
      border: 0; background: none; color: var(--ink); font: 400 17px/1.25 var(--font-mono); text-transform: uppercase;
      text-align: left; cursor: pointer; -webkit-tap-highlight-color: transparent; }
    .toggle:disabled { cursor: default; opacity: 1; color: var(--ink); }
    .box { flex: none; font-weight: 600; white-space: pre; }
    .text { display: flex; flex-direction: column; min-width: 0; }
    .name { overflow-wrap: anywhere; }
    .note { text-transform: none; }
    .leader { min-width: 10px; align-self: center; }
    .qty { flex: none; max-width: 40%; overflow-wrap: anywhere; text-align: right; }
    .checked .box { color: var(--accent); }
    .checked .name { text-decoration: line-through; color: var(--muted); }
    .checked .qty { color: var(--muted); }
    .edit { flex: none; width: 48px; border: 0; background: none; color: var(--muted); font-size: 20px;
      font-variant-emoji: text; cursor: pointer; }
    button:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
  `,
})
export class ItemRow {
  readonly item = input.required<ListItem>();
  readonly readonly = input(false);
  readonly highlight = input(false);
  readonly toggled = output<void>();
  readonly edit = output<void>();
}

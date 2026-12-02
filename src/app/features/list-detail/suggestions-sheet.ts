import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { SECTIONS } from '../../domain/model';
import { Suggestion } from '../../domain/suggestions';
import { BottomSheet } from '../../ui/bottom-sheet';

/** "Não está esquecendo nada?" — one tap adds, "não preciso" dismisses for this list type. */
@Component({
  selector: 'app-suggestions-sheet',
  imports: [BottomSheet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-bottom-sheet [open]="open()" (closed)="closed.emit()">
      <h2 class="title">Não está esquecendo nada?</h2>
      @for (s of suggestions(); track s.name) {
        <div class="suggestion">
          <button type="button" class="s-add" [attr.aria-label]="'Adicionar ' + s.name" (click)="add.emit(s)">
            <span class="plus" aria-hidden="true">+</span>
            <span class="s-name">{{ s.name }}</span>
            <span class="s-section">{{ sectionLabel(s) }}</span>
          </button>
          <button type="button" class="s-skip" (click)="skip.emit(s)">não preciso</button>
        </div>
      } @empty {
        <p class="empty">Nada a sugerir por enquanto.</p>
      }
      @if (continueLabel(); as label) {
        <button type="button" class="primary" (click)="continued.emit()">{{ label }}</button>
      } @else {
        <button type="button" class="secondary" (click)="closed.emit()">Fechar</button>
      }
    </app-bottom-sheet>
  `,
  styles: `
    .title { font-size: 1.1rem; margin: 0 0 var(--space-2); }
    .suggestion { display: flex; align-items: center; border-bottom: 1px solid var(--border); }
    .s-add { flex: 1; min-width: 0; display: flex; align-items: center; gap: var(--space-3); min-height: 52px;
      padding: 0 var(--space-1); border: 0; background: none; color: var(--text); font: inherit; text-align: left; cursor: pointer; }
    .plus { width: 28px; height: 28px; display: grid; place-items: center; border-radius: 50%;
      background: var(--accent); color: var(--accent-fg); font-weight: 700; }
    .s-name { flex: 1; }
    .s-section { color: var(--muted); font-size: 12px; text-transform: uppercase; }
    .s-skip { min-height: 44px; padding: 0 var(--space-2); border: 0; background: none; color: var(--text-muted);
      font: inherit; font-size: .85rem; cursor: pointer; }
    .empty { color: var(--text-muted); }
    .primary, .secondary { width: 100%; min-height: 52px; margin-top: var(--space-3); border-radius: var(--radius-lg);
      font: inherit; font-weight: 600; cursor: pointer; border: 1px solid var(--border); }
    .primary { background: var(--accent); color: var(--accent-fg); border-color: var(--accent); }
    .secondary { background: var(--surface-2); color: var(--text); }
  `,
})
export class SuggestionsSheet {
  readonly open = input(false);
  readonly suggestions = input.required<Suggestion[]>();
  /** When set, shows a primary continue button (completion flow); otherwise a plain close. */
  readonly continueLabel = input<string | null>(null);
  readonly add = output<Suggestion>();
  readonly skip = output<Suggestion>();
  readonly continued = output<void>();
  readonly closed = output<void>();

  protected sectionLabel(s: Suggestion): string {
    return SECTIONS.find(x => x.id === s.section)?.label ?? '';
  }
}

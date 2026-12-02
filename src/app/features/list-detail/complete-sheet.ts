import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { BottomSheet } from '../../ui/bottom-sheet';

export type UncheckedChoice = 'move' | 'keep' | 'discard';

@Component({
  selector: 'app-complete-sheet',
  imports: [BottomSheet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-bottom-sheet [open]="open()" (closed)="closed.emit()">
      <h2 class="title">{{ count() === 1 ? 'Sobrou 1 item sem marcar' : 'Sobraram ' + count() + ' itens sem marcar' }}</h2>
      <p class="hint">O que fazer com {{ count() === 1 ? 'ele' : 'eles' }}?</p>
      <button type="button" class="opt" (click)="chosen.emit('move')">Mover para nova lista</button>
      <button type="button" class="opt" (click)="chosen.emit('keep')">Manter nesta lista</button>
      <button type="button" class="opt danger" (click)="chosen.emit('discard')">Descartar</button>
    </app-bottom-sheet>
  `,
  styles: `
    .title { font-size: 1.1rem; margin: 0; }
    .hint { color: var(--text-muted); margin: var(--space-1) 0 var(--space-3); }
    .opt { display: block; width: 100%; min-height: 52px; margin-bottom: var(--space-2); border-radius: var(--radius-lg);
      border: 1px solid var(--border); background: var(--surface-2); color: var(--text); font: inherit; font-weight: 600; cursor: pointer; }
    .opt:first-of-type { background: var(--accent); border-color: var(--accent); color: var(--accent-fg); }
    .danger { color: var(--danger); }
  `,
})
export class CompleteSheet {
  readonly open = input(false);
  readonly count = input.required<number>();
  readonly chosen = output<UncheckedChoice>();
  readonly closed = output<void>();
}

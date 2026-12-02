import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

@Component({
  selector: 'app-bottom-sheet',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (open()) {
      <div class="backdrop" (click)="closed.emit()"></div>
      <div class="sheet" role="dialog" aria-modal="true" (keydown.escape)="closed.emit()">
        <div class="grip" aria-hidden="true"></div>
        <ng-content />
      </div>
    }
  `,
  styles: `
    .backdrop { position: fixed; inset: 0; z-index: 40; background: var(--scrim); animation: fade .15s ease-out; }
    .sheet { position: fixed; left: 0; right: 0; bottom: 0; z-index: 41; max-height: 80dvh; overflow-y: auto;
      padding: var(--space-2) var(--space-4) calc(var(--space-4) + env(safe-area-inset-bottom));
      background: var(--paper); color: var(--ink); border: 2px solid var(--ink); border-bottom: 0;
      border-radius: var(--radius-xl) var(--radius-xl) 0 0; box-shadow: var(--shadow-3);
      animation: rise .2s ease-out; }
    .grip { width: 36px; height: 4px; margin: var(--space-1) auto var(--space-3); border-radius: 2px; background: var(--rule); }
    @keyframes fade { from { opacity: 0; } }
    @keyframes rise { from { transform: translateY(24px); opacity: 0; } }
    @media (prefers-reduced-motion: reduce) { .backdrop, .sheet { animation: none; } }
  `,
})
export class BottomSheet {
  readonly open = input(false);
  readonly closed = output<void>();
}

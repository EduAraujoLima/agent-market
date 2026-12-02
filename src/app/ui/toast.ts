import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ToastService } from './toast.service';

@Component({
  selector: 'app-toast',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (toast.current(); as t) {
      <div class="toast" role="status" aria-live="polite">
        <span class="msg">{{ t.message }}</span>
        @if (t.action; as a) {
          <button type="button" (click)="a.run(); toast.dismiss()">{{ a.label }}</button>
        }
      </div>
    }
  `,
  styles: `
    :host { position: fixed; left: 0; right: 0; z-index: 50; pointer-events: none;
      bottom: calc(var(--bar-h) + 80px); /* above the footer / quick-add bar */ display: flex; justify-content: center; }
    .toast { pointer-events: auto; display: flex; align-items: center; gap: var(--space-3); max-width: min(92vw, 420px);
      padding: var(--space-2) var(--space-4); min-height: 44px; border-radius: var(--radius-lg);
      border: 2px solid var(--toast-fg); font-family: var(--font-mono); font-size: 14px;
      background: var(--toast-bg); color: var(--toast-fg); box-shadow: var(--shadow-2); animation: pop .18s ease-out; }
    button { min-height: 44px; padding: 0 var(--space-2); background: none; border: 0; color: var(--toast-accent);
      font: inherit; font-weight: 600; text-transform: uppercase; cursor: pointer; }
    @keyframes pop { from { opacity: 0; transform: translateY(8px); } }
    @media (prefers-reduced-motion: reduce) { .toast { animation: none; } }
  `,
})
export class Toast {
  protected readonly toast = inject(ToastService);
}

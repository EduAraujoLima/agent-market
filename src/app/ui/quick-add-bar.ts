import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, inject, input, output, signal, viewChild,
} from '@angular/core';
import { pickSubmission } from './autocomplete';

@Component({
  selector: 'app-quick-add-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (text().trim()) {
      <ul class="suggestions" role="listbox">
        @for (s of suggestions(); track s) {
          <li><button type="button" role="option" (mousedown)="$event.preventDefault()" (click)="submit(s)">{{ s }}</button></li>
        }
        @if (suggestions()[0] !== text().trim()) {
          <li><button type="button" class="literal" (mousedown)="$event.preventDefault()" (click)="submit(text())">
            Adicionar “{{ text().trim() }}”</button></li>
        }
      </ul>
    }
    <ng-content select="[chips]" />
    <div class="bar">
      <input #field type="text" enterkeyhint="done" autocomplete="off" autocapitalize="sentences" spellcheck="false"
        [placeholder]="placeholder()" [value]="text()" aria-label="Item a adicionar"
        (input)="onInput($event)" (keydown.enter)="onEnter($event)" />
      <button type="button" class="add" aria-label="Adicionar" (mousedown)="$event.preventDefault()"
        (click)="submit(pick())">+</button>
    </div>
    @if (targetLabel(); as label) {
      <button type="button" class="target" (mousedown)="$event.preventDefault()" (click)="targetClick.emit()">
        {{ label }}</button>
    }
  `,
  styles: `
    :host { display: grid; gap: var(--space-1); position: fixed; left: 0; right: 0; bottom: 0; z-index: 30;
      padding: var(--space-2) var(--space-3) calc(var(--space-2) + env(safe-area-inset-bottom));
      background: var(--paper); color: var(--ink); border-top: 2px solid var(--ink); }
    .bar { display: flex; gap: var(--space-2); }
    input { flex: 1; min-width: 0; min-height: 48px; padding: 0 var(--space-4); border-radius: var(--radius-lg);
      border: 2px solid var(--ink); background: var(--paper); color: var(--ink); font-family: var(--font-mono); font-size: 16px; }
    input::placeholder { color: var(--muted); opacity: 1; }
    input:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
    .add { width: 48px; min-height: 48px; border: 2px solid var(--accent); border-radius: var(--radius-lg); background: var(--accent);
      color: var(--accent-fg); font-family: var(--font-mono); font-size: 26px; line-height: 1; cursor: pointer; }
    .target { justify-self: start; min-height: 44px; padding: 0 var(--space-3); border: 0; background: none;
      color: var(--accent); font-family: var(--font-mono); font-size: 13px; font-weight: 600; text-transform: uppercase; cursor: pointer; }
    .suggestions { list-style: none; margin: 0; padding: 0; border-radius: var(--radius-lg);
      background: var(--paper); border: 2px solid var(--ink); overflow: hidden; }
    .suggestions button { width: 100%; min-height: 44px; padding: 0 var(--space-4); border: 0; background: none;
      color: var(--ink); font-family: var(--font-mono); font-size: 15px; text-align: left; cursor: pointer; }
    .suggestions li + li button { border-top: 2px dashed var(--rule-soft); }
    .literal { color: var(--muted); }
  `,
})
export class QuickAddBar {
  readonly placeholder = input.required<string>();
  readonly targetLabel = input.required<string | null>();
  readonly suggestions = input.required<string[]>();
  readonly submitted = output<string>();
  readonly targetClick = output<void>();
  readonly textChange = output<string>();

  protected readonly text = signal('');
  private readonly field = viewChild.required<ElementRef<HTMLInputElement>>('field');
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  constructor() {
    const destroyRef = inject(DestroyRef);
    // Publish the bar's real height (suggestions included, safe-area included) so the FAB, toast
    // and page padding can stack above it.
    afterNextRender(() => {
      if (typeof ResizeObserver === 'undefined') return;
      const root = document.documentElement;
      const ro = new ResizeObserver(() => root.style.setProperty('--bar-h', `${this.host.nativeElement.offsetHeight}px`));
      ro.observe(this.host.nativeElement);
      destroyRef.onDestroy(() => {
        ro.disconnect();
        root.style.removeProperty('--bar-h');
      });
    });
  }

  private pick(): string {
    return pickSubmission(this.text(), this.suggestions());
  }

  protected onInput(e: Event): void {
    const v = (e.target as HTMLInputElement).value;
    this.text.set(v);
    this.textChange.emit(v);
  }

  protected onEnter(e: Event): void {
    e.preventDefault();
    this.submit(this.pick());
  }

  protected submit(value: string): void {
    const v = value.trim();
    if (!v) return;
    this.submitted.emit(v);
    this.text.set('');
    this.textChange.emit('');
    const input = this.field().nativeElement;
    input.value = '';
    input.focus();
  }
}

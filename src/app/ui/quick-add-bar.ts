import {
  ChangeDetectionStrategy, Component, DestroyRef, booleanAttribute, ElementRef, afterNextRender, inject, input, output, signal, viewChild,
} from '@angular/core';
import { pickSubmission } from './autocomplete';

@Component({
  selector: 'app-quick-add-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.inline]': 'inline()' },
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
        @if (split(label); as parts) {{{ parts[0] }}<span class="dest">{{ parts[1] }}</span>}</button>
    }
  `,
  styles: `
    :host { display: grid; gap: 10px; position: fixed; left: max(12px, env(safe-area-inset-left)); right: max(12px, env(safe-area-inset-right)); bottom: calc(30px + env(safe-area-inset-bottom)); z-index: 30;
      box-sizing: border-box; padding: 10px; background: var(--paper); color: var(--ink);
      border: 2px solid var(--ink); border-radius: var(--radius-lg); max-width: 616px; margin: 0 auto; }
    /* Non-fixed variant: the parent lays the panel out in its own flow (list screen footer). */
    :host(.inline) { position: static; left: auto; right: auto; bottom: auto; max-width: none; margin: 0; z-index: auto; }
    .bar { display: flex; gap: var(--space-2); align-items: center; }
    input { flex: 1; min-width: 0; height: 56px; padding: 0 14px; border-radius: 4px; border: 0; box-sizing: border-box;
      background: var(--paper-2); color: var(--ink); font: 500 18px var(--font-mono); }
    input::placeholder { color: var(--muted); opacity: 1; }
    input:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
    .add { width: 56px; height: 56px; flex: none; border: 0; border-radius: 4px; background: var(--accent);
      color: var(--accent-fg); font-family: var(--font-mono); font-size: 30px; line-height: 1; cursor: pointer; }
    .target { justify-self: start; min-height: 44px; margin: -6px 0 -8px; padding: 0 2px; border: 0; background: none;
      color: var(--muted); font: 400 13px var(--font-mono); cursor: pointer; }
    .dest { color: var(--accent); font-weight: 600; }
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
  /** Lay out in normal flow instead of fixed to the viewport bottom (and do not publish --bar-h). */
  readonly inline = input(false, { transform: booleanAttribute });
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
      if (typeof ResizeObserver === 'undefined' || this.inline()) return;
      const root = document.documentElement;
      // Distance from the viewport bottom to the panel's top, so the box's margin is stacked over too.
      const ro = new ResizeObserver(() => root.style.setProperty(
        '--bar-h', `${Math.round(window.innerHeight - this.host.nativeElement.getBoundingClientRect().top)}px`));
      ro.observe(this.host.nativeElement);
      destroyRef.onDestroy(() => {
        ro.disconnect();
        root.style.removeProperty('--bar-h');
      });
    });
  }

  focus(): void {
    this.field().nativeElement.focus({ preventScroll: true });
  }

  protected split(label: string): [string, string] {
    const i = label.indexOf(': ');
    return i < 0 ? ['', label] : [label.slice(0, i + 2), label.slice(i + 2)];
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

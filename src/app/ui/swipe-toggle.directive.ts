import { DestroyRef, Directive, ElementRef, effect, inject, input, output } from '@angular/core';

const ACTIVATE_PX = 10;
const THRESHOLD = 0.35;
const SUPPRESS_MS = 500;
const SPRING = 'transform .18s ease-out';

/**
 * Swipe-right-to-toggle for a list row. Put it on the row host; the row's content goes in a
 * `.swipe-content` child, which slides over a `.swipe-bg` underlay (created here, label from `swipeLabel`).
 *
 * - Pointer Events only; the host gets `touch-action: pan-y`, so the browser keeps vertical scrolling and
 *   sends `pointercancel` if it takes the gesture over. The drag also only activates once |dx| > |dy| and
 *   |dx| > 10px; a gesture that turns out vertical first is ignored until the next pointerdown.
 * - Release at >= 35% of the host width emits `swiped` and springs back; anything less, or a cancel, just springs back.
 * - The click the browser fires after any activated drag is swallowed in the capture phase, so a swipe never also taps.
 */
@Directive({
  selector: '[appSwipeToggle]',
  host: {
    '[style.touch-action]': "'pan-y'",
    '[style.position]': "'relative'",
    '[style.overflow]': "'hidden'",
    '(pointerdown)': 'down($event)',
  },
})
export class SwipeToggleDirective {
  readonly swipeLabel = input('NO CARRINHO');
  readonly swipeDisabled = input(false);
  readonly swiped = output<void>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly stamp = this.createUnderlay();
  private pointerId: number | null = null;
  private startX = 0;
  private startY = 0;
  private dx = 0;
  private active = false;
  private suppress = false;
  private suppressTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    effect(() => { this.stamp.textContent = this.swipeLabel(); });
    // Release/cancel are listened for on window while a press is tracked: a mouse released outside the row
    // never reaches the host, which used to leave the gesture stuck.
    // pointermove fires constantly: a plain listener (not a host binding) keeps it from scheduling change detection.
    const onMove = (e: PointerEvent) => this.move(e);
    this.host.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', this.onUp);
    window.addEventListener('pointercancel', this.onCancel);
    const onClick = (e: Event) => {
      if (!this.suppress) return;
      this.suppress = false;
      e.stopPropagation();
      e.preventDefault();
    };
    this.host.addEventListener('click', onClick, true);
    inject(DestroyRef).onDestroy(() => {
      this.host.removeEventListener('click', onClick, true);
      this.host.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', this.onUp);
      window.removeEventListener('pointercancel', this.onCancel);
      clearTimeout(this.suppressTimer);
    });
  }

  /** Underlay + stamp; styled by the global `.swipe-bg` / `.swipe-stamp` rules in _primitives.scss. Returns the stamp. */
  private createUnderlay(): HTMLElement {
    const bg = document.createElement('div');
    bg.className = 'swipe-bg';
    bg.setAttribute('aria-hidden', 'true');
    const stamp = document.createElement('span');
    stamp.className = 'swipe-stamp';
    bg.append(stamp);
    this.host.prepend(bg);
    return stamp;
  }

  private content(): HTMLElement | null {
    return this.host.querySelector<HTMLElement>('.swipe-content');
  }

  protected down(e: PointerEvent): void {
    if (this.swipeDisabled() || e.isPrimary === false || (e.pointerType === 'mouse' && e.button !== 0)) return;
    clearTimeout(this.suppressTimer);
    this.suppress = false;
    this.pointerId = e.pointerId;
    this.startX = e.clientX;
    this.startY = e.clientY;
    this.dx = 0;
    this.active = false;
  }

  private move(e: PointerEvent): void {
    if (e.pointerId !== this.pointerId) return;
    if (e.pointerType === 'mouse' && !(e.buttons & 1)) { // button released somewhere we did not see
      this.finish(false);
      return;
    }
    const dx = e.clientX - this.startX;
    const dy = e.clientY - this.startY;
    if (!this.active) {
      if (Math.abs(dy) > ACTIVATE_PX && Math.abs(dy) >= Math.abs(dx)) {
        this.pointerId = null; // vertical scroll gesture: leave it alone for good
        return;
      }
      if (!(Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > ACTIVATE_PX)) return;
      this.active = true;
      try { this.host.setPointerCapture?.(e.pointerId); } catch { /* synthetic pointer */ }
    }
    this.dx = Math.max(0, dx);
    const c = this.content();
    if (c) {
      c.style.transition = 'none';
      c.classList.add('is-dragging');
      c.style.transform = this.dx ? `translateX(${this.dx}px)` : '';
    }
  }

  private readonly onUp = (e: PointerEvent): void => {
    if (e.pointerId !== this.pointerId) return;
    const commit = this.active && this.dx >= THRESHOLD * this.host.getBoundingClientRect().width;
    this.finish(true);
    if (commit) this.swiped.emit();
  };

  private readonly onCancel = (e: PointerEvent): void => {
    if (e.pointerId === this.pointerId) this.finish(false);
  };

  /** `suppressClick`: arm the swallow of the click that follows a real pointerup (a cancel produces no click). */
  private finish(suppressClick: boolean): void {
    if (this.active) {
      try { if (this.pointerId !== null) this.host.releasePointerCapture?.(this.pointerId); } catch { /* not captured */ }
      if (suppressClick) {
        this.suppress = true;
        this.suppressTimer = setTimeout(() => (this.suppress = false), SUPPRESS_MS);
      }
    }
    this.pointerId = null;
    this.active = false;
    this.dx = 0;
    const c = this.content();
    if (c) {
      const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
      c.style.transition = reduce ? 'none' : SPRING;
      c.style.transform = '';
      c.classList.remove('is-dragging');
    }
  }
}

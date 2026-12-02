import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SwipeToggleDirective } from './swipe-toggle.directive';

@Component({
  imports: [SwipeToggleDirective],
  template: `
    <div class="host" appSwipeToggle [swipeLabel]="label()" [swipeDisabled]="disabled()" (swiped)="swiped()">
      <div class="swipe-content"><button type="button" class="tap" (click)="tapped()">Item</button></div>
    </div>
  `,
})
class Host {
  readonly label = signal('NO CARRINHO');
  readonly disabled = signal(false);
  readonly swiped = vi.fn();
  readonly tapped = vi.fn();
}

function mouse(type: string, x: number, buttons: number): Event {
  return Object.assign(new MouseEvent(type, { clientX: x, clientY: 100, bubbles: true, buttons, button: 0 }), { pointerId: 1, pointerType: 'mouse', isPrimary: true });
}

const WIDTH = 300;
const THRESHOLD = 0.35 * WIDTH; // 105px

function ptr(type: string, x: number, y: number, id = 1): Event {
  const init = { clientX: x, clientY: y, bubbles: true, cancelable: true, pointerId: id, button: 0, isPrimary: true, pointerType: 'touch' };
  return typeof PointerEvent === 'function' ? new PointerEvent(type, init) : Object.assign(new MouseEvent(type, init), { pointerId: id });
}

describe('SwipeToggleDirective', () => {
  let fixture: ComponentFixture<Host>;
  let host: HTMLElement;
  let content: HTMLElement;
  let cmp: Host;

  const fire = (type: string, x: number, y = 0) => host.dispatchEvent(ptr(type, x, y));
  const drag = (dx: number, dy = 0, end = 'pointerup') => {
    fire('pointerdown', 50, 100);
    fire('pointermove', 50 + dx / 2, 100 + dy / 2);
    fire('pointermove', 50 + dx, 100 + dy);
    fire(end, 50 + dx, 100 + dy);
  };

  beforeEach(async () => {
    TestBed.configureTestingModule({});
    fixture = TestBed.createComponent(Host);
    cmp = fixture.componentInstance;
    document.body.appendChild(fixture.nativeElement);
    await fixture.whenStable();
    host = fixture.nativeElement.querySelector('.host');
    content = host.querySelector('.swipe-content')!;
    host.getBoundingClientRect = () => ({ width: WIDTH, height: 54, left: 0, top: 0, right: WIDTH, bottom: 54, x: 0, y: 0, toJSON: () => ({}) });
  });
  afterEach(() => fixture.nativeElement.remove());

  it('sets touch-action: pan-y and creates the underlay with the default label', () => {
    expect(host.style.touchAction).toBe('pan-y');
    const bg = host.querySelector('.swipe-bg')!;
    expect(bg.querySelector('.swipe-stamp')!.textContent!.trim()).toBe('NO CARRINHO');
    expect(bg.getAttribute('aria-hidden')).toBe('true');
  });

  it('uses a custom swipeLabel', async () => {
    cmp.label.set('FALTA');
    await fixture.whenStable();
    expect(host.querySelector('.swipe-bg')!.textContent!.trim()).toBe('FALTA');
  });

  it('emits swiped when released past 35% of the host width, and springs back', () => {
    drag(THRESHOLD + 5);
    expect(cmp.swiped).toHaveBeenCalledTimes(1);
    expect(content.style.transform).toBe('');
  });

  it('translates the content while dragging', () => {
    fire('pointerdown', 50, 100);
    fire('pointermove', 90, 100);
    expect(content.style.transform).toBe('translateX(40px)');
    fire('pointerup', 90, 100);
  });

  it('does not emit when released before the threshold', () => {
    drag(THRESHOLD - 10);
    expect(cmp.swiped).not.toHaveBeenCalled();
    expect(content.style.transform).toBe('');
  });

  it('a vertical drag neither emits nor translates (does not hijack scrolling)', () => {
    fire('pointerdown', 50, 100);
    fire('pointermove', 55, 140);
    expect(content.style.transform).toBe('');
    fire('pointermove', 50 + THRESHOLD + 20, 150);
    expect(content.style.transform).toBe('');
    fire('pointerup', 50 + THRESHOLD + 20, 150);
    expect(cmp.swiped).not.toHaveBeenCalled();
  });

  it('needs more than 10px horizontally to activate', () => {
    fire('pointerdown', 50, 100);
    fire('pointermove', 59, 100);
    expect(content.style.transform).toBe('');
    fire('pointermove', 62, 100);
    expect(content.style.transform).toBe('translateX(12px)');
    fire('pointerup', 62, 100);
  });

  it('a leftward drag never moves the content nor emits', () => {
    drag(-(THRESHOLD + 50));
    expect(cmp.swiped).not.toHaveBeenCalled();
    expect(content.style.transform).toBe('');
  });

  it('pointercancel springs back without emitting', () => {
    fire('pointerdown', 50, 100);
    fire('pointermove', 50 + THRESHOLD + 30, 100);
    expect(content.style.transform).not.toBe('');
    fire('pointercancel', 50 + THRESHOLD + 30, 100);
    expect(content.style.transform).toBe('');
    expect(cmp.swiped).not.toHaveBeenCalled();
  });

  it('suppresses the click that follows an emitted swipe (no double toggle), then taps work again', () => {
    drag(THRESHOLD + 5);
    host.querySelector<HTMLElement>('.tap')!.click();
    expect(cmp.tapped).not.toHaveBeenCalled();
    host.querySelector<HTMLElement>('.tap')!.click();
    expect(cmp.tapped).toHaveBeenCalledTimes(1);
  });

  it('a mouse released outside the row does not leave the gesture stuck', () => {
    host.dispatchEvent(mouse('pointerdown', 50, 1));
    host.dispatchEvent(mouse('pointermove', 55, 1));
    // released outside: the host never sees pointerup; later hover moves have no button held
    host.dispatchEvent(mouse('pointermove', 50 + THRESHOLD + 40, 0));
    expect(content.style.transform).toBe('');
    host.dispatchEvent(mouse('pointerup', 50 + THRESHOLD + 40, 0));
    expect(cmp.swiped).not.toHaveBeenCalled();
    host.dispatchEvent(mouse('pointerdown', 50, 1));
    host.dispatchEvent(mouse('pointermove', 50 + THRESHOLD + 10, 1));
    host.dispatchEvent(mouse('pointerup', 50 + THRESHOLD + 10, 0));
    expect(cmp.swiped).toHaveBeenCalledTimes(1);
  });

  it('a new primary touch after a lost pointerup still swipes', () => {
    fire('pointerdown', 50, 100); // pointerup never arrives (lost)
    drag(THRESHOLD + 5);
    expect(cmp.swiped).toHaveBeenCalledTimes(1);
  });

  it('a release on window (outside the host) ends the press', () => {
    fire('pointerdown', 50, 100);
    window.dispatchEvent(ptr('pointerup', 50, 100));
    fire('pointermove', 50 + THRESHOLD + 40, 100);
    expect(content.style.transform).toBe('');
  });

  it('does not arm click suppression on pointercancel', () => {
    fire('pointerdown', 50, 100);
    fire('pointermove', 50 + 40, 100);
    fire('pointercancel', 90, 100);
    host.querySelector<HTMLElement>('.tap')!.click();
    expect(cmp.tapped).toHaveBeenCalledTimes(1);
  });

  it('marks the content while dragging (shadow) and clears it after', () => {
    fire('pointerdown', 50, 100);
    fire('pointermove', 90, 100);
    expect(content.classList.contains('is-dragging')).toBe(true);
    fire('pointerup', 90, 100);
    expect(content.classList.contains('is-dragging')).toBe(false);
  });

  it('also suppresses the click after a drag that sprang back', () => {
    drag(40);
    host.querySelector<HTMLElement>('.tap')!.click();
    expect(cmp.tapped).not.toHaveBeenCalled();
  });

  it('a plain tap (no movement) still reaches the content click handler', () => {
    fire('pointerdown', 50, 100);
    fire('pointerup', 50, 100);
    host.querySelector<HTMLElement>('.tap')!.click();
    expect(cmp.tapped).toHaveBeenCalledTimes(1);
    expect(cmp.swiped).not.toHaveBeenCalled();
  });

  it('a stale suppression does not eat the next tap after a new pointerdown', () => {
    drag(THRESHOLD + 5);
    fire('pointerdown', 50, 100);
    fire('pointerup', 50, 100);
    host.querySelector<HTMLElement>('.tap')!.click();
    expect(cmp.tapped).toHaveBeenCalledTimes(1);
  });

  it('does nothing when swipeDisabled', async () => {
    cmp.disabled.set(true);
    await fixture.whenStable();
    drag(THRESHOLD + 50);
    expect(cmp.swiped).not.toHaveBeenCalled();
    expect(content.style.transform).toBe('');
  });

  it('has no transition under prefers-reduced-motion, a short one otherwise', () => {
    const mq = (reduce: boolean) => (q: string) => ({ matches: reduce && q.includes('reduce'), media: q }) as MediaQueryList;
    vi.stubGlobal('matchMedia', mq(true));
    drag(40);
    expect(content.style.transition).toBe('none');
    vi.stubGlobal('matchMedia', mq(false));
    drag(40);
    expect(content.style.transition).toContain('transform');
    vi.unstubAllGlobals();
  });
});

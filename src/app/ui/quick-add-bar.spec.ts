import { ErrorHandler } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { QuickAddBar } from './quick-add-bar';

function mount(suggestions: string[]) {
  TestBed.configureTestingModule({});
  const fixture = TestBed.createComponent(QuickAddBar);
  fixture.componentRef.setInput('placeholder', 'x');
  fixture.componentRef.setInput('targetLabel', null);
  fixture.componentRef.setInput('suggestions', suggestions);
  const submitted: string[] = [];
  fixture.componentInstance.submitted.subscribe(v => submitted.push(v));
  document.body.appendChild(fixture.nativeElement);
  return { fixture, submitted };
}
async function typeAndEnter(fixture: ReturnType<typeof mount>['fixture'], text: string) {
  const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;
  input.value = text;
  input.dispatchEvent(new Event('input'));
  await fixture.whenStable();
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
}

describe('QuickAddBar submit pick (R9)', () => {
  it('Enter adds the literal text when several suggestions exist and none matches exactly', async () => {
    const { fixture, submitted } = mount(['Pão francês', 'Pão de forma']);
    await typeAndEnter(fixture, 'pão');
    expect(submitted).toEqual(['pão']);
    fixture.nativeElement.remove();
  });
  it('Enter uses the only suggestion', async () => {
    const { fixture, submitted } = mount(['Dipirona']);
    await typeAndEnter(fixture, 'dipi');
    expect(submitted).toEqual(['Dipirona']);
    fixture.nativeElement.remove();
  });
  it('the + button follows the same pick', async () => {
    const { fixture, submitted } = mount(['Pão francês', 'Pão de forma']);
    await typeAndEnter(fixture, 'pão');
    submitted.length = 0;
    const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;
    input.value = 'pão';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    (fixture.nativeElement.querySelector('.add') as HTMLButtonElement).click();
    expect(submitted).toEqual(['pão']);
    fixture.nativeElement.remove();
  });
});

describe('QuickAddBar height publishing', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('observes on mount without errors, then disconnects and clears --bar-h on destroy', async () => {
    const disconnect = vi.fn();
    const observe = vi.fn();
    vi.stubGlobal('ResizeObserver', class { observe = observe; disconnect = disconnect; });
    const handleError = vi.fn();
    TestBed.configureTestingModule({ providers: [{ provide: ErrorHandler, useValue: { handleError } }] });

    const fixture = TestBed.createComponent(QuickAddBar);
    fixture.componentRef.setInput('placeholder', 'x');
    fixture.componentRef.setInput('targetLabel', null);
    fixture.componentRef.setInput('suggestions', []);
    await fixture.whenStable();
    document.documentElement.style.setProperty('--bar-h', '99px');
    expect(observe).toHaveBeenCalled();

    fixture.destroy();
    expect(disconnect).toHaveBeenCalled();
    expect(document.documentElement.style.getPropertyValue('--bar-h')).toBe('');
    expect(handleError).not.toHaveBeenCalled();
  });
});

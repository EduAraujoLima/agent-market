import { ErrorHandler } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { QuickAddBar } from './quick-add-bar';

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

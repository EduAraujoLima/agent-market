import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { Toast } from './toast';
import { ToastService } from './toast.service';

describe('Toast', () => {
  it('renders the message and runs the action', async () => {
    const fixture = TestBed.createComponent(Toast);
    const run = vi.fn();
    TestBed.inject(ToastService).show('Feito', { label: 'Desfazer', run });
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Feito');
    (el.querySelector('button') as HTMLButtonElement).click();
    expect(run).toHaveBeenCalled();
    fixture.detectChanges();
    expect(el.textContent).not.toContain('Feito');
  });
});

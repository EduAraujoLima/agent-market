import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import { App } from './app';
import { PwaService } from './platform/pwa.service';
import { ShoppingStore } from './state/shopping-store';

function setup(opts: { initError?: boolean; update?: boolean; hint?: boolean } = {}) {
  const pwa = {
    init: vi.fn(),
    updateAvailable: signal(!!opts.update),
    showInstallHint: signal(!!opts.hint),
    applyUpdate: vi.fn(async () => undefined),
    dismissInstallHint: vi.fn(async () => undefined),
  };
  TestBed.configureTestingModule({
    imports: [App],
    providers: [
      provideRouter([]),
      { provide: PwaService, useValue: pwa },
      { provide: ShoppingStore, useValue: { initError: signal(!!opts.initError) } },
    ],
  });
  const fixture = TestBed.createComponent(App);
  return { fixture, pwa, el: fixture.nativeElement as HTMLElement };
}

describe('App', () => {
  it('creates and renders a router-outlet', async () => {
    const { fixture, el, pwa } = setup();
    await fixture.whenStable();
    expect(el.querySelector('router-outlet')).not.toBeNull();
    expect(el.querySelector('.banner')).toBeNull();
    expect(pwa.init).toHaveBeenCalledTimes(1);
  });

  it('shows the update banner and applies the update on click', async () => {
    const { fixture, el, pwa } = setup({ update: true });
    await fixture.whenStable();
    expect(el.textContent).toContain('Nova versão disponível — atualizar');
    el.querySelector<HTMLButtonElement>('.banner button')!.click();
    expect(pwa.applyUpdate).toHaveBeenCalled();
  });

  it('shows the install hint and dismisses it with Entendi', async () => {
    const { fixture, el, pwa } = setup({ hint: true });
    await fixture.whenStable();
    expect(el.textContent).toContain('Para instalar: toque em Compartilhar e depois em "Adicionar à Tela de Início"');
    const btn = el.querySelector<HTMLButtonElement>('.banner button')!;
    expect(btn.textContent).toContain('Entendi');
    btn.click();
    expect(pwa.dismissInstallHint).toHaveBeenCalled();
  });

  it('shows a full-screen message instead of the app when the database cannot be opened', async () => {
    const { fixture, el } = setup({ initError: true });
    await fixture.whenStable();
    expect(el.querySelector('.fatal')?.textContent).toContain(
      'Não foi possível abrir os dados do app. Se estiver em uma aba privada, abra em uma aba normal.',
    );
    expect(el.querySelector('router-outlet')).toBeNull();
  });
});

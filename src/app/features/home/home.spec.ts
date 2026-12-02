import { TestBed, ComponentFixture } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Dexie from 'dexie';
import { DB_NAME, ShoppingRepository } from '../../data/shopping-repository';
import { ShoppingStore } from '../../state/shopping-store';
import { ToastService } from '../../ui/toast.service';
import { Toast } from '../../ui/toast';
import { Home } from './home';

describe('Home', () => {
  let store: ShoppingStore;
  let repo: ShoppingRepository;
  let dbName: string;
  let fixture: ComponentFixture<Home>;
  let toastFixture: ComponentFixture<Toast>;
  let n = 0;

  const el = () => fixture.nativeElement as HTMLElement;
  const input = () => el().querySelector('input') as HTMLInputElement;

  async function mount() {
    // Creating a fixture removes earlier root elements, so Home is created last; focus needs a connected element.
    toastFixture = TestBed.createComponent(Toast);
    fixture = TestBed.createComponent(Home);
    document.body.appendChild(fixture.nativeElement);
    await fixture.whenStable();
    toastFixture.detectChanges();
  }
  async function type(text: string) {
    input().value = text;
    input().dispatchEvent(new Event('input'));
    await fixture.whenStable();
  }
  function enter() {
    input().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  }
  /** Waits for the in-flight quickAdd to finish (it toasts at the end) so teardown doesn't close the DB under it. */
  const settled = () => vi.waitFor(() => expect(TestBed.inject(ToastService).current()).not.toBeNull());
  const toastText = () => (toastFixture.nativeElement as HTMLElement).textContent ?? '';

  beforeEach(async () => {
    dbName = `home-test-${Date.now()}-${n++}`;
    TestBed.configureTestingModule({
      providers: [{ provide: DB_NAME, useValue: dbName }, provideRouter([])],
    });
    store = TestBed.inject(ShoppingStore);
    repo = TestBed.inject(ShoppingRepository);
    await store.init();
  });
  afterEach(async () => {
    fixture?.nativeElement.remove();
    TestBed.inject(ToastService).dismiss();
    repo.close();
    await Dexie.delete(dbName);
  });

  it('renders list rows with n/total, type label as text and a progress bar only when n > 0', async () => {
    const compra = await store.createList({ name: 'Compra da semana', type: 'mercado' });
    for (const name of ['Arroz', 'Feijão', 'Leite']) await store.addItem(compra.id, { name });
    await store.toggleItem(store.itemsFor(compra.id)()[0].id);
    await store.createList({ name: 'Reposição', type: 'farmacia' });
    await mount();

    const rows = [...el().querySelectorAll('.list-row')];
    const text = (r: Element, sel: string) => r.querySelector(sel)!.textContent!.trim();
    expect(rows.map(r => `${text(r, '.name')} ${text(r, '.count')}`).sort()).toEqual(['Compra da semana 1/3', 'Reposição 0/0']);
    const byName = (n: string) => rows.find(r => text(r, '.name') === n)!;
    expect(text(byName('Compra da semana'), '.meta')).toBe('Mercado');
    expect(text(byName('Reposição'), '.meta')).toBe('Farmácia');
    const bar = byName('Compra da semana').querySelector('[role="progressbar"]')!;
    expect(bar.getAttribute('aria-valuenow')).toBe('1');
    expect(bar.getAttribute('aria-valuemax')).toBe('3');
    expect(byName('Reposição').querySelector('[role="progressbar"]')).toBeNull();
    expect(el().textContent).not.toMatch(/\p{Extended_Pictographic}/u);
    expect(el().querySelector('a[href="/nova"]')?.textContent).toContain('Nova lista');
    expect(el().textContent).toContain('Modelos');
    expect(el().textContent).toContain('Histórico');
    expect(el().textContent).toContain('Config');
  });

  describe('headline', () => {
    const headline = () => el().querySelector('h1')!.textContent!.trim();

    it('is "Nenhuma lista aberta" with no active lists', async () => {
      await mount();
      expect(headline()).toBe('Nenhuma lista aberta');
    });

    it('counts remaining items on the most recently used list, plural and singular', async () => {
      const antiga = await store.createList({ name: 'Antiga', type: 'casa' });
      await store.addItem(antiga.id, { name: 'Vela' });
      const compra = await store.createList({ name: 'Compra da semana', type: 'mercado' });
      for (const name of ['Arroz', 'Feijão']) await store.addItem(compra.id, { name });
      await mount();
      expect(headline()).toBe('Faltam 2 itens em Compra da semana');
      await store.toggleItem(store.itemsFor(compra.id)()[0].id);
      await fixture.whenStable();
      expect(headline()).toBe('Falta 1 item em Compra da semana');
    });

    it('says everything is in the cart when all items are checked', async () => {
      const compra = await store.createList({ name: 'Compra da semana', type: 'mercado' });
      await store.addItem(compra.id, { name: 'Arroz' });
      await store.toggleItem(store.itemsFor(compra.id)()[0].id);
      await mount();
      expect(headline()).toBe('Tudo no carrinho em Compra da semana');
    });

    it('says the list is empty when it has no items', async () => {
      await store.createList({ name: 'Compras', type: 'mercado' });
      await mount();
      expect(headline()).toBe('Lista Compras está vazia');
    });

    it('shows an uppercase pt-BR date line without dots', async () => {
      await mount();
      expect(el().querySelector('.date')!.textContent!.trim()).toMatch(/^[A-ZÀ-Ú]{3}\s*,? ?\d{2}\/\d{2}\/\d{4}$/);
    });
  });

  it('hides the chips while the input has text', async () => {
    await store.createList({ name: 'Compra da semana', type: 'mercado' });
    await mount();
    expect(el().querySelectorAll('.chip-add').length).toBeGreaterThan(0);
    const input = el().querySelector('app-quick-add-bar input') as HTMLInputElement;
    input.value = 'lei';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(el().querySelectorAll('.chip-add').length).toBe(0);
  });

  it('chips offer up to 3 suggestions and tapping one quick-adds to the target and toasts', async () => {
    const compra = await store.createList({ name: 'Compra da semana', type: 'mercado' });
    await mount();
    const expected = store.suggestionsFor(compra.id).slice(0, 3).map(s => s.name);
    expect(expected.length).toBeGreaterThan(0);
    const chips = [...el().querySelectorAll('.chip-add')] as HTMLButtonElement[];
    expect(chips.map(c => c.textContent!.trim())).toEqual(expected.map(n => `+ ${n}`));
    const spy = vi.spyOn(store, 'quickAdd');
    chips[0].click();
    await vi.waitFor(() => expect(spy).toHaveBeenCalledWith(expected[0], compra.id));
    await vi.waitFor(() => {
      toastFixture.detectChanges();
      expect(toastText()).toContain(`${expected[0]} adicionado em Compra da semana`);
    });
  });

  it('shows the resolved target for the typed item', async () => {
    await store.createList({ name: 'Reposição', type: 'farmacia' });
    await store.createList({ name: 'Compras', type: 'mercado' });
    await mount();
    await type('dipi');
    expect(el().querySelector('.target')!.textContent).toContain('destino: Reposição');
    expect(el().textContent).toContain('Dipirona');
  });

  it('Enter with several suggestions and no exact match adds the literal text; the label follows that pick', async () => {
    await store.createList({ name: 'Compras', type: 'mercado' });
    await store.createList({ name: 'Casa', type: 'casa' });
    await store.addItem((await store.createList({ name: 'Padaria', type: 'feira' })).id, { name: 'Pão de forma' });
    await mount();
    const spy = vi.spyOn(store, 'quickAdd');
    await type('pão');
    expect(el().querySelectorAll('[role="option"]').length).toBeGreaterThan(1);
    expect(el().querySelector('.target')!.textContent).toContain(store.quickAddTarget('pão')!.name);
    enter();
    await vi.waitFor(() => expect(spy).toHaveBeenCalledWith('pão', undefined));
    await settled();
  });

  it('Enter adds via quickAdd, toasts, clears and keeps focus', async () => {
    await store.createList({ name: 'Reposição', type: 'farmacia' });
    await store.createList({ name: 'Compras', type: 'mercado' });
    await mount();
    const spy = vi.spyOn(store, 'quickAdd');
    await type('dipi');
   
    enter();
    await vi.waitFor(() => {
      toastFixture.detectChanges();
      expect(toastText()).toContain('Dipirona adicionado em Reposição');
    });
    expect(spy).toHaveBeenCalledWith('Dipirona', undefined);
    expect(input().value).toBe('');
    expect(document.activeElement).toBe(input());
  });

  it('literal row adds exactly what was typed', async () => {
    await store.createList({ name: 'Compras', type: 'mercado' });
    await mount();
    const spy = vi.spyOn(store, 'quickAdd');
    await type('dipi');
    const literal = [...el().querySelectorAll('button')].find(b => b.textContent!.includes('Adicionar “dipi”'))!;
    literal.click();
    await vi.waitFor(() => expect(spy).toHaveBeenCalledWith('dipi', undefined));
    await settled();
  });

  it('toasts a duplicate', async () => {
    const farm = await store.createList({ name: 'Reposição', type: 'farmacia' });
    await store.addItem(farm.id, { name: 'Dipirona' });
    await mount();
    await type('dipirona');
    enter();
    await vi.waitFor(() => {
      toastFixture.detectChanges();
      expect(toastText()).toContain('Dipirona já está em Reposição');
    });
  });

  it('target sheet lists active lists and the choice is passed as targetListId', async () => {
    await store.createList({ name: 'Reposição', type: 'farmacia' });
    const casa = await store.createList({ name: 'Casa nova', type: 'casa' });
    await mount();
    const spy = vi.spyOn(store, 'quickAdd');
    (el().querySelector('.target') as HTMLButtonElement).click();
    await fixture.whenStable();
    const options = [...el().querySelectorAll('app-bottom-sheet .sheet-option')];
    expect(options.map(o => o.textContent!.trim())).toEqual(
      expect.arrayContaining([expect.stringContaining('Reposição'), expect.stringContaining('Casa nova')]),
    );
    (options.find(o => o.textContent!.includes('Casa nova')) as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(el().querySelector('.target')!.textContent).toContain('destino: Casa nova');

    await type('Arroz');
    enter();
    await vi.waitFor(() => expect(spy).toHaveBeenCalledWith('Arroz', casa.id));
    await settled();
  });

  it('with no lists the label reads destino: Compras (nova)', async () => {
    await mount();
    expect(el().querySelector('.target')!.textContent).toContain('destino: Compras (nova)');
  });

  it('with no lists, quick-add creates Compras and toasts', async () => {
    await mount();
    await type('Arroz');
    enter();
    await vi.waitFor(() => {
      toastFixture.detectChanges();
      expect(toastText()).toContain('Arroz adicionado em Compras');
    });
    expect(store.activeLists().map(l => l.name)).toEqual(['Compras']);
  });

  it('shows an error toast when quickAdd rejects', async () => {
    await mount();
    vi.spyOn(store, 'quickAdd').mockRejectedValue(new Error('boom'));
    await type('Arroz');
    enter();
    await vi.waitFor(() => {
      toastFixture.detectChanges();
      expect(toastText()).toContain('Não foi possível adicionar “Arroz”. Tente de novo.');
    });
  });

  describe('backup reminder banner', () => {
    afterEach(() => vi.useRealTimers());
    const banner = () => el().querySelector('.backup-banner') as HTMLElement | null;

    it('is hidden for a fresh install', async () => {
      await mount();
      expect(banner()).toBeNull();
    });

    it('shows after 14+ days with an Exportar link, and dismisses for the session', async () => {
      vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 20 * 86400000 });
      await mount();
      expect(banner()!.textContent).toContain('Faz tempo que você não faz backup');
      const link = banner()!.querySelector('a')!;
      expect(link.textContent).toContain('Exportar');
      expect(link.getAttribute('href')).toBe('/config');
      (banner()!.querySelector('button') as HTMLElement).click();
      await fixture.whenStable();
      expect(banner()).toBeNull();
      fixture.nativeElement.remove();
      await mount();
      expect(banner()).toBeNull();
    });
  });
});

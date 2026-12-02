import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, ParamMap, Router } from '@angular/router';
import Dexie from 'dexie';
import { BehaviorSubject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DB_NAME, ShoppingRepository } from '../../data/shopping-repository';
import { formatListForWhatsApp } from '../../domain/whatsapp';
import { ShareService } from '../../platform/share.service';
import { ShoppingStore } from '../../state/shopping-store';
import { Toast } from '../../ui/toast';
import { ToastService } from '../../ui/toast.service';
import { ListDetail } from './list-detail';

describe('ListDetail', () => {
  let store: ShoppingStore;
  let repo: ShoppingRepository;
  let dbName: string;
  let fixture: ComponentFixture<ListDetail>;
  let toastFixture: ComponentFixture<Toast>;
  let router: Router;
  let share: { shareText: ReturnType<typeof vi.fn> };
  let navigate: ReturnType<typeof vi.spyOn>;
  let params: BehaviorSubject<ParamMap>;
  let n = 0;

  const el = () => fixture.nativeElement as HTMLElement;
  const toastText = () => (toastFixture.nativeElement as HTMLElement).textContent ?? '';
  const btn = (text: string) =>
    [...el().querySelectorAll('button')].find(
      b => b.textContent!.includes(text) || b.getAttribute('aria-label') === text,
    ) as HTMLButtonElement;
  const rowNames = () => [...el().querySelectorAll('app-item-row .name')].map(e => e.textContent!.trim());
  const rowByName = (name: string) =>
    [...el().querySelectorAll('app-item-row')].find(r => r.querySelector('.name')!.textContent!.includes(name))!;
  async function click(b: HTMLElement) {
    b.click();
    await fixture.whenStable();
  }
  const swipeRow = (name: string) => rowByName(name).querySelector('.row') as HTMLElement;
  function pointer(target: HTMLElement, type: string, x: number, y = 0) {
    const init = { clientX: x, clientY: y, bubbles: true, cancelable: true, pointerId: 7, button: 0, isPrimary: true, pointerType: 'touch' };
    target.dispatchEvent(typeof PointerEvent === 'function'
      ? new PointerEvent(type, init)
      : Object.assign(new MouseEvent(type, init), { pointerId: 7 }));
  }
  /** Drags a row `frac` of its (mocked, 300px) width to the right and releases. */
  async function swipe(name: string, frac: number) {
    const row = swipeRow(name);
    row.getBoundingClientRect = () => ({ width: 300, height: 54, left: 0, top: 0, right: 300, bottom: 54, x: 0, y: 0, toJSON: () => ({}) });
    pointer(row, 'pointerdown', 20);
    pointer(row, 'pointermove', 20 + (300 * frac) / 2);
    pointer(row, 'pointermove', 20 + 300 * frac);
    pointer(row, 'pointerup', 20 + 300 * frac);
    await fixture.whenStable();
  }
  const filterBtn = (label: string) => btn(label);
  async function openAdd() {
    if (btn('Adicionar item').getAttribute('aria-expanded') !== 'true') await click(btn('Adicionar item'));
  }
  async function type(text: string) {
    await openAdd();
    const input = el().querySelector('app-quick-add-bar input') as HTMLInputElement;
    input.value = text;
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    return input;
  }
  async function mount(listId: string) {
    params.next(convertToParamMap({ id: listId }));
    toastFixture = TestBed.createComponent(Toast);
    fixture = TestBed.createComponent(ListDetail);
    document.body.appendChild(fixture.nativeElement);
    await fixture.whenStable();
    toastFixture.detectChanges();
  }
  async function seed() {
    const list = await store.createList({ name: 'Compra da semana', type: 'mercado' });
    await store.addItem(list.id, { name: 'Banana', section: 'hortifruti' });
    await store.addItem(list.id, { name: 'Arroz', section: 'mercearia' });
    await store.addItem(list.id, { name: 'Pão', section: 'padaria' });
    await store.addItem(list.id, { name: 'Feijão', section: 'mercearia' });
    return list;
  }
  const items = (id: string) => store.itemsFor(id)();

  beforeEach(async () => {
    dbName = `list-detail-test-${Date.now()}-${n++}`;
    params = new BehaviorSubject(convertToParamMap({}));
    share = { shareText: vi.fn().mockResolvedValue('shared') };
    TestBed.configureTestingModule({
      providers: [
        { provide: DB_NAME, useValue: dbName },
        { provide: ShareService, useValue: share },
        { provide: ActivatedRoute, useValue: { paramMap: params } },
      ],
    });
    store = TestBed.inject(ShoppingStore);
    repo = TestBed.inject(ShoppingRepository);
    router = TestBed.inject(Router);
    navigate = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    await store.init();
  });
  afterEach(async () => {
    fixture?.nativeElement.remove();
    TestBed.inject(ToastService).dismiss();
    repo.close();
    await Dexie.delete(dbName);
  });

  it('groups items under section headers in display order', async () => {
    const list = await seed();
    await mount(list.id);
    const headers = [...el().querySelectorAll('.section-title')].map(h => h.textContent!.trim());
    expect(headers).toEqual(['Hortifrúti', 'Padaria', 'Mercearia']);
    expect(rowNames()).toEqual(['Banana', 'Pão', 'Arroz', 'Feijão']);
    expect(el().querySelector('.status')!.textContent!.trim()).toBe('Mercado · 0 de 4 no carrinho');
    expect(el().querySelector('h1')!.textContent).toContain('Compra da semana');
  });

  it('tapping a row toggles it out of "Falta" into "No carrinho" and updates counts and header', async () => {
    const list = await seed();
    await mount(list.id);
    expect(filterBtn('Falta 4').getAttribute('aria-pressed')).toBe('true');
    expect(filterBtn('No carrinho 0').getAttribute('aria-pressed')).toBe('false');
    await click(rowByName('Pão').querySelector('.toggle') as HTMLElement);
    await vi.waitFor(() => {
      expect(items(list.id).find(i => i.name === 'Pão')!.checked).toBe(true);
    });
    await fixture.whenStable();
    expect(rowNames()).toEqual(['Banana', 'Arroz', 'Feijão']);
    expect(filterBtn('Falta 3')).toBeTruthy();
    expect(filterBtn('No carrinho 1')).toBeTruthy();
    expect(el().querySelector('.status')!.textContent!.trim()).toBe('Mercado · 1 de 4 no carrinho');
    expect([...el().querySelectorAll('.section-title')].map(h => h.textContent!.trim())).toEqual(['Hortifrúti', 'Mercearia']);
  });

  it('the filter switches between pending and in-cart items', async () => {
    const list = await seed();
    await store.toggleItem(items(list.id).find(i => i.name === 'Pão')!.id);
    await store.toggleItem(items(list.id).find(i => i.name === 'Arroz')!.id);
    await mount(list.id);
    expect(rowNames()).toEqual(['Banana', 'Feijão']);
    expect(btn('Falta 2').textContent).toContain('Falta 2');
    expect(btn('No carrinho 2').textContent).toContain('No carrinho 2');
    await click(btn('No carrinho 2'));
    expect(rowNames()).toEqual(['Pão', 'Arroz']);
    expect([...el().querySelectorAll('.section-title')].map(h => h.textContent!.trim())).toEqual(['Padaria', 'Mercearia']);
    expect(btn('No carrinho 2').getAttribute('aria-pressed')).toBe('true');
    expect(rowByName('Arroz').querySelector('.box')!.textContent!.trim()).toBe('[x]');
    await click(btn('Falta 2'));
    expect(rowNames()).toEqual(['Banana', 'Feijão']);
    expect(rowByName('Banana').querySelector('.box')!.textContent!.trim()).toBe('[ ]');
  });

  it('swiping a row past 35% toggles it through the store, exactly once (no tap double toggle)', async () => {
    const list = await seed();
    await mount(list.id);
    const toggle = vi.spyOn(store, 'toggleItem');
    await swipe('Pão', 0.5);
    // the browser's click after the gesture lands on the row content: it must be swallowed
    (rowByName('Pão').querySelector('.toggle') as HTMLElement)?.click();
    await vi.waitFor(() => expect(items(list.id).find(i => i.name === 'Pão')!.checked).toBe(true));
    await fixture.whenStable();
    expect(toggle).toHaveBeenCalledTimes(1);
    expect(toggle).toHaveBeenCalledWith(items(list.id).find(i => i.name === 'Pão')!.id);
  });

  it('a short swipe (under 35%) or a vertical drag toggles nothing', async () => {
    const list = await seed();
    await mount(list.id);
    const toggle = vi.spyOn(store, 'toggleItem');
    await swipe('Pão', 0.2);
    const row = swipeRow('Arroz');
    pointer(row, 'pointerdown', 20, 10);
    pointer(row, 'pointermove', 40, 80);
    pointer(row, 'pointermove', 200, 90);
    pointer(row, 'pointerup', 200, 90);
    await fixture.whenStable();
    expect(toggle).not.toHaveBeenCalled();
    expect(rowNames()).toHaveLength(4);
  });

  it('in the "No carrinho" filter, swiping unchecks the item', async () => {
    const list = await seed();
    await store.toggleItem(items(list.id).find(i => i.name === 'Pão')!.id);
    await mount(list.id);
    await click(btn('No carrinho 1'));
    expect(swipeRow('Pão').querySelector('.swipe-bg')!.textContent!.trim()).toBe('FALTA');
    await swipe('Pão', 0.5);
    await vi.waitFor(() => expect(items(list.id).find(i => i.name === 'Pão')!.checked).toBe(false));
  });

  it('a completed list ignores swipes', async () => {
    const list = await seed();
    await store.toggleItem(items(list.id)[0].id);
    await store.completeList(list.id, 'keep');
    await mount(list.id);
    const toggle = vi.spyOn(store, 'toggleItem');
    await swipe('Arroz', 0.6);
    expect(toggle).not.toHaveBeenCalled();
  });

  it('shows the swipe hint only while nothing is checked', async () => {
    const list = await seed();
    await mount(list.id);
    expect(el().querySelector('.hint-swipe')!.textContent).toContain('deslize o item → para carimbar');
    await click(rowByName('Pão').querySelector('.toggle') as HTMLElement);
    await vi.waitFor(() => expect(el().querySelector('.hint-swipe')).toBeNull());
  });

  it('the add button reveals a focused input and toggles the panel', async () => {
    const list = await seed();
    await mount(list.id);
    const add = btn('Adicionar item');
    const wrap = () => el().querySelector('.add-wrap') as HTMLElement;
    expect(wrap().hasAttribute('inert')).toBe(true);
    expect(wrap().getAttribute('aria-hidden')).toBe('true');
    await click(add);
    await fixture.whenStable();
    const input = el().querySelector('app-quick-add-bar input') as HTMLInputElement;
    expect(input).toBeTruthy();
    expect(wrap().hasAttribute('inert')).toBe(false);
    expect(input.placeholder).toBe('adicionar item…');
    expect(document.activeElement).toBe(input);
    expect(add.getAttribute('aria-expanded')).toBe('true');
    expect(el().querySelector('.target')).toBeNull();
    await click(add);
    expect(wrap().hasAttribute('inert')).toBe(true);
    expect(add.getAttribute('aria-expanded')).toBe('false');
  });

  it('focuses the add input synchronously inside the click (iOS keyboard needs the user gesture)', async () => {
    const list = await seed();
    await mount(list.id);
    btn('Adicionar item').click(); // no await: focus must already have moved
    expect(document.activeElement).toBe(el().querySelector('app-quick-add-bar input'));
  });

  it('a list closed with Mover shows its checked items, without the filter', async () => {
    const list = await seed();
    await store.toggleItem(items(list.id)[0].id);
    await store.completeList(list.id, 'discard');
    await mount(list.id);
    expect(el().querySelector('.segmented')).toBeNull();
    expect(rowNames()).toEqual([items(list.id)[0].name]);
    expect(el().textContent).toContain('No carrinho');
  });

  it('a list closed with Manter shows pending then checked items', async () => {
    const list = await seed();
    await store.toggleItem(items(list.id)[0].id);
    await store.completeList(list.id, 'keep');
    await mount(list.id);
    const all = items(list.id);
    expect(rowNames().length).toBe(all.length);
    expect(rowNames().at(-1)).toBe(all[0].name);
  });

  it('"O que estou esquecendo?" lives in the ⋯ menu, not the footer', async () => {
    const list = await seed();
    await mount(list.id);
    expect(btn('O que estou esquecendo?')).toBeUndefined();
    await click(btn('Mais opções'));
    expect(btn('O que estou esquecendo?')).toBeTruthy();
    await click(btn('O que estou esquecendo?'));
    expect(el().textContent).toContain('Não está esquecendo nada?');
  });

  it('has no emoji in the list UI', async () => {
    const list = await seed();
    await mount(list.id);
    expect(el().querySelector('main')!.textContent).not.toMatch(/\p{Extended_Pictographic}/u);
  });

  it('adds an item from the quick-add bar', async () => {
    const list = await seed();
    await mount(list.id);
    const input = await type('Leite');
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await vi.waitFor(() => expect(items(list.id).map(i => i.name)).toContain('Leite'));
    await fixture.whenStable();
    expect(rowNames()).toContain('Leite');
    expect(el().querySelector('.target')).toBeNull();
    expect(el().querySelector('app-quick-add-bar')).toBeTruthy();
  });

  it('a duplicate adds nothing, highlights the existing row and toasts', async () => {
    const list = await seed();
    await mount(list.id);
    const input = await type('arroz');
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await vi.waitFor(() => {
      toastFixture.detectChanges();
      expect(toastText()).toContain('Arroz já está na lista');
    });
    await fixture.whenStable();
    expect(items(list.id)).toHaveLength(4);
    expect(rowByName('Arroz').querySelector('.row')!.classList.contains('highlight')).toBe(true);
    await vi.waitFor(
      async () => {
        await fixture.whenStable();
        expect(rowByName('Arroz').querySelector('.row')!.classList.contains('highlight')).toBe(false);
      },
      { timeout: 2500 },
    );
  });

  it('tapping the edit button opens the sheet and saving calls updateItem', async () => {
    const list = await seed();
    await mount(list.id);
    const spy = vi.spyOn(store, 'updateItem');
    await click(rowByName('Arroz').querySelector('.edit') as HTMLElement);
    const field = (id: string) => el().querySelector(`#${id}`) as HTMLInputElement;
    expect(field('edit-name').value).toBe('Arroz');
    field('edit-name').value = 'Arroz integral';
    field('edit-name').dispatchEvent(new Event('input'));
    field('edit-qty').value = '2 kg';
    field('edit-qty').dispatchEvent(new Event('input'));
    field('edit-note').value = 'Tio João';
    field('edit-note').dispatchEvent(new Event('input'));
    const sel = el().querySelector('#edit-section') as HTMLSelectElement;
    sel.value = 'padaria';
    sel.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    await click(btn('Salvar'));
    await vi.waitFor(() => expect(spy).toHaveBeenCalled());
    const saved = spy.mock.calls[0][0];
    expect(saved).toMatchObject({ name: 'Arroz integral', quantity: '2 kg', note: 'Tio João', section: 'padaria' });
    await vi.waitFor(() => expect(items(list.id).find(i => i.name === 'Arroz integral')).toBeTruthy());
  });

  it('Compartilhar sends the formatted text, with checked items only when toggled', async () => {
    const list = await seed();
    await mount(list.id);
    await click(rowByName('Pão').querySelector('.toggle') as HTMLElement);
    await vi.waitFor(() => expect(items(list.id).some(i => i.checked)).toBe(true));
    await fixture.whenStable();
    await click(btn('Enviar no WhatsApp'));
    await click(btn('Enviar'));
    const cur = () => store.lists().find(l => l.id === list.id)!;
    await vi.waitFor(() => expect(share.shareText).toHaveBeenCalledTimes(1));
    expect(share.shareText).toHaveBeenLastCalledWith(
      formatListForWhatsApp(cur(), items(list.id), { includeChecked: false }),
    );
    await click(btn('Enviar no WhatsApp'));
    await click(el().querySelector('#include-checked') as HTMLElement);
    await click(btn('Enviar'));
    await vi.waitFor(() => expect(share.shareText).toHaveBeenCalledTimes(2));
    expect(share.shareText).toHaveBeenLastCalledWith(
      formatListForWhatsApp(cur(), items(list.id), { includeChecked: true }),
    );
  });

  it("share result 'copied' toasts, 'cancelled' stays silent, 'failed' toasts an error", async () => {
    const list = await seed();
    await mount(list.id);
    const send = async (r: string) => {
      share.shareText.mockResolvedValue(r);
      await click(btn('Enviar no WhatsApp'));
      await click(btn('Enviar'));
      await vi.waitFor(() => expect(share.shareText).toHaveBeenCalled());
      await fixture.whenStable();
      toastFixture.detectChanges();
    };
    await send('cancelled');
    expect(toastText()).toBe('');
    await send('copied');
    expect(toastText()).toContain('Lista copiada — cole no WhatsApp');
    TestBed.inject(ToastService).dismiss();
    await send('failed');
    expect(toastText()).toContain('Não foi possível compartilhar a lista.');
  });

  it('Fechar compra: suggestions, then unchecked question, then completes and goes home', async () => {
    const list = await seed();
    await mount(list.id);
    await click(rowByName('Pão').querySelector('.toggle') as HTMLElement);
    await vi.waitFor(() => expect(items(list.id).some(i => i.checked)).toBe(true));
    await fixture.whenStable();
    const complete = vi.spyOn(store, 'completeList');
    await click(btn('Fechar compra'));
    expect(el().textContent).toContain('Não está esquecendo nada?');
    expect(btn('não preciso')).toBeTruthy();
    // one-tap add of the first suggestion
    const firstName = el().querySelector('.suggestion .s-name')!.textContent!.trim();
    await click(el().querySelector('.suggestion .s-add') as HTMLElement);
    await vi.waitFor(() => expect(items(list.id).map(i => i.name)).toContain(firstName));
    await click(btn('Fechar mesmo assim'));
    expect(el().textContent).toContain('Mover para nova lista');
    expect(el().textContent).toContain('Manter nesta lista');
    expect(el().textContent).toContain('Descartar');
    expect(complete).not.toHaveBeenCalled();
    await click(btn('Mover para nova lista'));
    await vi.waitFor(() => expect(complete).toHaveBeenCalledWith(list.id, 'move'));
    await vi.waitFor(() => expect(navigate).toHaveBeenCalledWith('/'));
    toastFixture.detectChanges();
    expect(toastText()).toContain('Compra fechada');
    expect(store.activeLists().some(l => l.id !== list.id)).toBe(true);
  });

  const sug = [{ name: 'Sal', section: 'mercearia' as const, reason: 'basic' as const }];

  it('skips the suggestions sheet when there are no suggestions', async () => {
    const list = await seed();
    vi.spyOn(store, 'suggestionsFor').mockReturnValue([]);
    await mount(list.id);
    await click(btn('Fechar compra'));
    expect(el().textContent).not.toContain('Não está esquecendo nada?');
    expect(el().textContent).toContain('Mover para nova lista');
  });

  it('skips the unchecked question when everything is checked', async () => {
    const list = await store.createList({ name: 'Casa', type: 'casa' });
    await store.addItem(list.id, { name: 'Esponja' });
    await store.toggleItem(items(list.id)[0].id);
    vi.spyOn(store, 'suggestionsFor').mockReturnValue(sug);
    await mount(list.id);
    const complete = vi.spyOn(store, 'completeList');
    await click(btn('Fechar compra'));
    expect(el().textContent).toContain('Não está esquecendo nada?');
    await click(btn('Fechar mesmo assim'));
    await vi.waitFor(() => expect(complete).toHaveBeenCalledWith(list.id, 'keep'));
    expect(el().textContent).not.toContain('Mover para nova lista');
    await vi.waitFor(() => expect(navigate).toHaveBeenCalledWith('/'));
  });

  it.each([['Manter nesta lista', 'keep', 3], ['Descartar', 'discard', 0]] as const)(
    'unchecked choice %s persists its effect', async (label, choice, left) => {
      const list = await seed();
      vi.spyOn(store, 'suggestionsFor').mockReturnValue([]);
      await store.toggleItem(items(list.id)[0].id);
      await mount(list.id);
      const complete = vi.spyOn(store, 'completeList');
      await click(btn('Fechar compra'));
      await click(btn(label));
      await vi.waitFor(() => expect(complete).toHaveBeenCalledWith(list.id, choice));
      await vi.waitFor(() => expect(navigate).toHaveBeenCalledWith('/'));
      expect(store.lists().find(l => l.id === list.id)!.status).toBe('completed');
      expect(items(list.id).filter(i => !i.checked)).toHaveLength(left);
      expect(store.activeLists()).toHaveLength(0);
    },
  );

  it('a failed completion shows an error toast and does not navigate', async () => {
    const list = await seed();
    vi.spyOn(store, 'suggestionsFor').mockReturnValue([]);
    vi.spyOn(store, 'completeList').mockRejectedValue(new Error('boom'));
    await mount(list.id);
    await click(btn('Fechar compra'));
    await click(btn('Descartar'));
    await vi.waitFor(() => {
      toastFixture.detectChanges();
      expect(toastText()).toContain('Algo deu errado. Tente de novo.');
    });
    expect(navigate).not.toHaveBeenCalled();
  });

  it('refuses to rename an item to a name already in the list', async () => {
    const list = await seed();
    await mount(list.id);
    const spy = vi.spyOn(store, 'updateItem');
    await click(rowByName('Arroz').querySelector('.edit') as HTMLElement);
    const f = el().querySelector('#edit-name') as HTMLInputElement;
    f.value = 'feijao';
    f.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    await click(btn('Salvar'));
    toastFixture.detectChanges();
    expect(toastText()).toContain('Feijão já está na lista');
    expect(spy).not.toHaveBeenCalled();
  });

  it('"não preciso" dismisses a suggestion', async () => {
    const list = await seed();
    await mount(list.id);
    const spy = vi.spyOn(store, 'dismiss');
    await click(btn('Mais opções'));
    await click(btn('O que estou esquecendo?'));
    expect(el().textContent).toContain('Não está esquecendo nada?');
    const name = el().querySelector('.suggestion .s-name')!.textContent!.trim();
    await click(el().querySelector('.suggestion .s-skip') as HTMLElement);
    await vi.waitFor(() => expect(spy).toHaveBeenCalled());
    expect(spy.mock.calls[0][1].name).toBe(name);
    await vi.waitFor(() => expect([...el().querySelectorAll('.suggestion .s-name')].map(e => e.textContent!.trim())).not.toContain(name));
  });

  it.each([
    ['add', '.suggestion .s-add', 'addItem'],
    ['dismiss', '.suggestion .s-skip', 'dismiss'],
  ] as const)('a failed suggestion %s shows an error toast instead of an unhandled rejection', async (_l, selector, method) => {
    const list = await seed();
    await mount(list.id);
    vi.spyOn(store, method).mockRejectedValue(new Error('boom'));
    await click(btn('Mais opções'));
    await click(btn('O que estou esquecendo?'));
    await click(el().querySelector(selector) as HTMLElement);
    await vi.waitFor(() => {
      toastFixture.detectChanges();
      expect(toastText()).toContain('Algo deu errado. Tente de novo.');
    });
  });

  it('overflow menu: save as template, rename, delete with confirmation', async () => {
    const list = await seed();
    await mount(list.id);
    await click(btn('Mais opções'));
    expect(btn('Salvar como modelo')).toBeTruthy();
    expect(btn('Renomear')).toBeTruthy();
    expect(btn('Apagar')).toBeTruthy();

    await click(btn('Renomear'));
    const name = el().querySelector('#rename-input') as HTMLInputElement;
    name.value = 'Feira de sábado';
    name.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    await click(btn('Salvar'));
    await vi.waitFor(() => expect(store.lists().find(l => l.id === list.id)!.name).toBe('Feira de sábado'));

    await fixture.whenStable();
    await click(btn('Mais opções'));
    await click(btn('Salvar como modelo'));
    await click(btn('Salvar'));
    await vi.waitFor(() => expect(store.templates().some(t => t.name === 'Feira de sábado')).toBe(true));

    await fixture.whenStable();
    await click(btn('Mais opções'));
    await click(btn('Apagar'));
    expect(store.lists().some(l => l.id === list.id)).toBe(true);
    expect(el().textContent).toContain('Apagar lista');
    await click(btn('Cancelar'));
    expect(store.lists().some(l => l.id === list.id)).toBe(true);
    await click(btn('Mais opções'));
    await click(btn('Apagar'));
    await click(btn('Apagar lista'));
    await vi.waitFor(() => expect(store.lists().some(l => l.id === list.id)).toBe(false));
    await vi.waitFor(() => expect(navigate).toHaveBeenCalledWith('/'));
  });

  it('a completed list is read-only with a Repetir button', async () => {
    const list = await seed();
    await store.toggleItem(items(list.id)[0].id);
    await store.completeList(list.id, 'keep');
    await mount(list.id);
    expect(el().querySelector('app-quick-add-bar')).toBeNull();
    expect(btn('Fechar compra')).toBeUndefined();
    expect(el().querySelector('.done-note')!.textContent).toContain('Compra fechada.');
    await click(rowByName('Arroz').querySelector('.toggle') as HTMLElement);
    expect(items(list.id).find(i => i.name === 'Arroz')!.checked).toBe(false);
    const create = vi.spyOn(store, 'createList');
    await click(btn('Repetir'));
    await vi.waitFor(() => expect(create).toHaveBeenCalledWith(
      expect.objectContaining({ fromListId: list.id, type: 'mercado' }),
    ));
    await vi.waitFor(() => expect(navigate).toHaveBeenCalledWith(expect.stringMatching(/^\/lista\//)));
  });

  it('an unknown list id navigates home', async () => {
    await mount('does-not-exist');
    await vi.waitFor(() => expect(navigate).toHaveBeenCalledWith('/'));
  });
});

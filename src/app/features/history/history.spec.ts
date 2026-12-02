import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import Dexie from 'dexie';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DB_NAME, ShoppingRepository } from '../../data/shopping-repository';
import { ShoppingStore } from '../../state/shopping-store';
import { History } from './history';

describe('History', () => {
  let store: ShoppingStore;
  let repo: ShoppingRepository;
  let dbName: string;
  let fixture: ComponentFixture<History>;
  let navigate: ReturnType<typeof vi.spyOn>;
  let n = 0;
  const el = () => fixture.nativeElement as HTMLElement;
  const rows = () => [...el().querySelectorAll<HTMLElement>('.hist-row')];
  const btn = (root: ParentNode, text: string) =>
    [...root.querySelectorAll('button')].find(b => b.textContent!.includes(text)) as HTMLButtonElement;

  async function done(name: string, items: string[]) {
    const l = await store.createList({ name, type: 'mercado' });
    for (const i of items) await store.addItem(l.id, { name: i });
    await store.completeList(l.id, 'keep');
    await new Promise(r => setTimeout(r, 3));
    return l;
  }

  beforeEach(async () => {
    dbName = `history-test-${Date.now()}-${n++}`;
    TestBed.configureTestingModule({ providers: [{ provide: DB_NAME, useValue: dbName }, provideRouter([])] });
    store = TestBed.inject(ShoppingStore);
    repo = TestBed.inject(ShoppingRepository);
    navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    await store.init();
  });
  afterEach(async () => {
    fixture?.nativeElement.remove();
    repo.close();
    await Dexie.delete(dbName);
  });
  async function mount() {
    fixture = TestBed.createComponent(History);
    document.body.appendChild(fixture.nativeElement);
    await fixture.whenStable();
  }

  it('shows an empty state', async () => {
    await mount();
    expect(el().querySelector('.empty')!.textContent).toContain('Nenhuma compra concluída');
  });

  it('lists completed lists newest first with DD/MM/AAAA date and item count', async () => {
    await done('Primeira', ['Arroz']);
    const second = await done('Segunda', ['Arroz', 'Feijão']);
    await mount();
    expect(rows().map(r => r.querySelector('.name')!.textContent!.trim())).toEqual(['Segunda', 'Primeira']);
    const d = new Date(store.completedLists().find(l => l.id === second.id)!.completedAt!);
    const expected = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
    expect(rows()[0].textContent).toContain(expected);
    expect(rows()[0].textContent).toContain('2 itens');
    expect(rows()[1].textContent).toContain('1 item');
    expect(rows()[1].textContent).not.toContain('1 itens');
  });

  it('opens a list on tap', async () => {
    const l = await done('Abrir', ['Sal']);
    await mount();
    (rows()[0].querySelector('.open') as HTMLElement).click();
    expect(navigate).toHaveBeenCalledWith(`/lista/${l.id}`);
  });

  it('"Repetir" creates an active copy with items and navigates to it', async () => {
    await done('Semana', ['Arroz', 'Feijão']);
    await mount();
    btn(rows()[0], 'Repetir').click();
    await vi.waitFor(() => expect(store.activeLists()).toHaveLength(1));
    const copy = store.activeLists()[0];
    expect(copy.name).toBe('Semana');
    expect(store.itemsFor(copy.id)().map(i => i.name)).toEqual(['Arroz', 'Feijão']);
    expect(navigate).toHaveBeenCalledWith(`/lista/${copy.id}`);
  });

  it('"Apagar" asks for confirmation, then deletes', async () => {
    await done('Velha', ['Sal']);
    await mount();
    btn(rows()[0], 'Apagar').click();
    await fixture.whenStable();
    expect(el().textContent).toContain('Apagar “Velha”?');
    expect(await repo.getLists()).toHaveLength(1);
    btn(el().querySelector('.sheet')!, 'Apagar lista').click();
    await vi.waitFor(async () => expect(await repo.getLists()).toHaveLength(0));
    await fixture.whenStable();
    expect(rows()).toHaveLength(0);
  });

  it('cancelling the confirmation keeps the list', async () => {
    await done('Fica', ['Sal']);
    await mount();
    btn(rows()[0], 'Apagar').click();
    await fixture.whenStable();
    btn(el().querySelector('.sheet')!, 'Cancelar').click();
    await fixture.whenStable();
    expect(await repo.getLists()).toHaveLength(1);
  });
});

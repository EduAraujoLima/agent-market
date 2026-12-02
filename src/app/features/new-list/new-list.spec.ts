import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import Dexie from 'dexie';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DB_NAME, ShoppingRepository } from '../../data/shopping-repository';
import { ShoppingStore } from '../../state/shopping-store';
import { NewList } from './new-list';

describe('NewList', () => {
  let store: ShoppingStore;
  let repo: ShoppingRepository;
  let dbName: string;
  let fixture: ComponentFixture<NewList>;
  let navigate: ReturnType<typeof vi.spyOn>;
  let query: Record<string, string>;
  let n = 0;

  const el = () => fixture.nativeElement as HTMLElement;
  const q = <T extends HTMLElement>(s: string) => el().querySelector(s) as T;
  const create = () => q<HTMLButtonElement>('button.create');
  const chip = (label: string) =>
    [...el().querySelectorAll<HTMLButtonElement>('.type-chip')].find(c => c.textContent!.includes(label))!;
  const source = (label: string) =>
    [...el().querySelectorAll<HTMLButtonElement>('.source')].find(c => c.textContent!.includes(label))!;
  async function typeName(v: string) {
    const i = q<HTMLInputElement>('#list-name');
    i.value = v;
    i.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  }
  async function click(b: HTMLElement) {
    b.click();
    await fixture.whenStable();
  }
  beforeEach(async () => {
    dbName = `new-list-test-${Date.now()}-${n++}`;
    query = {};
    TestBed.configureTestingModule({
      providers: [
        { provide: DB_NAME, useValue: dbName },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { get queryParamMap() { return convertToParamMap(query); } } },
        },
      ],
    });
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

  const mountPlain = async () => {
    fixture = TestBed.createComponent(NewList);
    document.body.appendChild(fixture.nativeElement);
    await fixture.whenStable();
  };

  it('requires only a name: create is disabled while blank', async () => {
    await mountPlain();
    expect(create().disabled).toBe(true);
    await typeName('   ');
    expect(create().disabled).toBe(true);
    await typeName('Churrasco');
    expect(create().disabled).toBe(false);
  });

  it('offers the type chips with Mercado selected by default', async () => {
    await mountPlain();
    const labels = [...el().querySelectorAll('.type-chip')].map(c => c.textContent!.trim());
    expect(labels).toEqual(['🛒 Mercado', '💊 Farmácia', '🥬 Feira/Hortifrúti', '🏠 Casa/Utilidades', '📝 Outro']);
    expect(chip('Mercado').getAttribute('aria-pressed')).toBe('true');
  });

  it('creates an empty list with the chosen type and date, then navigates to it', async () => {
    await mountPlain();
    await typeName('  Remédios  ');
    await click(chip('Farmácia'));
    const d = q<HTMLInputElement>('#list-date');
    d.value = '2026-12-24';
    d.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    await click(create());
    await vi.waitFor(() => expect(store.activeLists()).toHaveLength(1));
    const l = store.activeLists()[0];
    expect(l).toMatchObject({ name: 'Remédios', type: 'farmacia', occasionDate: '2026-12-24' });
    expect(store.itemsFor(l.id)()).toHaveLength(0);
    expect(await repo.getLists()).toHaveLength(1);
    expect(navigate).toHaveBeenCalledWith(`/lista/${l.id}`);
  });

  it('lists Vazia, the templates, and only the 5 latest completed lists as sources', async () => {
    for (let i = 0; i < 6; i++) {
      const l = await store.createList({ name: `Feita ${i}`, type: 'mercado' });
      await store.completeList(l.id, 'keep');
      await new Promise(r => setTimeout(r, 3));
    }
    await mountPlain();
    const labels = [...el().querySelectorAll('.source')].map(s => s.textContent!.trim());
    expect(labels[0]).toContain('Vazia');
    expect(labels).toEqual(expect.arrayContaining([
      expect.stringContaining('Primeira compra da casa'), expect.stringContaining('Reposição da semana'),
    ]));
    const completed = labels.filter(l => l.includes('Feita'));
    expect(completed).toHaveLength(5);
    expect(completed.some(l => l.includes('Feita 0'))).toBe(false);
    expect(completed[0]).toContain('Feita 5');
  });

  it('creates from a template (copying items) and prefills an empty name', async () => {
    await mountPlain();
    const tpl = store.templates().find(t => t.name === 'Reposição da semana')!;
    await click(source('Reposição da semana'));
    expect(q<HTMLInputElement>('#list-name').value).toBe('Reposição da semana');
    await typeName('Semana 49');
    await click(source('Primeira compra da casa'));
    expect(q<HTMLInputElement>('#list-name').value).toBe('Semana 49');
    await click(source('Reposição da semana'));
    await click(create());
    await vi.waitFor(() => expect(store.activeLists()).toHaveLength(1));
    const l = store.activeLists()[0];
    expect(store.itemsFor(l.id)()).toHaveLength(tpl.items.length);
    expect(navigate).toHaveBeenCalledWith(`/lista/${l.id}`);
  });

  it('creates from a completed list copying its items', async () => {
    const done = await store.createList({ name: 'Antiga', type: 'casa' });
    await store.addItem(done.id, { name: 'Vassoura' });
    await store.completeList(done.id, 'keep');
    await mountPlain();
    await click(source('Antiga'));
    await typeName('Nova casa');
    await click(create());
    await vi.waitFor(() => expect(store.activeLists()).toHaveLength(1));
    expect(store.itemsFor(store.activeLists()[0].id)().map(i => i.name)).toEqual(['Vassoura']);
  });

  it('preselects the template from ?modelo=<id>', async () => {
    const tpl = store.templates().find(t => t.name === 'Reposição da semana')!;
    query = { modelo: tpl.id };
    await mountPlain();
    expect(source('Reposição da semana').getAttribute('aria-pressed')).toBe('true');
    expect(q<HTMLInputElement>('#list-name').value).toBe('Reposição da semana');
  });

  it('shows a toast-safe failure: stays on the screen when creation fails', async () => {
    await mountPlain();
    vi.spyOn(store, 'createList').mockRejectedValue(new Error('x'));
    await typeName('Falha');
    await click(create());
    await fixture.whenStable();
    expect(navigate).not.toHaveBeenCalled();
    expect(create().disabled).toBe(false);
  });
});

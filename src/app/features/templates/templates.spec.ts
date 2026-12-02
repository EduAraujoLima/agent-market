import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import Dexie from 'dexie';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DB_NAME, ShoppingRepository } from '../../data/shopping-repository';
import { ShoppingStore } from '../../state/shopping-store';
import { Templates } from './templates';

describe('Templates', () => {
  let store: ShoppingStore;
  let repo: ShoppingRepository;
  let dbName: string;
  let fixture: ComponentFixture<Templates>;
  let navigate: ReturnType<typeof vi.spyOn>;
  let n = 0;
  const el = () => fixture.nativeElement as HTMLElement;
  const row = (name: string) =>
    [...el().querySelectorAll('.tpl-row')].find(r => r.textContent!.includes(name)) as HTMLElement;

  beforeEach(async () => {
    dbName = `templates-test-${Date.now()}-${n++}`;
    TestBed.configureTestingModule({ providers: [{ provide: DB_NAME, useValue: dbName }, provideRouter([])] });
    store = TestBed.inject(ShoppingStore);
    repo = TestBed.inject(ShoppingRepository);
    navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    await store.init();
    fixture = TestBed.createComponent(Templates);
    document.body.appendChild(fixture.nativeElement);
    await fixture.whenStable();
  });
  afterEach(async () => {
    fixture.nativeElement.remove();
    repo.close();
    await Dexie.delete(dbName);
  });

  it('lists every template with its item count', () => {
    for (const t of store.templates()) {
      const r = row(t.name);
      expect(r).toBeTruthy();
      expect(r.textContent).toContain(`${t.items.length} itens`);
    }
  });

  it('uses singular for one item', async () => {
    await store.upsertTemplate({
      id: 'one', name: 'Só um', type: 'casa', items: [{ name: 'Vela', section: 'outros' }],
      builtIn: false, createdAt: 'x', updatedAt: 'x',
    });
    await fixture.whenStable();
    expect(row('Só um').textContent).toContain('1 item');
    expect(row('Só um').textContent).not.toContain('1 itens');
  });

  it('"Usar" goes to nova?modelo=id', async () => {
    const t = store.templates().find(x => x.name === 'Reposição da semana')!;
    (row('Reposição da semana').querySelector('.use') as HTMLElement).click();
    expect(navigate).toHaveBeenCalledWith(`/nova?modelo=${t.id}`);
  });

  it('tapping a row opens the editor', () => {
    const t = store.templates().find(x => x.name === 'Reposição da semana')!;
    (row('Reposição da semana').querySelector('.open') as HTMLElement).click();
    expect(navigate).toHaveBeenCalledWith(`/modelos/${t.id}`);
  });

  it('shows an empty state when there are no templates', async () => {
    for (const t of store.templates()) await store.deleteTemplate(t.id);
    await fixture.whenStable();
    expect(el().querySelector('.empty')!.textContent).toContain('Nenhum modelo');
  });
});

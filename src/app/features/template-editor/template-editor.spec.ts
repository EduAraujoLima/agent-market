import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import Dexie from 'dexie';
import { BehaviorSubject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DB_NAME, ShoppingRepository } from '../../data/shopping-repository';
import { Template } from '../../domain/model';
import { ShoppingStore } from '../../state/shopping-store';
import { Toast } from '../../ui/toast';
import { ToastService } from '../../ui/toast.service';
import { TemplateEditor } from './template-editor';

describe('TemplateEditor', () => {
  let store: ShoppingStore;
  let repo: ShoppingRepository;
  let dbName: string;
  let fixture: ComponentFixture<TemplateEditor>;
  let toastFixture: ComponentFixture<Toast>;
  let navigate: ReturnType<typeof vi.spyOn>;
  let tpl: Template;
  let n = 0;

  const el = () => fixture.nativeElement as HTMLElement;
  const q = <T extends HTMLElement>(s: string) => el().querySelector(s) as T;
  const names = () => [...el().querySelectorAll('.tpl-item .name')].map(e => e.textContent!.trim());
  const btn = (text: string) =>
    [...el().querySelectorAll('button')].find(
      b => b.textContent!.includes(text) || b.getAttribute('aria-label') === text,
    ) as HTMLButtonElement;
  async function click(b: HTMLElement) {
    b.click();
    await fixture.whenStable();
  }
  async function setInput(sel: string, v: string) {
    const i = q<HTMLInputElement>(sel);
    i.value = v;
    i.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  }
  async function add(name: string) {
    await setInput('#tpl-add', name);
    await click(btn('Adicionar'));
  }
  const saved = async () => (await repo.getTemplates()).find(t => t.id === tpl.id)!;

  beforeEach(async () => {
    dbName = `tpl-editor-test-${Date.now()}-${n++}`;
    TestBed.configureTestingModule({
      providers: [
        { provide: DB_NAME, useValue: dbName },
        {
          provide: ActivatedRoute,
          useValue: { paramMap: new BehaviorSubject(convertToParamMap({})) },
        },
      ],
    });
    store = TestBed.inject(ShoppingStore);
    repo = TestBed.inject(ShoppingRepository);
    navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    await store.init();
    tpl = store.templates().find(t => t.builtIn)!;
    (TestBed.inject(ActivatedRoute).paramMap as BehaviorSubject<ReturnType<typeof convertToParamMap>>)
      .next(convertToParamMap({ id: tpl.id }));
    toastFixture = TestBed.createComponent(Toast);
    fixture = TestBed.createComponent(TemplateEditor);
    document.body.appendChild(fixture.nativeElement);
    await fixture.whenStable();
    toastFixture.detectChanges();
  });
  afterEach(async () => {
    fixture.nativeElement.remove();
    TestBed.inject(ToastService).dismiss();
    repo.close();
    await Dexie.delete(dbName);
  });

  it('loads the template (built-ins are editable) with name, type and items', () => {
    expect(q<HTMLInputElement>('#tpl-name').value).toBe(tpl.name);
    expect(names()).toEqual(tpl.items.map(i => i.name));
    expect(btn('Mercado').getAttribute('aria-pressed')).toBe('true');
  });

  it('renames, changes the type, adds (section inferred) and removes an item, then saves', async () => {
    await setInput('#tpl-name', '  Meu modelo ');
    await click(btn('Farmácia'));
    await add('Banana');
    expect(names()).toContain('Banana');
    const removed = tpl.items[0].name;
    await click(btn(`Remover ${removed}`));
    expect(names()).not.toContain(removed);
    await click(btn('Salvar'));
    await vi.waitFor(async () => expect((await saved()).name).toBe('Meu modelo'));
    const s = await saved();
    expect(s.type).toBe('farmacia');
    expect(s.builtIn).toBe(true);
    expect(s.items.find(i => i.name === 'Banana')!.section).toBe('hortifruti');
    expect(s.items.some(i => i.name === removed)).toBe(false);
    expect(navigate).toHaveBeenCalledWith('/modelos');
  });

  it('refuses a duplicate (accent/case insensitive) with a toast and does not add it', async () => {
    await add('Açúcar');
    const before = names().length;
    await add('acucar ');
    expect(names()).toHaveLength(before);
    toastFixture.detectChanges();
    expect((toastFixture.nativeElement as HTMLElement).textContent).toContain('Açúcar já está no modelo');
  });

  it('ignores a blank name', async () => {
    const before = names().length;
    await add('   ');
    expect(names()).toHaveLength(before);
  });

  it('disables save when the name is blank', async () => {
    await setInput('#tpl-name', '  ');
    expect(btn('Salvar').disabled).toBe(true);
  });

  it('deletes only after confirmation', async () => {
    await click(btn('Apagar modelo'));
    expect(await repo.getTemplates()).toHaveLength(2);
    expect(el().textContent).toContain('Apagar “');
    (el().querySelector('.sheet .primary') as HTMLElement).click();
    await fixture.whenStable();
    await vi.waitFor(async () => expect(await repo.getTemplates()).toHaveLength(1));
    await vi.waitFor(() => expect(navigate).toHaveBeenCalledWith('/modelos'));
  });

  it('cancelling the confirm keeps the template', async () => {
    await click(btn('Apagar modelo'));
    (el().querySelector('.sheet .plain') as HTMLElement).click();
    await fixture.whenStable();
    expect(await repo.getTemplates()).toHaveLength(2);
  });

  it('shows an error toast when saving fails', async () => {
    vi.spyOn(store, 'upsertTemplate').mockRejectedValue(new Error('x'));
    await click(btn('Salvar'));
    await vi.waitFor(() => {
      toastFixture.detectChanges();
      expect((toastFixture.nativeElement as HTMLElement).textContent).toContain('Algo deu errado. Tente de novo.');
    });
  });
});

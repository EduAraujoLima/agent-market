import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import Dexie from 'dexie';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DB_NAME, ShoppingRepository } from '../../data/shopping-repository';
import { backupFileName } from '../../domain/backup';
import { ShareService } from '../../platform/share.service';
import { ShoppingStore } from '../../state/shopping-store';
import { ToastService } from '../../ui/toast.service';
import { Settings } from './settings';

describe('Settings', () => {
  let store: ShoppingStore;
  let repo: ShoppingRepository;
  let dbName: string;
  let fixture: ComponentFixture<Settings>;
  let shareFile: ReturnType<typeof vi.fn>;
  let n = 0;
  const el = () => fixture.nativeElement as HTMLElement;
  const btn = (text: string) =>
    [...el().querySelectorAll('button')].find(b => b.textContent!.includes(text)) as HTMLButtonElement;
  const toast = () => TestBed.inject(ToastService).current()?.message;

  async function mount() {
    fixture = TestBed.createComponent(Settings);
    document.body.appendChild(fixture.nativeElement);
    await fixture.whenStable();
  }
  async function pick(text: string) {
    const input = el().querySelector('input[type=file]') as HTMLInputElement;
    const file = new File([text], 'b.json', { type: 'application/json' });
    Object.defineProperty(input, 'files', { value: [file], configurable: true });
    input.value = '';
    input.dispatchEvent(new Event('change'));
    await new Promise(r => setTimeout(r, 30)); // file.text() resolves on a macrotask
    fixture.detectChanges();
    await fixture.whenStable();
  }
  async function typeIn(sel: string, v: string) {
    const i = el().querySelector(sel) as HTMLInputElement;
    i.value = v;
    i.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  }

  beforeEach(async () => {
    dbName = `settings-test-${Date.now()}-${n++}`;
    shareFile = vi.fn().mockResolvedValue('shared');
    TestBed.configureTestingModule({
      providers: [
        { provide: DB_NAME, useValue: dbName }, provideRouter([]),
        { provide: ShareService, useValue: { shareFile } },
      ],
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

  it('shows "nunca" before any backup', async () => {
    await mount();
    expect(el().textContent).toContain('Último backup: nunca');
  });

  it('exports a named JSON file, shares it and then shows "hoje"', async () => {
    await mount();
    btn('Exportar backup').click();
    await vi.waitFor(() => expect(toast()).toBe('Backup salvo'));
    const file = shareFile.mock.calls[0][0] as File;
    expect(file.name).toBe(backupFileName(new Date()));
    expect(file.type).toBe('application/json');
    expect(JSON.parse(await file.text()).formatVersion).toBe(1);
    await fixture.whenStable();
    expect(el().textContent).toContain('Último backup: hoje');
    expect(store.settings().lastBackupAt).toBeDefined();
  });

  it('cancelled share: no toast and lastBackupAt stays unset', async () => {
    shareFile.mockResolvedValue('cancelled');
    await mount();
    btn('Exportar backup').click();
    await vi.waitFor(() => expect(shareFile).toHaveBeenCalled());
    await fixture.whenStable();
    expect(toast()).toBeUndefined();
    expect(store.settings().lastBackupAt).toBeUndefined();
    expect(el().textContent).toContain('Último backup: nunca');
  });

  it('formats ontem and há N dias', async () => {
    const ago = (d: number) => new Date(Date.now() - d * 86400000).toISOString();
    await repo.putSettings({ ...store.settings(), lastBackupAt: ago(1) });
    await store.init();
    await mount();
    expect(el().textContent).toContain('Último backup: ontem');
    await repo.putSettings({ ...store.settings(), lastBackupAt: ago(5) });
    await store.init();
    await fixture.whenStable();
    expect(el().textContent).toContain('Último backup: há 5 dias');
  });

  it('invalid file shows the parse error and does not import', async () => {
    const spy = vi.spyOn(store, 'importBackup');
    await mount();
    await pick('isto não é json');
    expect(el().textContent).toContain('Arquivo inválido: não é um backup da Lista de Mercado.');
    expect(spy).not.toHaveBeenCalled();
    expect(el().textContent).not.toContain('Isso substitui');
  });

  async function validBackupText(lists: number) {
    for (let i = 0; i < lists; i++) await store.createList({ name: `L${i}`, type: 'mercado' });
    return JSON.stringify(await store.exportBackup());
  }

  it('valid file: confirm with summary, then imports and toasts', async () => {
    const text = await validBackupText(5);
    await store.createList({ name: 'Extra', type: 'casa' });
    const spy = vi.spyOn(store, 'importBackup');
    await mount();
    await pick(text);
    expect(el().textContent).toContain(
      `5 listas, ${store.templates().length} modelos, 0 itens no catálogo. Isso substitui todos os dados atuais.`,
    );
    expect(spy).not.toHaveBeenCalled();
    btn('Substituir tudo').click();
    await vi.waitFor(() => expect(toast()).toBe('Backup restaurado'));
    expect(spy).toHaveBeenCalledTimes(1);
    expect(store.lists().length).toBe(5);
  });

  it('pluralizes singular summary and cancel keeps data', async () => {
    const text = await validBackupText(1);
    const parsed = JSON.parse(text);
    parsed.templates = [parsed.templates[0]];
    parsed.catalog = [{ id: 'arroz', name: 'Arroz', section: 'mercearia', purchaseCounts: {}, dismissedFor: [], updatedAt: 't' }];
    const spy = vi.spyOn(store, 'importBackup');
    await mount();
    await pick(JSON.stringify(parsed));
    expect(el().textContent).toContain('1 lista, 1 modelo, 1 item no catálogo. Isso substitui');
    btn('Cancelar').click();
    await fixture.whenStable();
    expect(spy).not.toHaveBeenCalled();
    expect(el().textContent).not.toContain('Isso substitui');
  });

  it('file input accepts json and is reset so the same file can be picked again', async () => {
    await mount();
    const input = el().querySelector('input[type=file]') as HTMLInputElement;
    expect(input.getAttribute('accept')).toBe('.json,application/json');
    const setter = vi.fn();
    Object.defineProperty(input, 'value', { get: () => '', set: setter, configurable: true });
    await pick('x');
    expect(setter).toHaveBeenCalledWith('');
  });

  it('import failure toasts the generic error', async () => {
    const text = await validBackupText(1);
    vi.spyOn(store, 'importBackup').mockRejectedValue(new Error('x'));
    await mount();
    await pick(text);
    btn('Substituir tudo').click();
    await vi.waitFor(() => expect(toast()).toBe('Algo deu errado. Tente de novo.'));
  });

  describe('catalog', () => {
    async function seed() {
      const l = await store.createList({ name: 'L', type: 'mercado' });
      for (const name of ['Açúcar', 'Arroz', 'Feijão']) await store.addItem(l.id, { name });
    }
    const rows = () => [...el().querySelectorAll<HTMLElement>('.cat-row')];
    const rowText = () => rows().map(r => r.querySelector('.cat-name')!.textContent!.trim());

    it('lists entries and filters by normalized text', async () => {
      await seed();
      await mount();
      expect(rowText()).toEqual(['Açúcar', 'Arroz', 'Feijão']);
      await typeIn('input[type=search]', 'ACUC');
      expect(rowText()).toEqual(['Açúcar']);
      await typeIn('input[type=search]', 'zzz');
      expect(rows().length).toBe(0);
      expect(el().textContent).toContain('Nenhum item encontrado');
    });

    it('changes the section', async () => {
      await seed();
      await mount();
      const sel = rows()[1].querySelector('select') as HTMLSelectElement;
      sel.value = 'padaria';
      sel.dispatchEvent(new Event('change'));
      await vi.waitFor(() => expect(store.catalog().get('arroz')!.section).toBe('padaria'));
    });

    it('renames via the sheet', async () => {
      await seed();
      await mount();
      (rows()[1].querySelector('button[aria-label^="Renomear"]') as HTMLElement).click();
      await fixture.whenStable();
      await typeIn('#cat-rename', 'Arroz integral');
      btn('Salvar').click();
      await vi.waitFor(() => expect(store.catalog().has('arroz integral')).toBe(true));
      expect(store.catalog().has('arroz')).toBe(false);
    });

    it('deletes after confirmation only', async () => {
      await seed();
      await mount();
      (rows()[0].querySelector('button[aria-label^="Apagar"]') as HTMLElement).click();
      await fixture.whenStable();
      expect(store.catalog().size).toBe(3);
      btn('Cancelar').click();
      await fixture.whenStable();
      expect(store.catalog().size).toBe(3);
      (rows()[0].querySelector('button[aria-label^="Apagar"]') as HTMLElement).click();
      await fixture.whenStable();
      btn('Apagar do catálogo').click();
      await vi.waitFor(() => expect(store.catalog().size).toBe(2));
      expect(store.catalog().has('acucar')).toBe(false);
    });
  });
});

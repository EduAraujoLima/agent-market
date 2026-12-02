import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { backupFileName, parseBackup, ParseResult } from '../../domain/backup';
import { CatalogEntry, SECTIONS, SectionId } from '../../domain/model';
import { normalizeName } from '../../domain/normalize';
import { ShareService } from '../../platform/share.service';
import { ShoppingStore } from '../../state/shopping-store';
import { BottomSheet } from '../../ui/bottom-sheet';
import { ToastService } from '../../ui/toast.service';

type OkParse = ParseResult & { ok: true };
type Sheet = 'import' | 'rename' | 'delete';

const DAY_MS = 24 * 60 * 60 * 1000;
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function startOfDay(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

@Component({
  selector: 'app-settings',
  imports: [RouterLink, BottomSheet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './settings.html',
  styleUrl: './settings.scss',
})
export class Settings {
  private readonly store = inject(ShoppingStore);
  private readonly shareSvc = inject(ShareService);
  private readonly toast = inject(ToastService);

  protected readonly sections = SECTIONS;
  protected readonly sheet = signal<Sheet | null>(null);
  protected readonly query = signal('');
  protected readonly importError = signal<string | null>(null);
  protected readonly pending = signal<OkParse | null>(null);
  protected readonly target = signal<CatalogEntry | null>(null);
  protected readonly nameDraft = signal('');
  protected readonly busy = signal(false);

  protected readonly lastBackup = computed(() => {
    const at = this.store.settings().lastBackupAt;
    const t = at ? Date.parse(at) : NaN;
    if (Number.isNaN(t)) return 'nunca';
    const days = Math.round((startOfDay(new Date()) - startOfDay(new Date(t))) / DAY_MS);
    if (days <= 0) return 'hoje';
    return days === 1 ? 'ontem' : `há ${days} dias`;
  });

  protected readonly entries = computed(() => {
    const q = normalizeName(this.query());
    return [...this.store.catalog().values()]
      .filter(e => !q || e.id.includes(q) || normalizeName(e.name).includes(q))
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  });

  protected readonly summary = computed(() => {
    const p = this.pending();
    if (!p) return '';
    const s = p.summary;
    return `${plural(s.lists, 'lista', 'listas')}, ${plural(s.templates, 'modelo', 'modelos')}, `
      + `${plural(s.catalog, 'item no catálogo', 'itens no catálogo')}. Isso substitui todos os dados atuais.`;
  });

  private async attempt(fn: () => Promise<void>): Promise<void> {
    try {
      await fn();
    } catch {
      this.toast.show('Algo deu errado. Tente de novo.');
    }
  }

  protected async exportBackup(): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    await this.attempt(async () => {
      const backup = await this.store.exportBackup();
      const file = new File([JSON.stringify(backup, null, 2)], backupFileName(new Date()), {
        type: 'application/json',
      });
      const result = await this.shareSvc.shareFile(file);
      if (result === 'cancelled') return;
      await this.store.markBackupDone();
      this.toast.show('Backup salvo');
    });
    this.busy.set(false);
  }

  protected async onFile(e: Event): Promise<void> {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = ''; // lets the same file be chosen again
    this.importError.set(null);
    this.pending.set(null);
    if (!file) return;
    let text: string;
    try {
      text = await file.text();
    } catch {
      this.importError.set('Não foi possível ler o arquivo.');
      return;
    }
    const parsed = parseBackup(text);
    if (!parsed.ok) {
      this.importError.set(parsed.error);
      return;
    }
    this.pending.set(parsed);
    this.sheet.set('import');
  }

  protected async confirmImport(): Promise<void> {
    const p = this.pending();
    if (!p || this.busy()) return;
    this.busy.set(true);
    this.sheet.set(null);
    await this.attempt(async () => {
      await this.store.importBackup(p);
      this.pending.set(null);
      this.toast.show('Backup restaurado');
    });
    this.busy.set(false);
  }

  protected cancelImport(): void {
    this.sheet.set(null);
    this.pending.set(null);
  }

  protected async setSection(entry: CatalogEntry, e: Event): Promise<void> {
    const section = (e.target as HTMLSelectElement).value as SectionId;
    await this.attempt(() => this.store.setCatalogSection(entry.id, section));
  }

  protected openRename(entry: CatalogEntry): void {
    this.target.set(entry);
    this.nameDraft.set(entry.name);
    this.sheet.set('rename');
  }

  protected async saveRename(): Promise<void> {
    const t = this.target();
    const name = this.nameDraft().trim();
    if (!t || !name) return;
    this.sheet.set(null);
    await this.attempt(() => this.store.renameCatalogEntry(t.id, name));
  }

  protected openDelete(entry: CatalogEntry): void {
    this.target.set(entry);
    this.sheet.set('delete');
  }

  protected async confirmDelete(): Promise<void> {
    const t = this.target();
    this.sheet.set(null);
    if (t) await this.attempt(() => this.store.deleteCatalogEntry(t.id));
  }
}

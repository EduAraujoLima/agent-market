import { DOCUMENT } from '@angular/common';
import { inject, Injectable, InjectionToken } from '@angular/core';

export const NAVIGATOR = new InjectionToken<Navigator>('NAVIGATOR', {
  providedIn: 'root',
  factory: () => globalThis.navigator,
});

const REVOKE_DELAY_MS = 1000;

const isAbort = (e: unknown) => e instanceof DOMException && e.name === 'AbortError';

@Injectable({ providedIn: 'root' })
export class ShareService {
  private readonly nav = inject(NAVIGATOR);
  private readonly doc = inject(DOCUMENT);

  async shareText(text: string): Promise<'shared' | 'copied' | 'cancelled' | 'failed'> {
    if (typeof this.nav.share === 'function') {
      try {
        await this.nav.share({ text });
        return 'shared';
      } catch (e) {
        if (isAbort(e)) return 'cancelled';
      }
    }
    try {
      await this.nav.clipboard.writeText(text);
      return 'copied';
    } catch {
      return 'failed';
    }
  }

  async shareFile(file: File): Promise<'shared' | 'downloaded' | 'cancelled'> {
    if (typeof this.nav.share === 'function' && this.nav.canShare?.({ files: [file] })) {
      try {
        await this.nav.share({ files: [file] });
        return 'shared';
      } catch (e) {
        if (isAbort(e)) return 'cancelled';
      }
    }
    this.download(file);
    return 'downloaded';
  }

  private download(file: File): void {
    const url = URL.createObjectURL(file);
    const a = this.doc.createElement('a');
    a.href = url;
    a.download = file.name;
    this.doc.body.appendChild(a);
    a.click();
    a.remove();
    // Safari may still be reading the blob after click(); revoke later so the download is not cancelled.
    setTimeout(() => URL.revokeObjectURL(url), REVOKE_DELAY_MS);
  }
}

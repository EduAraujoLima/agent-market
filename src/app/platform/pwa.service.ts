import { DOCUMENT } from '@angular/common';
import { computed, inject, Injectable, InjectionToken, signal } from '@angular/core';
import { SwUpdate } from '@angular/service-worker';
import { ShoppingStore } from '../state/shopping-store';
import { NAVIGATOR } from './share.service';

/** Injectable so tests can observe reloads without navigating. */
export const RELOAD_LOCATION = new InjectionToken<Pick<Location, 'reload'>>('RELOAD_LOCATION', {
  providedIn: 'root',
  factory: () => inject(DOCUMENT).location,
});

const IOS_UA = /iPhone|iPad|iPod/;

@Injectable({ providedIn: 'root' })
export class PwaService {
  private readonly sw = inject(SwUpdate);
  private readonly doc = inject(DOCUMENT);
  private readonly nav = inject(NAVIGATOR) as Navigator & { standalone?: boolean };
  private readonly location = inject(RELOAD_LOCATION);
  private readonly store = inject(ShoppingStore);
  private started = false;

  private readonly updateSig = signal(false);
  /** True once a new version is downloaded and ready; the app never reloads on its own. */
  readonly updateAvailable = this.updateSig.asReadonly();

  private readonly isIos =
    IOS_UA.test(this.nav.userAgent ?? '') ||
    // iPadOS reports a Macintosh UA; touch support tells it apart from a real Mac.
    (/Macintosh/.test(this.nav.userAgent ?? '') && (this.nav.maxTouchPoints ?? 0) > 1);

  readonly showInstallHint = computed(() => {
    const s = this.store.settings();
    return this.isIos && this.nav.standalone !== true && s.seeded && !s.installHintDismissed;
  });

  init(): void {
    if (this.started) return;
    this.started = true;
    this.sw.versionUpdates.subscribe(e => {
      if (e.type === 'VERSION_READY') this.updateSig.set(true);
    });
    // A broken SW state cannot self-heal: offer the same reload path as a ready update.
    this.sw.unrecoverable.subscribe(() => this.updateSig.set(true));
    // iOS standalone apps resume rather than relaunch, so the SW would never re-check on its own.
    this.doc.addEventListener('visibilitychange', () => {
      if (this.doc.visibilityState === 'visible' && this.sw.isEnabled) {
        this.sw.checkForUpdate().catch(() => undefined);
      }
    });
    void this.requestPersistence();
  }

  async applyUpdate(): Promise<void> {
    try {
      await this.sw.activateUpdate();
    } catch {
      // Nothing to activate (e.g. unrecoverable state): a plain reload still recovers.
    }
    this.location.reload();
  }

  dismissInstallHint(): Promise<void> {
    return this.store.dismissInstallHint();
  }

  async requestPersistence(): Promise<void> {
    try {
      await this.nav.storage?.persist?.();
    } catch {
      // Best effort: the browser may refuse or not implement it.
    }
  }
}

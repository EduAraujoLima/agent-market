import { DOCUMENT } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { SwUpdate, VersionEvent } from '@angular/service-worker';
import { Subject } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ShoppingStore } from '../state/shopping-store';
import { PwaService, RELOAD_LOCATION } from './pwa.service';
import { NAVIGATOR } from './share.service';

const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1';
const DESKTOP_UA = 'Mozilla/5.0 (X11; Linux x86_64) Chrome/120 Safari/537.36';
const IPADOS_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15';

describe('PwaService', () => {
  const versionUpdates = new Subject<VersionEvent>();
  const unrecoverable = new Subject<{ type: 'UNRECOVERABLE_STATE'; reason: string }>();
  const sw = {
    isEnabled: true, versionUpdates, unrecoverable,
    activateUpdate: vi.fn(async () => true), checkForUpdate: vi.fn(async () => false),
  };
  let doc: EventTarget & { visibilityState: string };
  const reload = vi.fn();
  const storeStub = {
    settings: vi.fn(() => ({ seeded: true, installHintDismissed: false })),
    dismissInstallHint: vi.fn(async () => undefined),
  };
  const persist = vi.fn(async () => true);

  function setup(nav: Partial<Navigator> & { standalone?: boolean }) {
    TestBed.configureTestingModule({
      providers: [
        { provide: SwUpdate, useValue: sw },
        { provide: DOCUMENT, useValue: doc },
        { provide: NAVIGATOR, useValue: { storage: { persist }, ...nav } },
        { provide: RELOAD_LOCATION, useValue: { reload } },
        { provide: ShoppingStore, useValue: storeStub },
      ],
    });
    return TestBed.inject(PwaService);
  }

  beforeEach(() => {
    vi.clearAllMocks();
    sw.isEnabled = true;
    doc = Object.assign(new EventTarget(), { visibilityState: 'visible' });
    storeStub.settings.mockReturnValue({ seeded: true, installHintDismissed: false });
  });

  it('VERSION_READY sets updateAvailable and never reloads by itself', () => {
    const pwa = setup({ userAgent: DESKTOP_UA });
    pwa.init();
    expect(pwa.updateAvailable()).toBe(false);
    versionUpdates.next({ type: 'VERSION_DETECTED', version: { hash: 'x' } });
    expect(pwa.updateAvailable()).toBe(false);
    versionUpdates.next({
      type: 'VERSION_READY', currentVersion: { hash: 'a' }, latestVersion: { hash: 'b' },
    });
    expect(pwa.updateAvailable()).toBe(true);
    expect(reload).not.toHaveBeenCalled();
    expect(sw.activateUpdate).not.toHaveBeenCalled();
  });

  it('applyUpdate activates then reloads', async () => {
    const pwa = setup({ userAgent: DESKTOP_UA });
    const order: string[] = [];
    sw.activateUpdate.mockImplementationOnce(async () => { order.push('activate'); return true; });
    reload.mockImplementationOnce(() => order.push('reload'));
    await pwa.applyUpdate();
    expect(order).toEqual(['activate', 'reload']);
  });

  it('shows the install hint on iPhone Safari until dismissed', () => {
    const pwa = setup({ userAgent: IPHONE_UA });
    expect(pwa.showInstallHint()).toBe(true);
  });

  it('shows the install hint on iPadOS (Macintosh UA with touch)', () => {
    const pwa = setup({ userAgent: IPADOS_UA, maxTouchPoints: 5 });
    expect(pwa.showInstallHint()).toBe(true);
  });

  it('does not show the hint on a desktop Mac (no touch)', () => {
    const pwa = setup({ userAgent: IPADOS_UA, maxTouchPoints: 0 });
    expect(pwa.showInstallHint()).toBe(false);
  });

  it('does not show the hint when running standalone', () => {
    const pwa = setup({ userAgent: IPHONE_UA, standalone: true });
    expect(pwa.showInstallHint()).toBe(false);
  });

  it('does not show the hint on non-iOS or once dismissed or before settings load', () => {
    expect(setup({ userAgent: DESKTOP_UA }).showInstallHint()).toBe(false);
    TestBed.resetTestingModule();
    storeStub.settings.mockReturnValue({ seeded: true, installHintDismissed: true });
    expect(setup({ userAgent: IPHONE_UA }).showInstallHint()).toBe(false);
    TestBed.resetTestingModule();
    storeStub.settings.mockReturnValue({ seeded: false, installHintDismissed: false });
    expect(setup({ userAgent: IPHONE_UA }).showInstallHint()).toBe(false);
  });

  it('dismissInstallHint delegates to the store', async () => {
    const pwa = setup({ userAgent: IPHONE_UA });
    await pwa.dismissInstallHint();
    expect(storeStub.dismissInstallHint).toHaveBeenCalledTimes(1);
  });

  it('requests storage persistence once, even if init runs twice', async () => {
    const pwa = setup({ userAgent: DESKTOP_UA });
    pwa.init();
    pwa.init();
    await Promise.resolve();
    expect(persist).toHaveBeenCalledTimes(1);
  });

  it('requestPersistence tolerates missing or failing storage API', async () => {
    const pwa = setup({ userAgent: DESKTOP_UA, storage: undefined });
    await expect(pwa.requestPersistence()).resolves.toBeUndefined();
    TestBed.resetTestingModule();
    persist.mockRejectedValueOnce(new Error('nope'));
    await expect(setup({ userAgent: DESKTOP_UA }).requestPersistence()).resolves.toBeUndefined();
  });

  it('checks for an update when the app becomes visible again (iOS standalone resumes instead of relaunching)', () => {
    const pwa = setup({ userAgent: IPHONE_UA });
    pwa.init();
    doc.visibilityState = 'hidden';
    doc.dispatchEvent(new Event('visibilitychange'));
    expect(sw.checkForUpdate).not.toHaveBeenCalled();
    doc.visibilityState = 'visible';
    doc.dispatchEvent(new Event('visibilitychange'));
    expect(sw.checkForUpdate).toHaveBeenCalledTimes(1);
  });

  it('does not check for updates when the service worker is disabled, and swallows check failures', async () => {
    sw.isEnabled = false;
    setup({ userAgent: DESKTOP_UA }).init();
    doc.dispatchEvent(new Event('visibilitychange'));
    expect(sw.checkForUpdate).not.toHaveBeenCalled();
    TestBed.resetTestingModule();
    sw.isEnabled = true;
    sw.checkForUpdate.mockRejectedValueOnce(new Error('offline'));
    setup({ userAgent: DESKTOP_UA }).init();
    doc.dispatchEvent(new Event('visibilitychange'));
    await Promise.resolve();
    await Promise.resolve();
  });

  it('an unrecoverable service worker state surfaces the update banner so the user can reload', async () => {
    const pwa = setup({ userAgent: DESKTOP_UA });
    pwa.init();
    expect(pwa.updateAvailable()).toBe(false);
    unrecoverable.next({ type: 'UNRECOVERABLE_STATE', reason: 'hash mismatch' });
    expect(pwa.updateAvailable()).toBe(true);
    sw.activateUpdate.mockRejectedValueOnce(new Error('no update'));
    await pwa.applyUpdate();
    expect(reload).toHaveBeenCalledTimes(1);
  });
});

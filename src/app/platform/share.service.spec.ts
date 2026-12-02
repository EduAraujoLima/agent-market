import { DOCUMENT } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { NAVIGATOR, ShareService } from './share.service';

const abort = () => new DOMException('', 'AbortError');

function setup(nav: Partial<Navigator>) {
  TestBed.configureTestingModule({ providers: [{ provide: NAVIGATOR, useValue: nav }] });
  return TestBed.inject(ShareService);
}

describe('ShareService.shareText', () => {
  it('shares via the share sheet', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    expect(await setup({ share }).shareText('oi')).toBe('shared');
    expect(share).toHaveBeenCalledWith({ text: 'oi' });
  });

  it('AbortError is cancelled and does not touch the clipboard', async () => {
    const writeText = vi.fn();
    const svc = setup({ share: vi.fn().mockRejectedValue(abort()), clipboard: { writeText } as unknown as Clipboard });
    expect(await svc.shareText('oi')).toBe('cancelled');
    expect(writeText).not.toHaveBeenCalled();
  });

  it('copies to the clipboard when share is unavailable', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    const svc = setup({ clipboard: { writeText } as unknown as Clipboard });
    expect(await svc.shareText('oi')).toBe('copied');
    expect(writeText).toHaveBeenCalledWith('oi');
  });

  it('falls back to the clipboard when share fails with another error', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    const svc = setup({ share: vi.fn().mockRejectedValue(new Error('x')), clipboard: { writeText } as unknown as Clipboard });
    expect(await svc.shareText('oi')).toBe('copied');
  });

  it('returns failed when the clipboard also fails', async () => {
    const svc = setup({ clipboard: { writeText: vi.fn().mockRejectedValue(new Error('x')) } as unknown as Clipboard });
    expect(await svc.shareText('oi')).toBe('failed');
  });

  it('returns failed when neither share nor clipboard exist', async () => {
    expect(await setup({}).shareText('oi')).toBe('failed');
  });
});

describe('ShareService.shareFile', () => {
  const file = new File(['{}'], 'backup.json', { type: 'application/json' });

  it('shares the file when canShare accepts it', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    const svc = setup({ share, canShare: vi.fn().mockReturnValue(true) });
    expect(await svc.shareFile(file)).toBe('shared');
    expect(share).toHaveBeenCalledWith({ files: [file] });
  });

  it('AbortError is cancelled', async () => {
    const svc = setup({ share: vi.fn().mockRejectedValue(abort()), canShare: vi.fn().mockReturnValue(true) });
    expect(await svc.shareFile(file)).toBe('cancelled');
  });

  function spyDownload() {
    const doc = TestBed.inject(DOCUMENT);
    const click = vi.fn();
    const a = { click, href: '', download: '', remove: vi.fn() } as unknown as HTMLAnchorElement;
    vi.spyOn(doc, 'createElement').mockReturnValue(a);
    vi.spyOn(doc.body, 'appendChild').mockReturnValue(a);
    const create = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x');
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    return { a, click, create, revoke };
  }

  it('downloads via an anchor when canShare is false', async () => {
    const svc = setup({ canShare: vi.fn().mockReturnValue(false) });
    const { a, click, revoke } = spyDownload();
    expect(await svc.shareFile(file)).toBe('downloaded');
    expect(a.download).toBe('backup.json');
    expect(click).toHaveBeenCalled();
  });

  it('defers revoking the object URL so Safari can finish the download', async () => {
    vi.useFakeTimers();
    try {
      const svc = setup({ canShare: vi.fn().mockReturnValue(false) });
      const { revoke } = spyDownload();
      await svc.shareFile(file);
      expect(revoke).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1000);
      expect(revoke).toHaveBeenCalledWith('blob:x');
    } finally {
      vi.useRealTimers();
    }
  });

  it('downloads when share fails with a non-abort error', async () => {
    const svc = setup({ share: vi.fn().mockRejectedValue(new Error('x')), canShare: vi.fn().mockReturnValue(true) });
    const { click } = spyDownload();
    expect(await svc.shareFile(file)).toBe('downloaded');
    expect(click).toHaveBeenCalled();
  });
});

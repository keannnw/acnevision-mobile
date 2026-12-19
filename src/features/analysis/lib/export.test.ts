import { afterEach, describe, expect, it, vi } from 'vitest';
import { deliverExportBlob } from './export';

describe('deliverExportBlob', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('uses Web Share API with files on iOS when supported', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    const canShare = vi.fn().mockReturnValue(true);
    vi.stubGlobal('navigator', { userAgent: 'iPhone', maxTouchPoints: 5, platform: 'iPhone', share, canShare });
    class FakeFile {
      name: string;
      type: string;
      constructor(_parts: BlobPart[], name: string, opts?: FilePropertyBag) {
        this.name = name;
        this.type = opts?.type ?? '';
      }
    }
    vi.stubGlobal('File', FakeFile);

    const blob = new Blob(['test'], { type: 'application/pdf' });
    await deliverExportBlob(blob, 'acnevision-ringkasan.pdf', 'Ringkasan');

    expect(canShare).toHaveBeenCalledTimes(1);
    expect(share).toHaveBeenCalledWith(expect.objectContaining({ title: 'Ringkasan' }));
  });

  it('falls back to opening a new tab on iOS when share is unavailable', async () => {
    const anchor: Record<string, unknown> = { click: vi.fn(), remove: vi.fn() };
    vi.stubGlobal('navigator', { userAgent: 'iPhone', maxTouchPoints: 5, platform: 'iPhone' });
    vi.stubGlobal('document', { createElement: () => anchor, body: { appendChild: vi.fn() } });
    vi.stubGlobal('URL', { createObjectURL: () => 'blob:ios-pdf', revokeObjectURL: vi.fn() });

    await deliverExportBlob(new Blob(['test'], { type: 'application/pdf' }), 'acnevision-ringkasan.pdf', 'Ringkasan');

    expect(anchor.href).toBe('blob:ios-pdf');
    expect(anchor.target).toBe('_blank');
    expect(anchor.download).toBeUndefined();
    expect(anchor.click).toHaveBeenCalledTimes(1);
  });

  it('triggers anchor download attribute on non-iOS browsers', async () => {
    const anchor: Record<string, unknown> = { click: vi.fn(), remove: vi.fn() };
    vi.stubGlobal('navigator', { userAgent: 'Android', maxTouchPoints: 1, platform: 'Linux' });
    vi.stubGlobal('document', { createElement: () => anchor, body: { appendChild: vi.fn() } });
    vi.stubGlobal('URL', { createObjectURL: () => 'blob:android-pdf', revokeObjectURL: vi.fn() });

    await deliverExportBlob(new Blob(['test'], { type: 'application/pdf' }), 'acnevision-ringkasan.pdf', 'Ringkasan');

    expect(anchor.download).toBe('acnevision-ringkasan.pdf');
    expect(anchor.target).toBeUndefined();
    expect(anchor.click).toHaveBeenCalledTimes(1);
  });
});

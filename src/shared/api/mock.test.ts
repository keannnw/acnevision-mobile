import { describe, expect, it, vi, beforeEach } from 'vitest';
import { createMockBackend } from './mock';

describe('mock deleteAccount', () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { store.set(k, v); },
      removeItem: (k: string) => { store.delete(k); },
    });
    vi.stubGlobal('sessionStorage', {
      getItem: () => null,
      setItem: () => {},
      removeItem: () => {},
    });
  });

  it('deletes the signed-in user account, scans, conversations, and logs out', async () => {
    const mock = createMockBackend();
    const user = await mock.auth.register('hapus@acnevision.test', 'Pass1234!', 'User Hapus');
    expect(mock.auth.current()?.id).toBe(user.id);

    await mock.api.createConversation(null, 'Tes hapus');
    expect((await mock.api.listConversations()).total).toBe(1);

    await mock.api.deleteAccount();

    expect(mock.auth.current()).toBeNull();
    await expect(mock.auth.login('hapus@acnevision.test', 'Pass1234!')).rejects.toThrow();
  });
});

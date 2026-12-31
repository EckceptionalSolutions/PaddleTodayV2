import { expect, it, vi } from 'vitest';
import * as secure from 'expo-secure-store';
import { rememberPhoneAlert, stopPhoneAlert } from './phone-alert-management';

vi.mock('expo-secure-store', () => ({
  setItemAsync: vi.fn(async () => {}), getItemAsync: vi.fn(), deleteItemAsync: vi.fn(async () => {}),
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 1,
}));

it('requires management permission and confirmation for the exact route and threshold', async () => {
  const send = vi.fn();
  await rememberPhoneAlert({ riverSlug: 'qa', threshold: 'good', alertId: 'one' });
  expect(secure.setItemAsync).not.toHaveBeenCalled();
  vi.mocked(secure.getItemAsync).mockResolvedValue(null);
  expect(await stopPhoneAlert('qa', 'good', send)).toBe(false);
  expect(send).not.toHaveBeenCalled();
  await rememberPhoneAlert({ riverSlug: 'qa', threshold: 'good', alertId: 'one', managementToken: 'test' });
  const [key, value] = vi.mocked(secure.setItemAsync).mock.calls[0];
  vi.mocked(secure.getItemAsync).mockResolvedValue(value);
  const alert = { id: 'one', riverSlug: 'qa', threshold: 'good' };
  send.mockResolvedValueOnce({ ok: true, alert });
  await expect(stopPhoneAlert('qa', 'good', send)).rejects.toThrow();
  send.mockResolvedValueOnce({ ok: true, unsubscribed: true, alert: { ...alert, threshold: 'strong' } });
  await expect(stopPhoneAlert('qa', 'good', send)).rejects.toThrow();
  expect(secure.deleteItemAsync).not.toHaveBeenCalled();
  send.mockResolvedValueOnce({ ok: true, alreadyInactive: true, alert });
  expect(await stopPhoneAlert('qa', 'good', send)).toBe(true);
  expect(secure.deleteItemAsync).toHaveBeenCalledWith(key);
});

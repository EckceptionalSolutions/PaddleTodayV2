import { beforeEach, describe, expect, it, vi } from 'vitest';

const storage = vi.hoisted(() => ({ getItem: vi.fn(), setItem: vi.fn(), removeItem: vi.fn(), multiRemove: vi.fn() }));
vi.mock('@react-native-async-storage/async-storage', () => ({ default: storage }));
import { completeWelcome, consumeAccountDestination, consumeFirstRouteOpenPending, consumePendingLaunchTarget, migrateOnboardingStorage, riverWelcomeTarget, savePendingLaunchTarget, WELCOME_CHOICE_STORAGE_KEY, WELCOME_COMPLETED_STORAGE_KEY } from './onboarding';
import { incomingRouteLink } from './incoming-route-link';

beforeEach(() => {
  vi.resetAllMocks();
  storage.getItem.mockResolvedValue(null);
  storage.setItem.mockResolvedValue(undefined);
  storage.removeItem.mockResolvedValue(undefined);
  storage.multiRemove.mockResolvedValue(undefined);
});

describe('river links through welcome', () => {
  const path = '/river/rice-creek';
  it('restores only the landing IDs from a website share after account setup', async () => {
    const href = incomingRouteLink('https://paddletoday.com/rivers/rice-creek/?putin=upper&takeout=lower&openApp=1&emailLink=discard#invite=discard');
    const target = riverWelcomeTarget(path, href);
    const expected = path + '?putin=upper&takeout=lower';
    expect(target).toBe(expected);
    await savePendingLaunchTarget(target!);
    expect(storage.setItem).toHaveBeenCalledWith('paddletoday:pending-launch-target:v1', expected);
    storage.getItem.mockResolvedValueOnce(expected);
    await expect(consumeAccountDestination('/account')).resolves.toBe(expected);
  });

  it.each(['?putin=one', '?takeout=end', '?putin=&takeout=end', '?putin=one&putin=two&takeout=end',
    '?putin=a&takeout=b&takeout=c', '?putin=a%26token%3Ddiscard&takeout=b', '?putin=' + 'a'.repeat(181) + '&takeout=b'])(
    'keeps an explicit review state for ambiguous selections %s', query => {
      expect(riverWelcomeTarget(path, path + query)).toBe(path + '?putin=invalid');
    });

  it('leaves unrelated links and unselected routes alone', () => {
    expect(riverWelcomeTarget(path, path + '?source=share#?putin=a&takeout=b')).toBeNull();
    expect(riverWelcomeTarget(path, '/river/other?putin=a&takeout=b')).toBeNull();
    expect(riverWelcomeTarget('/trips', '/trips?putin=a&takeout=b')).toBeNull();
  });
});

describe('onboarding storage recovery', () => {
  it('resumes only the validated trip after sign in, clearing stale or unsafe returns', async () => {
    const next = '/trips?shared=10b14859-a740-49fc-997c-680ae621c3f8';
    const legacy = '/trips?id=AuditTestTrip0001&view=' + 'x'.repeat(64);
    storage.getItem.mockResolvedValueOnce(next).mockResolvedValueOnce(legacy);
    await expect(consumeAccountDestination('/account')).resolves.toBe(next);
    expect(storage.removeItem).toHaveBeenCalledTimes(2);
    storage.getItem.mockResolvedValueOnce(null).mockResolvedValueOnce(next);
    await expect(consumeAccountDestination('/account')).resolves.toBe(next);
    storage.getItem.mockResolvedValueOnce(null).mockResolvedValueOnce(legacy);
    await expect(consumeAccountDestination('/account')).resolves.toBe('/account');
    await expect(consumeAccountDestination('/account')).resolves.toBe('/account');
  });

  it('allows completion when only optional analytics storage fails', async () => {
    storage.setItem.mockImplementation((key) => key === WELCOME_COMPLETED_STORAGE_KEY
      ? Promise.resolve() : Promise.reject(new Error('Storage unavailable')));
    await expect(completeWelcome({ trackFirstRouteOpen: true })).resolves.toBeUndefined();
    expect(storage.setItem).toHaveBeenCalledWith(WELCOME_COMPLETED_STORAGE_KEY, '1');
  });

  it('preserves the retry path when actual completion cannot be saved', async () => {
    storage.setItem.mockRejectedValue(new Error('Storage unavailable'));
    await expect(completeWelcome({ trackFirstRouteOpen: true })).rejects.toThrow('Storage unavailable');
  });

  it('remembers whether a first-run user chose guest access or an account', async () => {
    await completeWelcome({ choice: 'guest' });
    expect(storage.setItem).toHaveBeenCalledWith(WELCOME_COMPLETED_STORAGE_KEY, '1');
    expect(storage.setItem).toHaveBeenCalledWith(WELCOME_CHOICE_STORAGE_KEY, 'guest');
    storage.setItem.mockClear();
    await completeWelcome({ choice: 'account' });
    expect(storage.setItem).toHaveBeenCalledWith(WELCOME_CHOICE_STORAGE_KEY, 'account');
  });

  it('preserves an internal notification destination until onboarding finishes', async () => {
    await savePendingLaunchTarget('/river/somewhere');
    storage.getItem.mockResolvedValue('/river/somewhere');
    await expect(consumePendingLaunchTarget()).resolves.toBe('/river/somewhere');
    expect(storage.removeItem).toHaveBeenCalledOnce();
  });

  it('rejects external or onboarding destinations as pending routes', async () => {
    await savePendingLaunchTarget('//example.com');
    await savePendingLaunchTarget('/welcome');
    for (const target of ['/trips?id=test&view=secret', '/trips#invite=secret', '/trips?shared=secret', '/river/a?token=secret']) {
      await savePendingLaunchTarget(target);
      storage.getItem.mockResolvedValueOnce(target);
      expect(await consumePendingLaunchTarget()).toBeNull();
    }
    expect(storage.setItem).not.toHaveBeenCalled();
  });

  it('retries obsolete preference cleanup after a storage failure', async () => {
    storage.multiRemove.mockRejectedValueOnce(new Error('Storage unavailable'));
    await expect(migrateOnboardingStorage()).resolves.toBeUndefined();
    expect(storage.setItem).not.toHaveBeenCalled();
    await migrateOnboardingStorage();
    expect(storage.multiRemove).toHaveBeenCalledTimes(2);
    expect(storage.setItem).toHaveBeenCalledOnce();
  });

  it('does not produce an unhandled rejection when analytics storage fails', async () => {
    storage.getItem.mockRejectedValueOnce(new Error('Read unavailable'));
    expect(await consumeFirstRouteOpenPending()).toBe(false);
    storage.getItem.mockResolvedValue('1');
    storage.removeItem.mockRejectedValueOnce(new Error('Removal unavailable'));
    expect(await consumeFirstRouteOpenPending()).toBe(false);
  });

  it('consumes a saved first-route marker before reporting it', async () => {
    storage.getItem.mockResolvedValue('1');
    expect(await consumeFirstRouteOpenPending()).toBe(true);
    expect(storage.removeItem).toHaveBeenCalledOnce();
  });
});

import { describe, expect, it } from 'vitest';
import { emailLinkDomainOption, emailLinkSettings } from './email-link-domain';

describe('emailLinkDomainOption', () => {
  it('lets Firebase choose a default Hosting domain', () => {
    expect(emailLinkDomainOption('paddletoday-9933a.firebaseapp.com')).toEqual({});
    expect(emailLinkDomainOption('paddletoday-9933a.web.app')).toEqual({});
  });

  it('passes an explicitly configured custom Hosting domain', () => {
    expect(emailLinkDomainOption(' auth.paddletoday.com ')).toEqual({ linkDomain: 'auth.paddletoday.com' });
  });
});

describe('emailLinkSettings', () => {
  it('uses the plain callback and native app identifiers for account links', () => {
    expect(emailLinkSettings('paddletoday-9933a.firebaseapp.com')).toEqual({
      url: 'https://paddletoday.com/auth/callback',
      handleCodeInApp: true,
      iOS: { bundleId: 'com.paddletoday.mobile' },
      android: { packageName: 'com.paddletoday.mobile', installApp: false, minimumVersion: '1' },
    });
  });

  it('encodes the full return destination as one callback parameter', () => {
    const settings = emailLinkSettings('auth.paddletoday.com', '/trips?route=a&tab=saved');
    expect(settings.linkDomain).toBe('auth.paddletoday.com');
    expect(settings.url).toBe('https://paddletoday.com/auth/callback?returnTo=%2Ftrips%3Froute%3Da%26tab%3Dsaved');
  });
});

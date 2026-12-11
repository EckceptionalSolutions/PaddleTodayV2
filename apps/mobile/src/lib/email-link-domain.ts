/** Firebase selects its default Hosting domain when linkDomain is omitted. */
export function emailLinkDomainOption(domain: string | undefined): { linkDomain?: string } {
  const value = domain?.trim();
  if (!value || /(?:^|\.)(?:firebaseapp\.com|web\.app)$/i.test(value)) return {};
  return { linkDomain: value };
}

export function emailLinkSettings(domain: string | undefined, returnTo?: string) {
  const callbackUrl = 'https://paddletoday.com/auth/callback';
  return {
    url: returnTo === undefined ? callbackUrl : callbackUrl + '?returnTo=' + encodeURIComponent(returnTo),
    handleCodeInApp: true,
    ...emailLinkDomainOption(domain),
    iOS: { bundleId: 'com.paddletoday.mobile' },
    android: { packageName: 'com.paddletoday.mobile', installApp: false, minimumVersion: '1' },
  };
}

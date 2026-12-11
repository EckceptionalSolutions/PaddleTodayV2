export function savedTabSummarySlugs(tab: 'routes' | 'alerts' | 'trips', saved: string[], savedAndAlerts: string[]) {
  if (tab === 'trips') return undefined;
  return tab === 'alerts' ? savedAndAlerts : saved;
}

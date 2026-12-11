import type { SavedRouteAlertRecord } from './alert-preference-store';

export function indexRouteAlerts(alerts: SavedRouteAlertRecord[]) {
  const bySlug = new Map<string, SavedRouteAlertRecord[]>();
  for (const alert of alerts) {
    const group = bySlug.get(alert.riverSlug);
    if (group) group.push(alert);
    else bySlug.set(alert.riverSlug, [alert]);
  }
  return bySlug;
}

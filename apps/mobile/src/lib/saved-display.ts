import type { UnlistedRoute } from '@paddletoday/api-contract';

// Compact only the forecast phrases we produce. Keep every measurement and
// leave other hazards, missing inputs, closures and free text untouched.
export function savedCaution(text: string) {
  return text.replace(/Storm signal is present in the next 12 hours\.(?: Air temperature is around (-?\d+)°F\.)?(?: Peak wind looks near (\d+) mph\.)?(?: Gusts reach (\d+) mph\.)?(?: Rain risk peaks around (\d+)%\.)?/g,
    (_, temperature, wind, gust, rain) => [
      'Storm risk in the next 12 hours',
      temperature && temperature + '°F',
      wind && 'wind near ' + wind + ' mph',
      gust && 'gusts to ' + gust + ' mph',
      rain && rain + '% rain chance',
    ].filter(Boolean).join(' · ') + '.');
}

export function unavailableCopy(route?: UnlistedRoute) {
  if (route?.status === 'review') return 'Access under review. This route is off the map for now.';
  if (route?.status === 'moved') return 'Route changed. Review current routes and landings.';
  if (route?.status === 'retired') return route.riverId ? 'Route retired. View current routes on this river.' : 'Route retired. Browse current routes.';
  if (route?.status === 'unlisted') return 'No longer listed. Browse current routes.';
  return 'Route details unavailable. Pull down to retry.';
}

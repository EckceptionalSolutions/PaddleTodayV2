import type { RiverSummaryApiItem } from '@paddletoday/api-contract';
import { normalizeApiText } from '../lib/format';

// Shorten only standard winter copy. Keep closures, observed hazards,
// stale evidence, temperatures and unfamiliar notices intact.
export function compactWinterWarning(reason: string) {
  return reason
    .replace('Possible ice. Check the channel and both access points before launch.', 'Possible ice')
    .replace('Ice reported at the gauge. Check the channel and both access points before launch.', 'Ice reported at gauge')
    .replace('Recent freeze. Check the launch, channel and landing for ice before you go.', 'Recent freeze · Check for ice')
    .replace('Severe cold-water exposure · ', 'Severe cold · Water ')
    .replace('Cold-water exposure · ', 'Cold water · ')
    .replace(' A capsize can cause cold shock.', ' Cold shock risk.')
    .replace(' Wear immersion protection appropriate for the water.', ' Wear immersion protection.')
    .replace('Freezing air during the trip. Forecast low ', 'Freezing air · Low ')
    .replace('Current water temperature unknown.', 'Water temp unknown')
    .replace(' Assessed window: 10 a.m. to 4 p.m. local time.', '')
    .replace(/\.? (Freezing air · Low |Water temp unknown|Cold shock risk)/g, ' · $1')
    .trim();
}

export function exploreWarning(route: {
  liveData: Pick<RiverSummaryApiItem['liveData'], 'overall' | 'summary'>;
  winter?: { reason: string } | null;
}, unavailableReason?: string) {
  const data = route.liveData.overall !== 'live' ? normalizeApiText(route.liveData.summary) || 'Check source' : '';
  const winter = route.winter?.reason;
  const reason = unavailableReason && unavailableReason !== winter && !data.includes(unavailableReason)
    ? unavailableReason : '';
  return [reason, data, winter && winter !== data && compactWinterWarning(winter)].filter(Boolean).join(' · ');
}

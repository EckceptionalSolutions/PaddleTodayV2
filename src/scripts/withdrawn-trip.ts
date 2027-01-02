import { mirabelHolds } from '../data/routes/mirabel-holds.js';
import { amana, amanaNotice, amanaPair, tailwaterEast, tailwaterNotice, tailwaterPair } from '../data/routes/iowa-dam-holds.js';
import { oatka, oatkaNotice } from '../data/routes/oatka-hold.js';
import { mcadenville, mcadenvilleNotice } from '../data/routes/mcadenville-hold.js';
import { rancocasHolds } from '../data/routes/rancocas-holds.js';
import { pawcatuckHolds } from '../data/routes/pawcatuck-holds.js';
import { wilmington, wilmingtonNotice } from '../data/routes/new-york-track-holds.js';
import { forestport, forestportNotice, forestportPair } from '../data/routes/black-river-holds.js';
import { hadley, hadleyNotice } from '../data/routes/hadley-hold.js';
import { ridgway, ridgwayNotice } from '../data/routes/ridgway-hold.js';
import { middleville, middlevilleNotice } from '../data/routes/middleville-hold.js';
import { westForkSlug, westForkGpxPaths } from '../data/routes/bruneau-holds.js';
import { riverbank, southHoricon, schroonHolds, schroonGpxPaths } from '../data/routes/schroon-holds.js';
import { pascagoulaBridgeHolds, pascagoulaBridgeNotice } from '../data/routes/pascagoula-holds.js';
import { refreshLegacyGpx } from './legacy-gpx-cache';

export function showWithdrawnTrip() {
  const path = location.pathname.replace(/\/$/, '');
  const slug = [...Object.keys(mirabelHolds), amana, tailwaterEast, oatka, mcadenville, ...Object.keys(rancocasHolds), ...Object.keys(pawcatuckHolds), wilmington, forestport, hadley, ridgway, middleville, westForkSlug, southHoricon, riverbank, ...Object.keys(pascagoulaBridgeHolds)].find(id => path === '/rivers/' + id);
  if (!slug) return;
  const title = document.querySelector('#not-found-title');
  const message = document.querySelector('[data-missing-description]');
  if (!title || !message) return;
  if (Object.hasOwn(mirabelHolds, slug)) {
    title.textContent = 'Russian River trip withdrawn at Mirabel Dam';
    document.title = title.textContent + ' | Paddle Today';
    message.textContent = mirabelHolds[slug];
    const download = '/api/rivers/' + slug + '/trip.gpx';
    void refreshLegacyGpx([download, download + '?putin=&takeout='], message, 'withdrawn');
    return;
  }
  if (Object.hasOwn(rancocasHolds, slug)) {
    title.textContent = 'Rancocas Creek trip withdrawn';
    document.title = title.textContent + ' | Paddle Today';
    message.textContent = rancocasHolds[slug];
    const download = '/api/rivers/' + slug + '/trip.gpx';
    const stops = slug === 'rancocas-creek-iron-works-hainesport'
      ? ['rancocas-iron-works', 'rancocas-mount-holly', 'rancocas-hainesport']
      : ['rancocas-hainesport', 'rancocas-mount-holly'];
    const pairs = stops.flatMap((putin, i) => stops.slice(i + 1).map(takeout =>
      download + '?' + new URLSearchParams({ putin, takeout })));
    void refreshLegacyGpx([download, ...pairs], message, 'withdrawn');
    return;
  }
  if (slug === wilmington) {
    title.textContent = 'Wilmington to Au Sable Forks trip withdrawn';
    document.title = title.textContent + ' | Paddle Today';
    message.textContent = wilmingtonNotice;
    const download = '/api/rivers/' + slug + '/trip.gpx';
    const pairs = ['', '-reviewed-20261229', '-reviewed-20261229-trace-20261230'].map(suffix =>
      download + '?' + new URLSearchParams({ putin: slug + '-put-in' + suffix, takeout: slug + '-take-out' }));
    void refreshLegacyGpx([download, ...pairs], message, 'withdrawn');
    return;
  }
  if (slug === forestport) {
    title.textContent = 'Forestport to Hawkinsville trip withdrawn';
    document.title = title.textContent + ' | Paddle Today';
    message.textContent = forestportNotice;
    const download = '/api/rivers/' + slug + '/trip.gpx';
    void refreshLegacyGpx([download, download + '?' + new URLSearchParams(forestportPair)], message, 'withdrawn');
    return;
  }
  if (slug === amana || slug === tailwaterEast) {
    title.textContent = 'Iowa River trip withdrawn';
    document.title = title.textContent + ' | Paddle Today';
    message.textContent = slug === amana ? amanaNotice : tailwaterNotice;
    const pair = slug === amana ? amanaPair : tailwaterPair;
    const path = '/api/rivers/' + slug + '/trip.gpx';
    void refreshLegacyGpx([path, path + '?' + new URLSearchParams(pair), path + '?putin=&takeout='], message, 'withdrawn');
    return;
  }
  if (slug === oatka || slug === mcadenville) {
    title.textContent = slug === oatka ? 'Oatka Creek trip withdrawn' : 'South Fork Catawba trip withdrawn';
    document.title = title.textContent + ' | Paddle Today';
    message.textContent = slug === oatka ? oatkaNotice : mcadenvilleNotice;
    const path = '/api/rivers/' + slug + '/trip.gpx';
    const pair = new URLSearchParams({ putin: slug + '-put-in', takeout: slug + '-take-out' });
    void refreshLegacyGpx([path, path + '?' + pair, path + '?putin=&takeout='], message, 'withdrawn');
    return;
  }
  if (Object.hasOwn(pawcatuckHolds, slug) || slug === hadley || slug === ridgway || slug === middleville || Object.hasOwn(pascagoulaBridgeHolds, slug)) {
    title.textContent = Object.hasOwn(pawcatuckHolds, slug) ? 'Wood–Pawcatuck trip withdrawn' : slug === hadley ? 'Hudson River trip withdrawn' : slug === ridgway ? 'Ridgway Town Run withdrawn' : slug === middleville ? 'West Canada Creek trip withdrawn' : 'Pascagoula River trip withdrawn';
    document.title = title.textContent + ' | Paddle Today';
    message.textContent = pawcatuckHolds[slug] ?? (slug === hadley ? hadleyNotice : slug === ridgway ? ridgwayNotice : slug === middleville ? middlevilleNotice : pascagoulaBridgeNotice);
    const path = '/api/rivers/' + slug + '/trip.gpx';
    const pair = new URLSearchParams(slug === ridgway
      ? { putin: 'uncompahgre-ridgway-rollans-put-in', takeout: 'uncompahgre-ridgway-reservoir-take-out' }
      : { putin: slug + '-put-in', takeout: slug + '-take-out' });
    void refreshLegacyGpx([path, path + '?' + pair], message, 'withdrawn');
    return;
  }
  const bruneau = slug === westForkSlug;
  const heading = bruneau ? 'West Fork Bruneau trip withdrawn' : 'Schroon River trip withdrawn';
  document.title = heading + ' | Paddle Today';
  title.textContent = heading;
  message.textContent = bruneau
    ? 'The take-out marker for Rowland to Indian Hot Springs was in the wrong place. '
      + 'Do not use previously downloaded GPX files or saved directions for this trip.'
    : schroonHolds[slug as keyof typeof schroonHolds];
  void refreshLegacyGpx(bruneau ? westForkGpxPaths : schroonGpxPaths(slug), message, 'withdrawn');
}

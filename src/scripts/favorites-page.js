import { mapDecision } from './map-decision.js';
import { orderRouteElements } from './route-list-dom.js';
import { savedRouteSnapshot, savedRouteChanges, parseSavedRouteSnapshots, advanceSavedRouteSnapshot } from '@paddletoday/api-contract';
import { bindFavoriteNotes } from './favorite-notes.js';
import { createLoadingFeedback } from './loading-feedback.js';

import { freshnessLabel, readCachedPayload, writeCachedPayload } from './client-cache.js';
import { decorateFavoriteButton, bindFavoriteButtons } from './favorites-ui.js';
import { readFavorites, readFavoritesStatus, subscribeFavorites, savedRoutesScope } from './favorites-store.js';
import {
  clearMapMarkers,
  createMapStatusController,
  createPaddleMap,
  destroyMapRuntime,
  ensureMapLibre,
  escapeHtml,
  fitMapBounds,
  markerClassForRating,
  waitForMapReady,
} from './map-runtime.js';
import { createBoardMapMarker } from './board-map-controller.js';
import { confidenceDisplayLabel, ratingDisplayLabel } from './ui-taxonomy.js';
import { isCurrentCallUnavailable } from './board-presenters.js';
import { createRequestGuard, isAbortError } from './request-guard.js';
import { formatRouteSegmentLabel, routeSegmentSummary } from '../lib/route-segments.ts';
import { callLabelForDecision, ratingToneKey, routeAccessPoints, routeSelectionFacts } from '@paddletoday/api-contract';
import { getBrowserApiClient } from './browser-api-client.js';

let CHANGES_KEY = 'paddletoday:saved-route-changes:v1:' + savedRoutesScope();
let previousVisit;
try { previousVisit = parseSavedRouteSnapshots(localStorage.getItem(CHANGES_KEY)); } catch { previousVisit = {}; }
let nextVisit = { ...previousVisit };
window.addEventListener('paddletoday:favorites-scope-change', () => {
  CHANGES_KEY = 'paddletoday:saved-route-changes:v1:' + savedRoutesScope();
  try { previousVisit = parseSavedRouteSnapshots(localStorage.getItem(CHANGES_KEY)); } catch { previousVisit = {}; }
  nextVisit = { ...previousVisit };
});
let hasFreshSummary = false;

function recordSavedRouteVisit(results) {
  if (!hasFreshSummary) return;
  const lookup = new Map(results.map((item) => [item.river.slug, item]));
  const favorites = readFavorites();
  for (const favorite of favorites) {
    const item = lookup.get(favorite.slug);
    if (item) advanceSavedRouteSnapshot(nextVisit, favorite.slug, String(favorite.savedAt), savedRouteSnapshot(item));
  }
  const routes = Object.fromEntries(favorites.filter((item) => nextVisit[item.slug]).map((item) => [item.slug, nextVisit[item.slug]]));
  try { localStorage.setItem(CHANGES_KEY, JSON.stringify({ version: 1, routes })); } catch {}
}

const favoritesLoadingFeedback = createLoadingFeedback('favorites');
const SUMMARY_CACHE_KEY = 'river-summary:v2';
const root = document.querySelector('[data-favorites-page]');
const summary = document.querySelector('[data-favorites-summary]');
const refreshButton = document.querySelector('[data-favorites-refresh]');
const empty = document.querySelector('[data-favorites-empty]');
const grid = document.querySelector('[data-favorites-grid]');
const template = document.querySelector('[data-favorites-card-template]');
const favoritesMapShell = document.querySelector('[data-favorites-map-shell]');
const favoritesMapCopy = document.querySelector('[data-favorites-map-copy]');
const favoritesMapStatus = document.querySelector('[data-favorites-map-status]');
const favoritesMapStatusController = createMapStatusController(favoritesMapStatus, {
  empty: 'Save a route to see it here.',
  unavailable: 'Saved-route map unavailable right now.',
});
const favoritesMap = document.querySelector('[data-favorites-map]');
const favoritesMapRetry = document.querySelector('[data-favorites-map-retry]');
const favoritesMapRecovery = document.querySelector('[data-favorites-map-recovery]');

const favoritesRequestGuard = createRequestGuard();
const initialCache = readCachedPayload(SUMMARY_CACHE_KEY);
let latestResults = Array.isArray(initialCache?.payload?.rivers) ? initialCache.payload.rivers : [];
let lastFetchedAt = latestResults.length ? initialCache.fetchedAt : null;
let loading = false;
let loadFailed = false;
let storageLoadFailed = false;
let favoritesMapRuntime = null;
let favoritesMapMarkers = [];
const favoriteMarkerItems = new WeakMap();
let favoritesMapRenderVersion = 0;
let renderedMapResults = null;
let renderedMapLocations = '';
let renderedMapLinks = '';
let selectedFavoriteSlug = '';
let favoriteCards = new Map();

function setText(scope, field, value) {
  const element = scope.querySelector(`[data-field="${field}"]`);
  if (element instanceof HTMLElement) {
    element.textContent = value;
  }
  return element;
}

function difficultyLabel(item) {
  const difficulty = item?.river?.difficulty;
  if (!difficulty) {
    return '';
  }

  return `${String(difficulty).slice(0, 1).toUpperCase()}${String(difficulty).slice(1)} difficulty`;
}

function metaLine(item) {
  return item?.summary?.freshnessText || '';
}

function weatherLabel(item) {
  const weather = item?.weather;
  if (!weather) return 'Weather unclear';
  const wind = weather.next12hWindMphMax ?? weather.windMph;
  const rainChance = weather.next12hPrecipProbabilityMax;
  const temperature = weather.temperatureF;

  if (weather.next12hStormRisk) return 'Storm risk';
  if (typeof temperature === 'number' && temperature <= 42) return 'Cold weather';
  if (typeof rainChance === 'number' && rainChance >= 45) return 'Rain possible';
  if (typeof wind === 'number' && wind >= 14) return 'Wind watch';
  if (typeof weather.conditionLabel === 'string' && weather.conditionLabel.trim()) {
    return weather.conditionLabel.trim();
  }
  return 'Forecast OK';
}

function weatherTone(item) {
  const label = weatherLabel(item).toLowerCase();
  if (label.includes('unclear')) return 'unknown';
  if (label.includes('storm')) return 'storm';
  if (label.includes('rain')) return 'rain';
  if (label.includes('wind')) return 'wind';
  if (label.includes('cold')) return 'cold';
  return 'calm';
}

function weatherIconMarkup(tone) {
  if (tone === 'unknown') {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><path d="M9.5 8.5a2.5 2.5 0 0 1 5 0c0 2-2.5 2-2.5 4"></path><path d="M12 16h.01"></path></svg>';
  }
  if (tone === 'wind') {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9h10a2.5 2.5 0 1 0-2.5-2.5"></path><path d="M3 13h14a2.5 2.5 0 1 1-2.5 2.5"></path><path d="M5 17h7"></path></svg>';
  }
  if (tone === 'rain' || tone === 'storm') {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 16a4 4 0 1 1 .9-7.9A5 5 0 0 1 18 10a3.5 3.5 0 1 1-.5 7H7Z"></path><path d="M10 18.5l-.8 2"></path><path d="M15 18.5l-.8 2"></path></svg>';
  }
  if (tone === 'cold') {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v18"></path><path d="M5.5 6.5 18.5 17.5"></path><path d="M5.5 17.5 18.5 6.5"></path><path d="M4 12h16"></path></svg>';
  }
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"></circle><path d="M12 2.5v3"></path><path d="M12 18.5v3"></path><path d="M2.5 12h3"></path><path d="M18.5 12h3"></path></svg>';
}

function weatherBadgeMarkup(item) {
  const tone = weatherTone(item);
  return `
    <span class="card-weather-badge card-weather-badge--${tone}">
      <span class="card-weather-badge__icon weather-indicator weather-indicator--${tone}" aria-hidden="true">${weatherIconMarkup(tone)}</span>
      <span class="card-weather-badge__label">${escapeHtml(weatherLabel(item))}</span>
    </span>
  `;
}

// Use the saved pair even when the latest board no longer recognizes it.
// The route page can then prompt for review instead of opening a different trip.
function savedTrip(favorite, river) {
  const landingParams = new URLSearchParams();
  try {
    const source = new URL(favorite.url, location.origin);
    for (const [key, value] of source.searchParams) {
      if (key === 'putin' || key === 'takeout') landingParams.append(key, value);
    }
  } catch {
    // A malformed legacy URL cannot establish a valid pair.
    landingParams.set('putin', '');
  }
  const path = `/rivers/${encodeURIComponent(favorite.slug)}/`;
  const href = landingParams.size ? path + '?' + landingParams : path;
  const trip = { href, landingParams, time: river?.estimatedPaddleTime, segment: '' };
  if (!landingParams.size || !river) return trip;
  const starts = landingParams.getAll('putin');
  const ends = landingParams.getAll('takeout');
  const facts = starts.length === 1 && ends.length === 1
    ? routeSelectionFacts(river, routeAccessPoints(river), starts[0], ends[0])
    : null;
  if (!facts?.connected) return { ...trip, segment: 'Review saved access points', time: '' };
  if (facts.fullRoute) return trip;
  return {
    ...trip,
    segment: facts.distanceMiles ? `Selected segment: ${facts.distanceMiles.toFixed(1)} mi` : 'Selected segment: distance unknown',
    time: facts.minutes && facts.timeLabel ? facts.timeLabel : 'Time unknown',
  };
}

function routeFactsMarkup(item, trip) {
  const facts = [];
  if (item?.confidence?.label && !isCurrentCallUnavailable(item)) facts.push(confidenceDisplayLabel(item.confidence.label));
  if (!trip.segment && item?.river?.lengthMiles) facts.push(`${item.river.lengthMiles} mi on-water`);
  if (difficultyLabel(item)) facts.push(difficultyLabel(item));
  if (trip.time) facts.push(trip.time);

  return facts
    .filter(Boolean)
    .map((fact) => `<span class="river-card__fact">${escapeHtml(fact)}</span>`)
    .join('');
}

function savedAtLabel(savedAt) {
  if (typeof savedAt !== 'number' || !Number.isFinite(savedAt)) {
    return 'Saved on this device';
  }

  return `Saved ${new Date(savedAt).toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })}`;
}

function favoriteLookup(results) {
  return new Map(results.map((item) => [item.river.slug, item]));
}

function mapLocationForItem(item) {
  if (Number.isFinite(item?.river?.longitude) && Number.isFinite(item?.river?.latitude)) {
    return {
      longitude: item.river.longitude,
      latitude: item.river.latitude,
    };
  }

  return null;
}

function favoriteMapItems(results = latestResults) {
  const favorites = readFavorites();
  const bySlug = favoriteLookup(results);

  return favorites
    .map((favorite) => {
      const current = bySlug.get(favorite.slug);
      const location = current ? mapLocationForItem(current) : null;
      if (!current || !location) {
        return null;
      }

      return {
        current: { ...current, trip: savedTrip(favorite, current.river) },
        location,
      };
    })
    .filter(Boolean);
}

function setFavoriteCardSelection(slug) {
  selectedFavoriteSlug = slug || '';

  if (!(grid instanceof HTMLElement)) {
    return;
  }

  for (const card of Array.from(grid.querySelectorAll('[data-favorite-card]'))) {
    if (!(card instanceof HTMLElement)) {
      continue;
    }

    const isSelected = Boolean(selectedFavoriteSlug) && card.dataset.favoriteCardSlug === selectedFavoriteSlug;
    card.classList.toggle('favorites-card--selected', isSelected);
  }
}

function popupMetaLine(item) {
  const parts = isCurrentCallUnavailable(item)
    ? []
    : [`Score ${item.score}`, confidenceDisplayLabel(item.confidence.label)];
  if (item?.river?.difficulty) {
    parts.push(`${String(item.river.difficulty).slice(0, 1).toUpperCase()}${String(item.river.difficulty).slice(1)} difficulty`);
  }
  if (item.trip.segment) parts.push(item.trip.segment);
  if (item.trip.time) parts.push(item.trip.time);
  return parts.join(' • ');
}

function favoriteMapPopupFields(item) {
  const unavailable = isCurrentCallUnavailable(item);
  return {
    state: `${item.river.state} | ${item.river.region}`,
    name: item.river.name,
    reach: item.river.reach || 'Route',
    verdict: mapDecision(item).label,
    summary: unavailable
      ? item.readiness?.reason || 'Current conditions cannot support a call. Open the route and verify its sources before you go.'
      : item.summary?.shortExplanation || item.explanation || 'Current route read available.',
    meta: popupMetaLine(item),
  };
}

function favoriteMapPopupMarkup(item) {
  const fields = favoriteMapPopupFields(item);
  return `
    <article class="score-map-popup">
      <p class="score-map-popup__state" data-favorite-popup="state">${escapeHtml(fields.state)}</p>
      <h3 data-favorite-popup="name">${escapeHtml(fields.name)}</h3>
      <p class="score-map-popup__reach" data-favorite-popup="reach">${escapeHtml(fields.reach)}</p>
      <p class="score-map-popup__verdict" data-favorite-popup="verdict">${escapeHtml(fields.verdict)}</p>
      <p class="score-map-popup__summary" data-favorite-popup="summary">${escapeHtml(fields.summary)}</p>
      <p class="score-map-popup__meta" data-favorite-popup="meta">${escapeHtml(fields.meta)}</p>
      <a class="score-map-popup__link score-map-popup__link--button" href="${escapeHtml(item.trip.href)}">View route</a>
    </article>
  `;
}

function favoriteMarkerClass(item) {
  return markerClassForRating(mapDecision(item).rating, item.confidence?.label);
}

function favoriteMarkerLabel(item) {
  return isCurrentCallUnavailable(item) ? '--' : String(item.score);
}

function favoriteMarkerAriaLabel(item) {
  return `${item.river.reach}: ${isCurrentCallUnavailable(item) ? 'current call unavailable' : `${mapDecision(item).label}, score ${item.score}, ${confidenceDisplayLabel(item.confidence.label).toLowerCase()}`}. Show route details.`;
}

function updateFavoriteMapPopup(marker) {
  const item = favoriteMarkerItems.get(marker);
  const element = marker.getPopup()?.getElement();
  if (!item || !element) return;
  // Retain the heading ID, close control, route link, and any keyboard focus.
  const link = element.querySelector('.score-map-popup__link');
  if (link) link.href = item.trip.href;
  for (const [field, value] of Object.entries(favoriteMapPopupFields(item))) {
    const node = element.querySelector(`[data-favorite-popup="${field}"]`);
    if (node && node.textContent !== String(value)) node.textContent = String(value);
  }
}

async function renderFavoritesMap(results = latestResults) {
  const renderVersion = ++favoritesMapRenderVersion;
  if (
    !(favoritesMapShell instanceof HTMLElement) ||
    !(favoritesMap instanceof HTMLElement) ||
    !(favoritesMapStatus instanceof HTMLElement) ||
    !(favoritesMapCopy instanceof HTMLElement)
  ) {
    return;
  }

  const mappable = favoriteMapItems(results);
  const locations = JSON.stringify(mappable.map(({ current, location }) =>
    [current.river.slug, location.longitude, location.latitude]));
  const totalFavorites = readFavorites().length;
  const hiddenCount = Math.max(totalFavorites - mappable.length, 0);
  const restoreRetryFocus = document.activeElement === favoritesMapRetry;
  if (favoritesMapRetry instanceof HTMLButtonElement) {
    favoritesMapRetry.disabled = true;
    favoritesMapRetry.textContent = 'Loading map…';
  }

  if (totalFavorites === 0) {
    favoritesMapShell.hidden = true;
    favoritesMapStatusController.empty();
    favoritesMapCopy.textContent = 'Your saved-route map appears once you save a route.';
    favoritesMapMarkers = clearMapMarkers(favoritesMapMarkers);
    favoritesMapRuntime = destroyMapRuntime(favoritesMapRuntime);
    return;
  }

  if (mappable.length === 0) {
    favoritesMapShell.hidden = true;
    favoritesMapStatusController.unavailable();
    favoritesMapCopy.textContent = 'Saved routes exist, but none are available in the latest board snapshot yet.';
    favoritesMapMarkers = clearMapMarkers(favoritesMapMarkers);
    favoritesMapRuntime = destroyMapRuntime(favoritesMapRuntime);
    return;
  }

  favoritesMapShell.hidden = false;
  delete favoritesMapShell.dataset.mapUnavailable;
  const mapReadyMessage = mappable.length === 1
    ? 'Showing 1 saved route.'
    : `Showing ${mappable.length} saved routes.`;
  favoritesMapCopy.textContent =
    hiddenCount > 0
      ? `${mappable.length} saved routes are on the current board. ${hiddenCount} saved ${hiddenCount === 1 ? 'route is' : 'routes are'} not in the latest snapshot.`
      : 'All saved routes are shown on the current board map.';

  // Notes and other local card edits do not change the map's route data.
  const links = JSON.stringify(mappable.map(({ current }) => current.trip.href));
  if (favoritesMapRuntime && results === renderedMapResults && locations === renderedMapLocations && links === renderedMapLinks) {
    favoritesMapStatusController.ready({ message: mapReadyMessage, backgroundMap: favoritesMapRuntime });
    if (favoritesMapRetry instanceof HTMLButtonElement) {
      favoritesMapRetry.disabled = false;
      favoritesMapRetry.textContent = 'Retry map';
    }
    return;
  }
  favoritesMapStatusController.loading({ message: mapReadyMessage });

  try {
    const maplibregl = await ensureMapLibre();
    if (renderVersion !== favoritesMapRenderVersion) return;
    if (!maplibregl) {
      favoritesMapStatusController.unavailable();
      return;
    }

    const fitLocations = !favoritesMapRuntime || locations !== renderedMapLocations;
    if (!favoritesMapRuntime) {
      favoritesMapRuntime = createPaddleMap(maplibregl, {
        container: favoritesMap,
        center: [-93.2, 45.1],
        zoom: 6.6,
        minZoom: 4.2,
        maxZoom: 12,
      });
    }

    await waitForMapReady(favoritesMapRuntime, {
      timeoutMs: 7000,
      rejectOnTimeout: true,
      waitForTiles: false,
    });
    if (renderVersion !== favoritesMapRenderVersion) return;

    const previousMarkers = new Map(favoritesMapMarkers.map(marker =>
      [marker.getElement().dataset.favoriteMapMarker, marker]));
    const nextMarkers = [];

    const bounds = new maplibregl.LngLatBounds();
    for (const entry of mappable) {
      const { current, location } = entry;
      let marker = previousMarkers.get(current.river.slug);
      if (marker) {
        previousMarkers.delete(current.river.slug);
        marker.setLngLat([location.longitude, location.latitude]);
        const node = marker.getElement();
        for (const name of [...node.classList]) {
          if (name.startsWith('score-map-marker--')) node.classList.remove(name);
        }
        node.classList.add(...favoriteMarkerClass(current).split(' '));
        node.classList.toggle('score-map-marker--selected', marker.getPopup()?.isOpen() ?? false);
        node.querySelector('span').textContent = favoriteMarkerLabel(current);
        node.setAttribute('aria-label', favoriteMarkerAriaLabel(current));
      } else {
        marker = createBoardMapMarker({
          maplibregl,
          mapRuntime: favoritesMapRuntime,
          item: current,
          point: location,
          markerClassFor: favoriteMarkerClass,
          markerLabel: favoriteMarkerLabel,
          markerAriaLabel: favoriteMarkerAriaLabel,
          popupMarkup: favoriteMapPopupMarkup,
          popupOptions: { maxWidth: '288px' },
          configureMarkerNode: (node, item) => {
            node.dataset.favoriteMapMarker = item.river.slug;
            if (item.river.slug === selectedFavoriteSlug) {
              node.classList.add('score-map-marker--selected');
            }
          },
          onSelectedChange(selected, item) {
            if (!selected) {
              if (selectedFavoriteSlug === item.river.slug) {
                setFavoriteCardSelection('');
              }
              return;
            }

            setFavoriteCardSelection(item.river.slug);
          },
        });

        marker.getPopup()?.on('open', () => updateFavoriteMapPopup(marker));
        favoritesMapMarkers.push(marker);
      }
      favoriteMarkerItems.set(marker, current);
      updateFavoriteMapPopup(marker);
      nextMarkers.push(marker);
      bounds.extend([location.longitude, location.latitude]);
    }

    clearMapMarkers([...previousMarkers.values()]);
    favoritesMapMarkers = nextMarkers;

    if (fitLocations) {
      fitMapBounds(favoritesMapRuntime, bounds, {
        profile: 'favorites',
        compact: window.matchMedia('(max-width: 760px)').matches,
        maxZoom: mappable.length === 1 ? 9.8 : 10.2,
      });
    }
    renderedMapResults = results;
    renderedMapLocations = locations;
    renderedMapLinks = links;
    if (fitLocations) favoritesMapRuntime.resize();
    favoritesMapStatusController.ready({ message: mapReadyMessage, backgroundMap: favoritesMapRuntime });
  } catch (error) {
    if (renderVersion !== favoritesMapRenderVersion) return;
    console.error('Failed to load favorites map.', error);
    favoritesMapMarkers = clearMapMarkers(favoritesMapMarkers);
    favoritesMapRuntime = destroyMapRuntime(favoritesMapRuntime);
    favoritesMapStatusController.unavailable();
  } finally {
    if (renderVersion === favoritesMapRenderVersion && favoritesMapRetry instanceof HTMLButtonElement) {
      favoritesMapShell.dataset.mapUnavailable = String(!favoritesMapRuntime);
      if (favoritesMapRecovery instanceof HTMLElement) favoritesMapRecovery.hidden = Boolean(favoritesMapRuntime);
      favoritesMapRetry.disabled = false;
      favoritesMapRetry.textContent = 'Retry map';
      if (favoritesMapRuntime && restoreRetryFocus
        && (document.activeElement === favoritesMapRetry || document.activeElement === document.body)) {
        favoritesMapStatus.focus({ preventScroll: true });
      }
    }
  }
}

function renderFavoriteCard(favorite, current, existing) {
  if (!(template instanceof HTMLTemplateElement)) {
    return document.createElement('div');
  }

  const card = existing ?? template.content.cloneNode(true).querySelector('.favorites-card');
  if (!(card instanceof HTMLElement)) {
    return document.createElement('div');
  }
  card.dataset.favoriteCardSlug = favorite.slug;
  const note = setText(card, 'favorite-notes-text', favorite.notes || '');
  if (note) note.hidden = !favorite.notes;
  const notesButton = card.querySelector('[data-favorite-notes]');
  notesButton.dataset.favoriteNotes = favorite.slug;
  notesButton.textContent = favorite.notes ? 'Edit personal note' : 'Add personal note';
  notesButton.setAttribute('aria-label', `${notesButton.textContent}: ${favorite.name || 'Route'}`);

  const trip = savedTrip(favorite, current?.river);
  const plan = card.querySelector('[data-favorite-plan]');
  if (plan) {
    const query = new URLSearchParams({ route: favorite.slug, name: favorite.name || '' });
    for (const [key, value] of trip.landingParams) query.append(key, value);
    plan.href = '/trips/?' + query;
  }
  const linkHref = trip.href;
  const titleLink = card.querySelector('[data-field="favorite-title-link"]');
  if (titleLink instanceof HTMLAnchorElement) {
    titleLink.href = linkHref;
    titleLink.textContent = current?.river?.name || favorite.name || 'Saved route';
  }

  setText(card, 'favorite-route', current?.river?.reach || favorite.reach || 'Route');
  const segmentField = card.querySelector('[data-field="favorite-segment"]');
  const segmentLabel = trip.segment || (current?.river
    ? formatRouteSegmentLabel(routeSegmentSummary(current.river), null)
    : '');
  if (segmentField instanceof HTMLElement) {
    segmentField.textContent = segmentLabel;
    segmentField.hidden = !segmentLabel;
  }
  setText(
    card,
    'favorite-state',
    current ? `${current.river.state} \u2022 ${current.river.region}`.toUpperCase() : `${favorite.state || 'Saved'}${favorite.region ? ` \u2022 ${favorite.region}` : ''}`.toUpperCase()
  );
  setText(card, 'favorite-saved-at', savedAtLabel(favorite.savedAt));

  const favoriteButton = card.querySelector('[data-favorite-button]');
  decorateFavoriteButton(favoriteButton, favorite);

  const link = card.querySelector('[data-field="favorite-link"]');
  if (link instanceof HTMLAnchorElement) {
    link.href = linkHref;
  }

  const orb = card.querySelector('.score-orb');
  const lastTone = card.dataset.callTone;
  if (lastTone) {
    card.classList.remove(`river-card--${lastTone}`);
    orb?.classList.remove(`score-orb--${lastTone}`);
    delete card.dataset.callTone;
  }
  card.classList.toggle('favorites-card--missing', !current);
  const details = card.querySelector('.river-card__details');
  if (details instanceof HTMLElement) details.hidden = !current;
  if (current) {
    const previous = previousVisit[favorite.slug];
    const changes = hasFreshSummary && previous?.savedAt === String(favorite.savedAt)
      ? savedRouteChanges(previous.snapshot, savedRouteSnapshot(current)) : [];
    const changeField = setText(card, 'favorite-changes', changes.length ? `Since your last visit: ${changes.join(' · ')}` : '');
    if (changeField) changeField.hidden = changes.length === 0;
    const callUnavailable = isCurrentCallUnavailable(current);
    const tone = ratingToneKey(current.rating);
    if (!callUnavailable) {
      card.dataset.callTone = tone;
      card.classList.add(`river-card--${tone}`);
      if (orb instanceof HTMLElement) orb.classList.add(`score-orb--${tone}`);
    }
    setText(card, 'favorite-score', callUnavailable ? '--' : String(current.score));
    setText(card, 'favorite-rating', callUnavailable ? 'Not enough data' : ratingDisplayLabel(current.rating, { compact: true }));
    setText(card, 'favorite-verdict', callUnavailable ? 'Call unavailable' : callLabelForDecision(current.rating, current.readiness?.status));
    setText(card, 'favorite-meta', metaLine(current));
    setText(card, 'favorite-summary', callUnavailable
      ? current.readiness?.reason || 'Current conditions cannot support a call. Open the route and verify its sources before you go.'
      : current.summary?.shortExplanation || current.explanation || 'Current route read available.');
    setText(card, 'favorite-signal', current.summary?.rawSignalLine || current.summary?.gaugeNow || 'Live signal unavailable.');
    const weather = card.querySelector('[data-field="favorite-weather"]');
    if (weather instanceof HTMLElement) {
      weather.innerHTML = weatherBadgeMarkup(current);
      weather.hidden = callUnavailable;
    }
    const facts = card.querySelector('[data-field="favorite-facts"]');
    const factsSection = card.querySelector('[data-field="favorite-facts-section"]');
    if (facts instanceof HTMLElement) {
      const factsMarkup = routeFactsMarkup(current, trip);
      facts.innerHTML = factsMarkup;
      facts.hidden = !factsMarkup;
      if (factsSection instanceof HTMLElement) {
        factsSection.hidden = !factsMarkup;
      }
    }
    if (link instanceof HTMLAnchorElement) {
      link.textContent = 'View route';
    }
    return card;
  }

  const changeField = setText(card, 'favorite-changes', '');
  if (changeField) changeField.hidden = true;
  setText(card, 'favorite-score', '--');
  setText(card, 'favorite-rating', 'Saved');
  setText(card, 'favorite-verdict', 'Current board unavailable');
  setText(card, 'favorite-meta', 'This route is not in the latest board snapshot');
  setText(card, 'favorite-summary', 'This saved route is not in the latest stored board, but you can still open the route page directly.');
  setText(card, 'favorite-signal', '');
  const weather = card.querySelector('[data-field="favorite-weather"]');
  if (weather instanceof HTMLElement) {
    weather.hidden = true;
  }
  const factsSection = card.querySelector('[data-field="favorite-facts-section"]');
  if (factsSection instanceof HTMLElement) {
    factsSection.hidden = true;
  }
  if (segmentField instanceof HTMLElement) {
    segmentField.hidden = true;
  }
  if (link instanceof HTMLAnchorElement) {
    link.textContent = 'Open route';
  }

  return card;
}

function updateSummaryLine(favorites) {
  if (!(summary instanceof HTMLElement)) {
    return;
  }

  if (storageLoadFailed) {
    summary.textContent = 'Could not read saved routes from this browser. Your stored list has not been changed.';
    if (refreshButton instanceof HTMLButtonElement) {
      refreshButton.hidden = false;
      refreshButton.disabled = loading;
      refreshButton.textContent = 'Retry loading saved routes';
    }
    return;
  }

  if (favorites.length === 0) {
    summary.textContent = '';
    summary.hidden = true;
    if (refreshButton instanceof HTMLButtonElement) refreshButton.hidden = true;
    return;
  }

  if (refreshButton instanceof HTMLButtonElement) {
    refreshButton.hidden = false;
    refreshButton.disabled = loading;
    refreshButton.textContent = loading ? 'Refreshing…' : loadFailed ? 'Try again' : 'Refresh calls';
  }

  const countLabel = favorites.length === 1 ? '1 saved route' : `${favorites.length} saved routes`;
  const freshness = lastFetchedAt ? freshnessLabel(lastFetchedAt) : 'Current calls have not loaded';
  const stateLabel = loading ? 'Checking current calls…'
    : loadFailed ? 'Could not refresh. Your saved routes are still here.'
    : !hasFreshSummary && lastFetchedAt ? 'Showing last available calls' : '';
  summary.textContent = [countLabel, freshness, stateLabel].filter(Boolean).join(' • ');
  summary.hidden = false;
}

function renderFavorites(results = latestResults) {
  if (!(grid instanceof HTMLElement) || !(empty instanceof HTMLElement)) {
    return;
  }

  const stored = readFavoritesStatus();
  storageLoadFailed = stored.hasError;
  if (stored.loading || (stored.accountError && !stored.favorites.length)) {
    favoriteCards.clear();
    grid.replaceChildren(); grid.hidden = true; empty.hidden = true;
    favoritesMapRenderVersion += 1; favoritesMapMarkers = clearMapMarkers(favoritesMapMarkers); favoritesMapRuntime = destroyMapRuntime(favoritesMapRuntime); favoritesMapShell.hidden = true;
    summary.textContent = stored.loading ? 'Loading your saved routes…' : 'Account routes could not be loaded. Retry below; your saves have not been removed.';
    return;
  }
  const favorites = stored.favorites;
  updateSummaryLine(favorites);
  if (storageLoadFailed) {
    favoritesMapRenderVersion += 1;
    favoritesMapMarkers = clearMapMarkers(favoritesMapMarkers);
    favoritesMapRuntime = destroyMapRuntime(favoritesMapRuntime);
    empty.hidden = true;
    grid.hidden = true;
    if (favoritesMapShell instanceof HTMLElement) favoritesMapShell.hidden = true;
    return;
  }
  recordSavedRouteVisit(results);

  if (favorites.length === 0) {
    empty.hidden = false;
    grid.hidden = true;
    favoriteCards.clear();
    grid.replaceChildren();
    setFavoriteCardSelection('');
    renderFavoritesMap(results);
    return;
  }

  empty.hidden = true;
  grid.hidden = false;

  try {
    const bySlug = favoriteLookup(results);
    const nextCards = new Map();
    for (const favorite of favorites) {
      const current = bySlug.get(favorite.slug) ?? null;
      // The store normalizes favorites into new objects on every read.
      const saved = JSON.stringify(favorite);
      const unavailable = isCurrentCallUnavailable(current);
      const baseline = hasFreshSummary ? previousVisit[favorite.slug] : undefined;
      let entry = favoriteCards.get(favorite.slug);
      if (!entry || entry.saved !== saved || entry.current !== current
        || entry.unavailable !== unavailable || entry.baseline !== baseline) {
        const card = renderFavoriteCard(favorite, current, entry?.card);
        entry = { card, current, saved, unavailable, baseline };
      }
      nextCards.set(favorite.slug, entry);
    }
    orderRouteElements(grid, Array.from(nextCards.values(), entry => entry.card));
    favoriteCards = nextCards;
    setFavoriteCardSelection(selectedFavoriteSlug);
  } catch (error) {
    console.error('Failed to render favorites.', error);
    summary.textContent = `${favorites.length === 1 ? '1 saved route' : `${favorites.length} saved routes`} • Current calls did not refresh.`;
  }
  renderFavoritesMap(results);
}

async function loadFavorites() {
  if (loading) return;
  renderFavorites();
  if (storageLoadFailed) return;
  const { requestId, controller } = favoritesRequestGuard.begin();
  loading = true;
  const finishFeedback = readFavorites().length
    ? favoritesLoadingFeedback.start({ refreshing: true })
    : () => {};
  updateSummaryLine(readFavorites());

  try {
    const payload = await getBrowserApiClient().getSummary({
      cache: 'no-store',
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15_000)]),
    });
    if (!favoritesRequestGuard.isCurrent(requestId)) {
      return;
    }

    latestResults = Array.isArray(payload?.rivers) ? payload.rivers : [];
    loadFailed = false;
    hasFreshSummary = payload.snapshotStatus !== 'stale';
    lastFetchedAt = Date.now();
    writeCachedPayload(SUMMARY_CACHE_KEY, payload);
    renderFavorites(latestResults);
  } catch (error) {
    if (isAbortError(error)) {
      return;
    }

    if (!favoritesRequestGuard.isCurrent(requestId)) {
      return;
    }

    hasFreshSummary = false;
    loadFailed = true;
    const cached = readCachedPayload(SUMMARY_CACHE_KEY);
    latestResults = Array.isArray(cached?.payload?.rivers) ? cached.payload.rivers : latestResults;
    lastFetchedAt = cached?.fetchedAt ?? lastFetchedAt;
    renderFavorites(latestResults);
    console.error('Failed to load favorites summary.', error);
  } finally {
    finishFeedback();
    loading = false;
    updateSummaryLine(readFavorites());
    favoritesRequestGuard.finish(controller);
  }
}

if (!(root instanceof HTMLElement)) {
  throw new Error('Missing favorites page root.');
}

bindFavoriteButtons(document, {
  onToggle() {
    renderFavorites(latestResults);
  },
});
subscribeFavorites(() => {
  renderFavorites(latestResults);
});
bindFavoriteNotes();
refreshButton?.addEventListener('click', () => { void loadFavorites(); });
favoritesMapRetry?.addEventListener('click', () => { void renderFavoritesMap(); });
renderFavorites();
loadFavorites();

import { accountSavedRoutes, writeAccountSavedRoutes, savedRoutesSession, savedRoutesScope } from '../lib/web-saved-routes';
export { savedRoutesSession, savedRoutesScope };
const STORAGE_KEY = 'paddletoday:favorites:v1';
const STORAGE_VERSION = 1;
const CHANGE_EVENT = 'paddletoday:favorites-change';

function storage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function normalizeFavoriteEntry(input) {
  const slug = typeof input?.slug === 'string' ? input.slug.trim() : '';
  if (!slug) {
    return null;
  }

  const name = typeof input?.name === 'string' ? input.name.trim() : '';
  const reach = typeof input?.reach === 'string' ? input.reach.trim() : '';
  const state = typeof input?.state === 'string' ? input.state.trim() : '';
  const region = typeof input?.region === 'string' ? input.region.trim() : '';
  const savedAt = typeof input?.savedAt === 'number' && Number.isFinite(input.savedAt)
    ? input.savedAt
    : Date.now();
  const defaultUrl = `/rivers/${encodeURIComponent(slug)}/`;
  const storedUrl = typeof input?.url === 'string' && input.url.trim() ? input.url.trim() : defaultUrl;
  // Old saves may point to a selected hub trip or modal; the slug remains the trip identity.
  const url = /^(?:https:\/\/paddletoday\.com)?\/rivers\/by-river\//.test(storedUrl) ? defaultUrl : storedUrl;

  return {
    slug,
    name,
    reach,
    state,
    region,
    url,
    savedAt,
    ...(typeof input?.notes === 'string' && input.notes.trim() ? { notes: input.notes.trim().slice(0, 2000) } : {}),
  };
}

function parseFavorites(raw) {
  if (raw === null) return [];
  const parsed = JSON.parse(raw);
  const items = Array.isArray(parsed)
    ? parsed
    : parsed?.version === STORAGE_VERSION && Array.isArray(parsed.items)
      ? parsed.items
      : null;
  if (!items) throw new Error('Saved routes could not be read.');

  const favoritesBySlug = new Map();
  for (const item of items) {
    const normalized = normalizeFavoriteEntry(item);
    if (!normalized) throw new Error('Saved routes could not be read.');
    const existing = favoritesBySlug.get(normalized.slug);
    if (!existing || normalized.savedAt >= existing.savedAt) {
      favoritesBySlug.set(normalized.slug, normalized);
    }
  }
  return Array.from(favoritesBySlug.values()).sort((left, right) => right.savedAt - left.savedAt);
}

function readFavoritesForUpdate() {
  const store = storage();
  if (!store) throw new Error('Browser storage is unavailable.');
  return accountSavedRoutes() ?? parseFavorites(store.getItem(STORAGE_KEY));
}

function writeFavorites(items, baseline) {
  const store = storage();
  if (!store) {
    throw new Error('Browser storage is unavailable.');
  }

  const normalized = items
    .map(normalizeFavoriteEntry)
    .filter(Boolean)
    .sort((left, right) => right.savedAt - left.savedAt);

  if (writeAccountSavedRoutes(normalized, baseline)) { emitFavoritesChange(normalized); return normalized; }
  store.setItem(
    STORAGE_KEY,
    JSON.stringify({ version: STORAGE_VERSION, items: normalized })
  );

  emitFavoritesChange(normalized);
  return normalized;
}

function emitFavoritesChange(favorites) {
  if (typeof window === 'undefined') {
    return;
  }

  window.dispatchEvent(
    new CustomEvent(CHANGE_EVENT, {
      detail: {
        favorites,
      },
    })
  );
}

export function readGuestFavorites() {
  const store = storage();
  if (!store) throw new Error('Browser storage is unavailable.');
  return parseFavorites(store.getItem(STORAGE_KEY));
}

export function readFavoritesStatus() {
  try {
    const session = savedRoutesSession();
    return { favorites: readFavoritesForUpdate(), hasError: false, loading: session.mode === 'loading' || (session.mode === 'account' && !session.ready && !session.error), accountError: session.error };
  } catch {
    return { favorites: [], hasError: true };
  }
}

export function readFavorites() {
  return readFavoritesStatus().favorites;
}

export function restoreFavorite(entry) {
  const normalized = normalizeFavoriteEntry(entry);
  if (!normalized) return;
  const favorites = readFavoritesForUpdate();
  if (!favorites.some((item) => item.slug === normalized.slug)) {
    writeFavorites([...favorites, normalized], favorites);
    return true;
  }
  return false;
}

export function updateFavoriteNotes(slug, notes) {
  const favorites = readFavoritesForUpdate();
  const baseline = favorites.map(item => ({ ...item }));
  const favorite = favorites.find((item) => item.slug === slug);
  if (!favorite) throw new Error('This route is no longer saved. Your note has not been saved.');
  if (typeof notes !== 'string' || notes.length > 2000) throw new Error('Keep your note within 2,000 characters.');
  favorite.notes = notes.trim();
  writeFavorites(favorites, baseline);
}

export function favoriteCount() {
  return readFavorites().length;
}

export function hasFavorites() {
  return favoriteCount() > 0;
}

export function isFavorite(slug) {
  const normalizedSlug = typeof slug === 'string' ? slug.trim() : '';
  if (!normalizedSlug) {
    return false;
  }

  return readFavorites().some((item) => item.slug === normalizedSlug);
}

export function toggleFavorite(entry) {
  const normalized = normalizeFavoriteEntry(entry);
  if (!normalized) {
    return false;
  }

  const favorites = readFavoritesForUpdate();
  const baseline = favorites.map(item => ({ ...item }));
  const index = favorites.findIndex((item) => item.slug === normalized.slug);
  if (index >= 0) {
    favorites.splice(index, 1);
    writeFavorites(favorites, baseline);
    return false;
  }

  favorites.unshift(normalized);
  writeFavorites(favorites, baseline);
  return true;
}

export function subscribeFavorites(listener) {
  if (typeof window === 'undefined' || typeof listener !== 'function') {
    return () => {};
  }

  const handleCustomEvent = () => {
    listener(readFavorites());
  };
  const handleStorage = (event) => {
    if (event.key === STORAGE_KEY || event.key === null) {
      listener(readFavorites());
    }
  };

  window.addEventListener(CHANGE_EVENT, handleCustomEvent);
  window.addEventListener('storage', handleStorage);

  return () => {
    window.removeEventListener(CHANGE_EVENT, handleCustomEvent);
    window.removeEventListener('storage', handleStorage);
  };
}

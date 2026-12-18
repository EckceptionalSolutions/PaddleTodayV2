import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, Platform } from 'react-native';
import * as Location from 'expo-location';
import { createContext, createElement, useCallback, useContext, useEffect, useMemo, useRef, useState, type PropsWithChildren } from 'react';
import { needsDeviceFix, hasValidLocationCoordinates, type StoredLocation } from '../lib/location';
import { createLocationRequest } from '../lib/location-request';
import { locationCandidates } from '../lib/location-candidates';
import { createLocationPersistence } from '../lib/location-persistence';
import { isRecord, parseJson } from '../lib/storage';

const STORAGE_KEY = 'paddletoday:user-location';

export type LocationStatus = 'loading' | 'ready' | 'idle' | 'requesting' | 'denied' | 'error';

export interface LocationRequestResult {
  location: StoredLocation | null;
  permission: 'granted' | 'denied' | 'error';
  canAskAgain: boolean;
}

interface StoredLocationContextValue {
  location: StoredLocation | null;
  status: LocationStatus;
  requestLocation: (mode?: 'use' | 'preview' | 'refresh') => Promise<LocationRequestResult>;
  useDeviceFix: (fix: StoredLocation) => void;
  searchLocations: (query: string) => Promise<StoredLocation[]>;
  selectPlanningLocation: (location: StoredLocation) => boolean;
  clearLocation: () => Promise<void>;
  cancelLocationRequest: () => void;
  storageState: { saving: boolean; error: boolean };
  retryLocationSave: () => Promise<void>;
}

const StoredLocationContext = createContext<StoredLocationContextValue | null>(null);

export function StoredLocationProvider({ children }: PropsWithChildren) {
  const [location, setLocation] = useState<StoredLocation | null>(null);
  const locationRef = useRef<StoredLocation | null>(null);
  const [status, setStatus] = useState<LocationStatus>('loading');
  const activeRequest = useRef<ReturnType<typeof createLocationRequest> | null>(null);
  const revision = useRef(0);
  const deviceRequest = useRef<Promise<LocationRequestResult> | null>(null);
  const [storageState, setStorageState] = useState({ saving: false, error: false });
  const persistLocation = useMemo(() => createLocationPersistence(AsyncStorage, setStorageState), []);
  const retryLocationSave = useCallback(() => persistLocation(locationRef.current), [persistLocation]);

  const hydrateLocation = useCallback(async () => {
    const initialRevision = revision.current;
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      if (revision.current !== initialRevision) return;
      const parsed = parseJson(raw);
      if (isStoredLocation(parsed)) {
        locationRef.current = parsed;
        setLocation(parsed);
        setStatus('ready');
        return;
      }
    } catch {
      // Ignore corrupt local state and fall through to idle.
    }

    if (revision.current === initialRevision) setStatus('idle');
  }, []);

  useEffect(() => {
    void hydrateLocation();
    return () => {
      revision.current += 1;
      activeRequest.current?.cancel();
      deviceRequest.current = null;
      activeRequest.current = null;
    };
  }, [hydrateLocation]);

  const beginRequest = useCallback(() => {
    activeRequest.current?.cancel();
    deviceRequest.current = null;
    revision.current += 1;
    const request = createLocationRequest();
    activeRequest.current = request;
    setStatus('requesting');
    return request;
  }, []);

  const cancelLocationRequest = useCallback(() => {
    if (!activeRequest.current) return;
    activeRequest.current?.cancel();
    deviceRequest.current = null;
    activeRequest.current = null;
    revision.current += 1;
    setStatus(locationRef.current ? 'ready' : 'idle');
  }, []);

  const useDeviceFix = useCallback((fix: StoredLocation) => {
    if (fix.source !== 'device' || !hasValidLocationCoordinates(fix)) return;
    cancelLocationRequest();
    locationRef.current = fix;
    setLocation(fix);
    setStatus('ready');
    const fixRevision = revision.current;
    void persistLocation(fix);
    void reverseGeocodeLabel(fix.latitude, fix.longitude).then(label => {
      if (revision.current !== fixRevision || label === fix.label) return;
      const named = { ...fix, label };
      locationRef.current = named;
      setLocation(named);
      return persistLocation(named);
    });
  }, [cancelLocationRequest, persistLocation]);

  const readDevice = useCallback(async (mode: 'use' | 'preview' | 'refresh'): Promise<LocationRequestResult> => {
    const request = beginRequest();

    try {
      const permission = await request.run(mode === 'refresh' ? Location.getForegroundPermissionsAsync() : Location.requestForegroundPermissionsAsync());
      if (activeRequest.current !== request) return { location: null, permission: 'error', canAskAgain: true };
      if (permission.status !== 'granted') {
        setStatus('denied');
        return {
          location: null,
          permission: 'denied',
          canAskAgain: permission.canAskAgain,
        };
      }

      const reading = await request.run(Location.getCurrentPositionAsync({
        accuracy: mode === 'refresh' ? Location.Accuracy.Balanced : Location.Accuracy.High,
        mayShowUserSettingsDialog: mode !== 'refresh',
        ...(Platform.OS === 'web' ? { maximumAge: 0 } : {}), // Expo web otherwise permits an arbitrarily old fix.
      }));
      if (!hasValidLocationCoordinates(reading.coords)) throw new Error('Invalid device coordinates');

      if (activeRequest.current !== request) return { location: null, permission: 'error', canAskAgain: true };
      const nextLocation: StoredLocation = {
        latitude: reading.coords.latitude,
        longitude: reading.coords.longitude,
        label: 'Current location',
        source: 'device',
        fixedAt: reading.timestamp || Date.now(),
        approximate: permission.android?.accuracy === 'coarse'
          || (reading.coords.accuracy ?? Infinity) > 1000,
      };

      if (needsDeviceFix(nextLocation)) throw new Error('Device returned an old location');
      if (mode === 'preview') setStatus(locationRef.current ? 'ready' : 'idle');
      else useDeviceFix(nextLocation);
      return {
        location: nextLocation,
        permission: 'granted',
        canAskAgain: permission.canAskAgain,
      };
    } catch {
      if (activeRequest.current === request) setStatus('error');
      return {
        location: null,
        permission: 'error',
        canAskAgain: true,
      };
    } finally {
      request.finish();
      if (activeRequest.current === request) activeRequest.current = null;
    }
  }, [beginRequest, useDeviceFix]);

  const requestLocation = useCallback<StoredLocationContextValue['requestLocation']>((mode = 'use') => {
    if (deviceRequest.current) return deviceRequest.current;
    const pending = readDevice(mode);
    deviceRequest.current = pending;
    void pending.finally(() => {
      if (deviceRequest.current === pending) deviceRequest.current = null;
    });
    return pending;
  }, [readDevice]);

  useEffect(() => {
    function refreshIfNeeded() {
      if (!activeRequest.current && needsDeviceFix(locationRef.current) && AppState.currentState === 'active') {
        void requestLocation('refresh');
      }
    }
    refreshIfNeeded();
    const listener = AppState.addEventListener('change', state => {
      if (state === 'active') refreshIfNeeded();
    });
    return () => listener.remove();
  }, [location, requestLocation]);

  const searchLocations = useCallback(async (query: string): Promise<StoredLocation[]> => {
    const cleanQuery = query.trim();
    if (!cleanQuery) return [];
    const request = beginRequest();
    try {
      const remoteResults = await request.run(geocodeWithOpenMeteo(cleanQuery, request.signal));
      if (activeRequest.current !== request) return [];
      if (remoteResults.length) {
        setStatus(locationRef.current ? 'ready' : 'idle');
        return remoteResults;
      }
      const [result] = await request.run(Location.geocodeAsync(cleanQuery));
      if (activeRequest.current !== request) return [];
      if (!hasValidLocationCoordinates(result)) {
        setStatus(locationRef.current ? 'ready' : 'idle');
        return [];
      }
      const label = await request.run(reverseGeocodeLabel(result.latitude, result.longitude));
      if (activeRequest.current !== request) return [];
      setStatus(locationRef.current ? 'ready' : 'idle');
      return [{ latitude: result.latitude, longitude: result.longitude,
        label: label === 'Current location' ? cleanQuery : label, source: 'search' }];
    } catch {
      if (activeRequest.current === request) setStatus(locationRef.current ? 'ready' : 'error');
      return [];
    } finally {
      request.finish();
      if (activeRequest.current === request) activeRequest.current = null;
    }
  }, [beginRequest]);

  const selectPlanningLocation = useCallback((candidate: StoredLocation) => {
    if (!isStoredLocation(candidate)) return false;
    activeRequest.current?.cancel();
    deviceRequest.current = null;
    activeRequest.current = null;
    revision.current += 1;
    const next = { ...candidate, source: 'search' as const };
    locationRef.current = next;
    setLocation(next);
    setStatus('ready');
    // Close the picker in the same event as the location change. A new
    // route query can unmount it before the storage write completes.
    void persistLocation(next);
    return true;
  }, [persistLocation]);

  const clearLocation = useCallback(async () => {
    activeRequest.current?.cancel();
    deviceRequest.current = null;
    activeRequest.current = null;
    revision.current += 1;
    locationRef.current = null;
    setLocation(null);
    setStatus('idle');
    await persistLocation(null);
  }, [persistLocation]);

  const value = useMemo(
    () => ({ location, status, requestLocation, useDeviceFix, searchLocations, selectPlanningLocation, clearLocation, cancelLocationRequest, storageState, retryLocationSave }),
    [location, status, requestLocation, useDeviceFix, searchLocations, selectPlanningLocation, clearLocation, cancelLocationRequest, storageState, retryLocationSave]
  );

  return createElement(StoredLocationContext.Provider, { value }, children);
}

async function geocodeWithOpenMeteo(query: string, signal: AbortSignal): Promise<StoredLocation[]> {
  const response = await fetch(
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=10&language=en&format=json&countryCode=US`,
    { headers: { accept: 'application/json' }, signal }
  );
  if (!response.ok) return [];
  return locationCandidates(await response.json());
}

export function useStoredLocation() {
  const context = useContext(StoredLocationContext);
  if (!context) {
    throw new Error('useStoredLocation must be used within StoredLocationProvider');
  }

  return context;
}

async function reverseGeocodeLabel(latitude: number, longitude: number) {
  const lookup = createLocationRequest(4_000);
  try {
    const [place] = await lookup.run(Location.reverseGeocodeAsync({ latitude, longitude }));
    const city = place?.city || place?.subregion || place?.district || place?.name;
    const region = place?.region || place?.country;
    if (city && region) {
      return `${city}, ${region}`;
    }
    if (city) {
      return city;
    }
  } catch {
    // Fall back to a simple label below.
  } finally {
    lookup.finish();
  }

  return 'Current location';
}

function isStoredLocation(value: unknown): value is StoredLocation {
  return (
    isRecord(value) &&
    typeof value.label === 'string' &&
    hasValidLocationCoordinates(value)
  );
}

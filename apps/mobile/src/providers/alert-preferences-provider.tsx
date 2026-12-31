import AsyncStorage from '@react-native-async-storage/async-storage';
import type { PropsWithChildren } from 'react';
import { createContext, useContext, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { createAlertPreferenceStore, type AlertPreferenceState, type SavedRouteAlertRecord } from '../lib/alert-preference-store';
import { indexRouteAlerts } from '../lib/route-alert-index';
export type { SavedRouteAlertRecord } from '../lib/alert-preference-store';

interface AlertPreferencesContextValue extends AlertPreferenceState {
  setEmail: (value: string) => Promise<void>;
  removeRouteAlert: (alert: SavedRouteAlertRecord) => Promise<void>;
  recordRouteAlert: (alert: Omit<SavedRouteAlertRecord, 'updatedAt'>) => Promise<void>;
  alertForRiver: (riverSlug: string) => SavedRouteAlertRecord | undefined;
  alertsBySlug: ReadonlyMap<string, SavedRouteAlertRecord[]>;
  retryStorage: () => Promise<void>;
}
const AlertPreferencesContext = createContext<AlertPreferencesContextValue | null>(null);

export function AlertPreferencesProvider({ children }: PropsWithChildren) {
  const [store] = useState(() => createAlertPreferenceStore(AsyncStorage));
  const state = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  useEffect(() => { void store.load(); }, [store]);
  const alertsBySlug = useMemo(() => indexRouteAlerts(state.routeAlerts), [state.routeAlerts]);
  const value = useMemo<AlertPreferencesContextValue>(() => ({ ...state,
    setEmail: store.setEmail, recordRouteAlert: store.recordRouteAlert, removeRouteAlert: store.removeRouteAlert, retryStorage: store.retry,
    alertsBySlug,
    alertForRiver: riverSlug => alertsBySlug.get(riverSlug)?.[0],
  }), [state, store, alertsBySlug]);
  return <AlertPreferencesContext.Provider value={value}>{children}</AlertPreferencesContext.Provider>;
}

export function useAlertPreferences() {
  const context = useContext(AlertPreferencesContext);
  if (!context) throw new Error('useAlertPreferences must be used within AlertPreferencesProvider.');
  return context;
}

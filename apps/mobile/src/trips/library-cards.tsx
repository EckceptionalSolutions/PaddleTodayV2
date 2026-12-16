import { type ComponentProps } from 'react';
import { Pressable, Text, View } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { type Trip, type PaddleLogInput } from '@paddletoday/api-contract';
import { tripSession } from '../lib/trip-session';
import { AppButton } from '../components/app-button';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';
import { PaddleTrackDiagram } from '../components/paddle-track-diagram';
import { PaddleStats } from '../components/paddle-stats';
import { PrivatePaddlePhoto as PrivatePhoto } from '../components/private-paddle-photo';
import { readableTripDate } from '../components/trip-overview';
import { createStyles } from './styles';

export function TripsHero({ compact, showTitle = true, lastSync, pendingCount }: { compact: boolean; showTitle?: boolean; lastSync?: string | number | null; pendingCount: number }) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const syncLabel = pendingCount
    ? `${pendingCount} saved change${pendingCount === 1 ? '' : 's'} waiting to sync`
    : lastSync
      ? `Synced ${new Date(lastSync).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`
      : null;
  if (!syncLabel) return showTitle ? <Text accessibilityRole="header" style={[styles.heroTitle, compact && styles.heroCompactTitle]}>My trips</Text> : null;

  return <View style={[styles.hero, compact && styles.heroCompact]}>
    <View style={styles.heroHeading}>{showTitle ? <Text accessibilityRole="header" style={[styles.heroTitle, compact && styles.heroCompactTitle]}>My trips</Text> : null}
    <View style={styles.heroSync}>
      <MaterialCommunityIcons name={pendingCount ? 'cloud-sync-outline' : 'cloud-check-outline'} size={15} color={colors.textMuted} />
      <Text style={styles.heroSyncText}>{syncLabel}</Text>
    </View></View>
  </View>;
}

export function TripTabs({ tab, upcomingCount, pastCount, onSelect }: {
  tab: 'upcoming' | 'past';
  upcomingCount: number;
  pastCount: number;
  onSelect: (next: 'upcoming' | 'past') => void;
}) {
  const styles = useThemedStyles(createStyles);
  return <View style={styles.segmentedTabs}>
    {([
      { id: 'upcoming', label: 'Plans', count: upcomingCount },
      { id: 'past', label: 'History', count: pastCount },
    ] as const).map(item => {
      const active = tab === item.id;
      return <Pressable
        key={item.id}
        accessibilityRole="button"
        accessibilityState={{ selected: active }}
        onPress={() => onSelect(item.id)}
        style={[styles.segmentButton, active && styles.segmentButtonActive]}
      >
        <Text style={[styles.segmentLabel, active && styles.segmentLabelActive]}>{item.label}</Text>
        <Text style={[styles.segmentCount, active && styles.segmentCountActive]}>{item.count}</Text>
      </Pressable>;
    })}
  </View>;
}

export function UpcomingTripCard({ trip, unread, onOpen }: { trip: Trip; unread: boolean; onOpen: () => void }) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  return <View style={styles.tripCard}>
    <View style={styles.cardTopline}>
      <MetaPill icon="calendar-month-outline" label={`${readableTripDate(trip.date)}${trip.launch ? ` · ${trip.launch}` : ''}`} />
      {unread ? <View style={styles.updatedPill}><Text style={styles.updatedText}>New update</Text></View> : null}
    </View>
    <Text style={styles.tripCardTitle}>{trip.title}</Text>
    {trip.title !== trip.route.name ? <Text style={styles.tripRiverName}>{trip.route.name}</Text> : null}
    <View style={styles.routeLine}>
      <MaterialCommunityIcons name="map-marker-path" size={17} color={colors.accentDeep} />
      <Text style={styles.routeLineText}>{trip.route.putInName || 'Put-in to be decided'} <Text style={styles.routeArrow}>→</Text> {trip.route.takeOutName || 'Take-out to be decided'}</Text>
    </View>
    <View style={styles.tripCardFooter}>
      <View style={styles.memberMeta}>
        <MaterialCommunityIcons name="account-group-outline" size={17} color={colors.textMuted} />
        <Text style={styles.memberMetaText}>{trip.members.length} {trip.members.length === 1 ? 'paddler' : 'paddlers'}</Text>
      </View>
      <AppButton label="Open trip" icon="arrow-right" onPress={onOpen} style={styles.tripCardButton} />
    </View>
  </View>;
}

export function PastTripCard({ trip, onOpen, onLog }: { trip: Trip; onOpen: () => void; onLog: () => void }) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const status = trip.status === 'cancelled' ? 'Cancelled' : 'Completed';
  return <View style={styles.tripCard}>
    <View style={styles.cardTopline}>
      <MetaPill icon="check-circle-outline" label={status} />
      {trip.date ? <Text style={styles.pastDate}>{readableTripDate(trip.date)}</Text> : null}
    </View>
    <Text style={styles.tripCardTitle}>{trip.title}</Text>
    {trip.title !== trip.route.name ? <Text style={styles.tripRiverName}>{trip.route.name}</Text> : null}
    <View style={styles.routeLine}>
      <MaterialCommunityIcons name="map-marker-path" size={17} color={colors.accentDeep} />
      <Text style={styles.routeLineText}>{trip.route.putInName || 'Put-in to be decided'} <Text style={styles.routeArrow}>→</Text> {trip.route.takeOutName || 'Take-out to be decided'}</Text>
    </View>
    <View style={styles.tripCardFooter}>
      <AppButton label="Open plan" icon="arrow-right" variant="secondary" onPress={onOpen} style={styles.tripCardButton} />
      <AppButton label="Add recap" icon="notebook-plus-outline" onPress={onLog} style={styles.tripCardButton} />
    </View>
  </View>;
}

export function PaddleLogCard({ log, repo, onOpen, onPlanAgain }: { log: PaddleLogInput & { id: string; photos: { id: string }[] }; repo: NonNullable<ReturnType<typeof tripSession>>; onOpen: () => void; onPlanAgain: () => void }) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  return <View style={styles.tripCard}>
    <View style={styles.cardTopline}>
      <MetaPill icon="notebook-outline" label={readableTripDate(log.date)} />
      {log.paddleAgain === 'yes' ? <View style={styles.updatedPill}><Text style={styles.updatedText}>Would paddle again</Text></View> : null}
    </View>
    <Text style={styles.tripCardTitle}>{log.route.name || 'Paddle log'}</Text>
    {log.photos[0] ? <PrivatePhoto repo={repo} logId={log.id} id={log.photos[0].id} height={132} thumbnail /> : log.track ? <PaddleTrackDiagram track={log.track} height={132} /> : null}
    {log.notes ? <Text numberOfLines={3} style={styles.logPreview}>{log.notes}</Text> : <Text style={styles.logPreviewMuted}>Add a note or photos to remember this day.</Text>}
    {log.track ? <PaddleStats distanceMeters={log.track.distanceMeters} elapsedSeconds={log.track.elapsedSeconds} /> : null}
    <View style={styles.recapPrivacy}><MaterialCommunityIcons name="lock-outline" size={14} color={colors.textMuted} /><Text style={styles.logPreviewMuted}>Private recap{log.photos?.length ? ` · ${log.photos.length} ${log.photos.length === 1 ? 'photo' : 'photos'}` : ''}</Text></View>
    <View style={styles.tripCardFooter}>
      <AppButton label="View recap" icon="arrow-right" onPress={onOpen} style={styles.tripCardButton} />
      <AppButton label="Plan again" icon="replay" variant="secondary" onPress={onPlanAgain} style={styles.tripCardButton} />
    </View>
  </View>;
}

function MetaPill({ icon, label }: { icon: ComponentProps<typeof MaterialCommunityIcons>['name']; label: string }) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  return <View style={styles.metaPill}>
    <MaterialCommunityIcons name={icon} size={15} color={colors.accentDeep} />
    <Text style={styles.metaPillText}>{label}</Text>
  </View>;
}

export function TripsEmptyState({ icon, title, body, actionLabel, onAction }: {
  icon: ComponentProps<typeof MaterialCommunityIcons>['name'];
  title: string;
  body: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  return <View style={styles.emptyCard}>
    <View style={styles.emptyIcon}><MaterialCommunityIcons name={icon} size={28} color={colors.accentDeep} /></View>
    <Text style={styles.emptyTitle}>{title}</Text>
    <Text style={styles.emptyCopy}>{body}</Text>
    {actionLabel && onAction ? <AppButton label={actionLabel} icon="arrow-right" onPress={onAction} style={styles.emptyAction} /> : null}
  </View>;
}

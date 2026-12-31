import { type ComponentProps } from 'react';
import { Pressable, Text, View } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { type Trip, type PaddleLog } from '@paddletoday/api-contract';
import { type journalTotals, tripRowTitle } from '../lib/trip-library-rows';
import { tripSession } from '../lib/trip-session';
import { AppButton } from '../components/app-button';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';
import { PaddleTrackDiagram } from '../components/paddle-track-diagram';
import { paddleStats } from '../components/paddle-stats';
import { PrivatePaddlePhoto as PrivatePhoto } from '../components/private-paddle-photo';
import { readableTripDate } from '../components/trip-overview';
import { createStyles } from './styles';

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

function DateTile({ date }: { date: string }) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const value = new Date(date + 'T12:00:00');
  return <View style={styles.tile}>
    {Number.isNaN(value.getTime())
      ? <MaterialCommunityIcons name="calendar-question" size={24} color={colors.accentDeep} />
      : <>
        <Text style={styles.month}>{value.toLocaleDateString(undefined, { month: 'short' })}</Text>
        <Text style={styles.day}>{value.getDate()}</Text>
      </>}
  </View>;
}

export function TripRow({ trip, update, onOpen, onLog }: {
  trip: Trip; update?: string; onOpen: () => void; onLog?: () => void;
}) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const status = trip.status === 'planned' ? null : trip.status === 'cancelled' ? 'Cancelled' : 'Completed';
  const details = [status, trip.date ? trip.date.slice(0, 4) : 'Date undecided', trip.launch,
    trip.members.length + (trip.members.length === 1 ? ' paddler' : ' paddlers')].filter(Boolean).join(' · ');
  const { title, subtitle } = tripRowTitle(trip);
  return <View style={styles.tripCard}>
    <Pressable accessibilityRole="button" onPress={onOpen} style={styles.entry}
      accessibilityLabel={['Open trip', title, subtitle, readableTripDate(trip.date), trip.launch, status, update].filter(Boolean).join(', ')}>
      <DateTile date={trip.date} />
      <View style={styles.entryCopy}>
        <View style={styles.cardTopline}>
          <Text style={styles.entryName}>{title}</Text>
          {update && <View style={styles.updatedPill}><Text style={styles.updatedText}>{update}</Text></View>}
        </View>
        {!!subtitle && <Text style={styles.logPreviewMuted}>{subtitle}</Text>}
        <Text style={styles.meta}>{details}</Text>
      </View>
      <MaterialCommunityIcons name="chevron-right" size={20} color={colors.accentDeep} />
    </Pressable>
    {onLog && <Pressable accessibilityRole="button" accessibilityLabel={'Add recap for ' + trip.title}
      onPress={onLog} style={styles.addRecap}><Text style={styles.linkText}>Add recap</Text></Pressable>}
  </View>;
}

export function JournalSummary({ totals }: { totals: ReturnType<typeof journalTotals> }) {
  const styles = useThemedStyles(createStyles);
  const { paddles, tracked, meters, seconds } = totals;
  const stats = paddleStats(meters, seconds);
  const miles = !tracked ? '—' : meters > 0 && stats.miles < 0.05 ? '<0.1' : stats.miles.toFixed(1);
  const time = !tracked ? '—' : stats.hours ? `${stats.hours}h ${stats.minutes}m`
    : stats.minutes ? `${stats.minutes} min` : `${stats.seconds} sec`;
  return <View style={styles.totals} accessible
    accessibilityLabel={`All time, ${paddles} paddles. ` + (tracked ? `${miles} miles and ${stats.duration} recorded by GPS` : 'No GPS recordings')}>
    {[[String(paddles), paddles === 1 ? 'Paddle' : 'Paddles'], [miles, 'GPS miles'], [time, 'GPS time']].map(([value, label]) =>
      <View key={label} style={styles.total}>
        <Text style={styles.totalValue}>{value}</Text>
        <Text style={styles.totalLabel}>{label}</Text>
      </View>)}
  </View>;
}

export function PaddleLogCard({ log, repo, onOpen }: {
  log: PaddleLog; repo: NonNullable<ReturnType<typeof tripSession>>; onOpen: () => void;
}) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const stats = log.track && paddleStats(log.track.distanceMeters, log.track.elapsedSeconds);
  const distance = stats && (stats.miles > 0 && stats.miles < 0.05 ? '<0.1 mi' : stats.miles.toFixed(1) + ' mi');
  const photo = log.photos[0];
  const name = log.route.name || 'Paddle log';
  const summary = [readableTripDate(log.date), stats?.duration, distance,
    photo && log.photos.length + (log.photos.length === 1 ? ' photo' : ' photos')].filter(Boolean).join(' · ');
  return <Pressable accessibilityRole="button" style={[styles.tripCard, styles.entry]} onPress={onOpen}
    accessibilityLabel={'View recap, ' + name + ', ' + summary}>
    <View style={styles.tile}>
      {photo ? <PrivatePhoto repo={repo} logId={log.id} id={photo.id} height={52} thumbnail />
        : log.track ? <PaddleTrackDiagram track={log.track} height={52} thumbnail />
        : <MaterialCommunityIcons name="notebook-outline" size={23} color={colors.accentDeep} />}
    </View>
    <View style={styles.entryCopy}>
      <Text style={styles.entryName}>{name}</Text>
      <Text style={styles.meta}>{summary}</Text>
    </View>
    <MaterialCommunityIcons name="chevron-right" size={20} color={colors.accentDeep} />
  </Pressable>;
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

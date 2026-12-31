import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { tripSession } from '../lib/trip-session';
import { AppButton } from '../components/app-button';
import { SectionCard } from '../components/section-card';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';
import { PaddleTrackMap } from '../components/paddle-track-map';
import { PaddleStats } from '../components/paddle-stats';
import { PrivatePaddlePhoto as PrivatePhoto } from '../components/private-paddle-photo';
import { tripRowTitle } from '../lib/trip-library-rows';
import { tripDay, tripClock } from '../lib/trip-presentation';
import { LandingPair } from '../components/trip-overview';
import { createStyles } from './styles';

type Repository = NonNullable<ReturnType<typeof tripSession>>;

type Log = ReturnType<Repository['getSnapshot']>['logs'][string];

function JournalPhotos({ repo, entry }: { repo: Repository; entry: Log }) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const [selected, setSelected] = useState(0);
  const count = entry.photos.length;
  const index = Math.min(count - 1, selected);
  const photo = entry.photos[index];
  if (!photo) return null;
  return <View style={styles.photoItem}>
    <PrivatePhoto key={photo.id} repo={repo} logId={entry.id} id={photo.id} height={216} />
    {!!photo.caption && <Text style={styles.hint}>{photo.caption}</Text>}
    {count > 1 && <View style={styles.photoNav}>
      <Pressable accessibilityRole="button" accessibilityLabel="Previous photo" style={styles.photoArrow}
        onPress={() => setSelected((index + count - 1) % count)}>
        <MaterialCommunityIcons name="chevron-left" size={24} color={colors.accentDeep} />
      </Pressable>
      <Text accessibilityLiveRegion="polite" style={styles.linkText}>Photo {index + 1} of {count}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Next photo" style={styles.photoArrow}
        onPress={() => setSelected((index + 1) % count)}>
        <MaterialCommunityIcons name="chevron-right" size={24} color={colors.accentDeep} />
      </Pressable>
    </View>}
  </View>;
}

export function PaddleRecap({ repo, savedLog, busy, editRecap, onAddPhotos }: {
  repo: Repository;
  savedLog: Log;
  busy: boolean;
  editRecap: () => void;
  onAddPhotos: () => void;
}) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const { route, track, paddleAgain, notes, photos } = savedLog;
  const { title, subtitle } = tripRowTitle({ title: route.name, route });
  const time = tripClock(savedLog.date, savedLog.time, savedLog.timeZone);
  return <>
    <View style={styles.journalEntry}>
      <View style={styles.cardTopline}>
        <View style={styles.recapPrivacy}>
          <MaterialCommunityIcons name="lock-outline" size={15} color={colors.accentDeep} />
          <Text style={styles.pastLabel}>Private</Text>
        </View>
        <Text style={styles.meta}>{[tripDay(savedLog.date), time].filter(Boolean).join(' · ')}</Text>
      </View>
      <View style={styles.journalHeading}>
        <Text accessibilityRole="header" style={styles.journalName}>{title}</Text>
        {!!subtitle && <Text style={styles.hint}>{subtitle}</Text>}
      </View>
      {!!photos.length && <JournalPhotos key={savedLog.id} entry={savedLog} repo={repo} />}
      {track && !photos.length ? <PaddleTrackMap track={track} height={205} /> : null}
      {track && <PaddleStats distanceMeters={track.distanceMeters} elapsedSeconds={track.elapsedSeconds} />}
      {(!track || !photos.length) && <LandingPair route={route} />}
      {!!notes.trim() && <Text selectable style={styles.journalNote}>{notes}</Text>}
      {!!paddleAgain && <Text style={styles.hint}>Paddle again? {paddleAgain === 'yes' ? 'Yes' : paddleAgain === 'no' ? 'No' : 'Unsure'}</Text>}
      <View style={styles.primaryActions}>
        <AppButton label={notes.trim() ? 'Edit notes' : 'Add a note'} icon="pencil-outline" variant="secondary" onPress={editRecap} disabled={busy} style={styles.primaryAction} />
        <AppButton label="Add photos" icon="camera-outline" onPress={onAddPhotos} disabled={busy} style={styles.primaryAction} />
      </View>
    </View>
    {track && photos.length > 0 && <View style={styles.journalEntry}>
      <Text accessibilityRole="header" style={styles.planHeading}>Recorded route</Text>
      <PaddleTrackMap track={track} height={205} />
      <LandingPair route={route} />
    </View>}
    {savedLog.water.length ? <SectionCard title="Water observations">{savedLog.water.map((water, index) => <View key={index} style={styles.section}>
      <Text style={styles.body}>{[water.gaugeName, [water.value, water.unit].filter(Boolean).join(' ')].filter(Boolean).join(' · ')}</Text>
      {water.measuredAt ? <Text style={styles.hint}>Measured {water.measuredAt}</Text> : null}
      {water.source ? <Text style={styles.hint}>Source · {water.source}</Text> : null}{water.note ? <Text style={styles.body}>{water.note}</Text> : null}
    </View>)}</SectionCard> : null}
  </>;
}

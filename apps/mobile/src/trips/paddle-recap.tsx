import { Text, View } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { tripSession } from '../lib/trip-session';
import { AppButton } from '../components/app-button';
import { SectionCard } from '../components/section-card';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';
import { PaddleTrackMap } from '../components/paddle-track-map';
import { PaddleStats } from '../components/paddle-stats';
import { PrivatePaddlePhoto as PrivatePhoto } from '../components/private-paddle-photo';
import { TripFact, readableTripDate } from '../components/trip-overview';
import { createStyles } from './styles';

type Repository = NonNullable<ReturnType<typeof tripSession>>;

export function PaddleRecap({ repo, savedLog, busy, editRecap, onAddPhotos }: {
  repo: Repository;
  savedLog: ReturnType<Repository['getSnapshot']>['logs'][string];
  busy: boolean;
  editRecap: () => void;
  onAddPhotos: () => void;
}) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  return <>
    <SectionCard title={savedLog.route.name} subtitle={`${readableTripDate(savedLog.date)}${savedLog.time ? ` · ${savedLog.time}` : ''} · ${savedLog.timeZone}`}>
      <View style={styles.recapPrivacy}><MaterialCommunityIcons name="lock-outline" size={15} color={colors.accentDeep} /><Text style={styles.hint}>Your private paddle journal</Text></View>
      {savedLog.track ? <><PaddleTrackMap track={savedLog.track} /><PaddleStats distanceMeters={savedLog.track.distanceMeters} elapsedSeconds={savedLog.track.elapsedSeconds} /></> : savedLog.photos[0] ? <><PrivatePhoto repo={repo} logId={savedLog.id} id={savedLog.photos[0].id} />{savedLog.photos[0].caption ? <Text style={styles.hint}>{savedLog.photos[0].caption}</Text> : null}</> : null}
      <Text style={styles.body}>{savedLog.route.putInName || 'Put-in not set'} → {savedLog.route.takeOutName || 'Take-out not set'}</Text>
      <View style={styles.primaryActions}>
        <AppButton label={savedLog.notes ? 'Edit notes' : 'Add a note'} icon="pencil-outline" variant="secondary" onPress={editRecap} disabled={busy} style={styles.primaryAction} />
        <AppButton label="Add photos" icon="camera-outline" onPress={onAddPhotos} disabled={busy} style={styles.primaryAction} />
      </View>
      <Text style={styles.hint}>Your paddle is saved. Notes and photos are optional.</Text>
    </SectionCard>
    <SectionCard title="Notes">
      <Text style={styles.body}>{savedLog.notes || 'No notes yet. Add a few details to remember this day.'}</Text>
      {savedLog.paddleAgain ? <TripFact label="WOULD PADDLE AGAIN" value={savedLog.paddleAgain === 'yes' ? 'Yes' : savedLog.paddleAgain === 'no' ? 'No' : 'Unsure'} /> : null}
    </SectionCard>
    {savedLog.track || savedLog.photos.length !== 1 ? <SectionCard title="Photos" subtitle="Private to your account">
      {savedLog.photos.slice(savedLog.track ? 0 : 1).map(photo => <View key={photo.id} style={styles.photoItem}><PrivatePhoto repo={repo} logId={savedLog.id} id={photo.id} />{photo.caption ? <Text style={styles.hint}>{photo.caption}</Text> : null}</View>)}
      {!savedLog.photos.length ? <Text style={styles.hint}>Keep a few moments from the water here.</Text> : null}
      <AppButton disabled={busy} label="Add photos" variant="secondary" onPress={onAddPhotos} />
    </SectionCard> : null}
    {savedLog.water.length ? <SectionCard title="Water observations">{savedLog.water.map((water, index) => <View key={index} style={styles.section}>
      <Text style={styles.body}>{[water.gaugeName, [water.value, water.unit].filter(Boolean).join(' ')].filter(Boolean).join(' · ')}</Text>
      {water.measuredAt ? <Text style={styles.hint}>Measured: {water.measuredAt}</Text> : null}
      {water.source ? <Text style={styles.hint}>Source: {water.source}</Text> : null}{water.note ? <Text style={styles.body}>{water.note}</Text> : null}
    </View>)}</SectionCard> : null}
  </>;
}

import { Text } from 'react-native';
import { AppButton } from '../components/app-button';
import { SectionCard } from '../components/section-card';
import { useThemedStyles } from '../theme/theme-provider';
import { createStyles } from './styles';

export function SharingCard({ organizer, busy, shareLink, onShare, onRevoke }: {
  organizer: boolean;
  busy: boolean;
  shareLink: string;
  onShare: (purpose: 'invite' | 'view') => void;
  onRevoke: (purpose: 'invite' | 'view') => void;
}) {
  const styles = useThemedStyles(createStyles);
  return <SectionCard title="Share the plan">
    <Text style={styles.body}>Invite people to join the crew, or send a view of the route and schedule.</Text>
    {organizer ? <>
      <AppButton disabled={busy} label="Invite paddlers" onPress={() => onShare('invite')} />
      <Text style={styles.hint}>Invitation links let anyone with the link join and edit the plan for seven days.</Text>
      <AppButton disabled={busy} label="Share view-only link" variant="secondary" onPress={() => onShare('view')} />
      <Text style={styles.hint}>View links last 30 days and show the route, times, and itinerary. Crew, shuttle, group notes, and private recaps are excluded.</Text>
      {shareLink ? <Text selectable style={styles.hint}>{shareLink}</Text> : null}
      <Text style={styles.heading}>Link access</Text>
      <AppButton disabled={busy} label="Revoke invitation links" variant="secondary" onPress={() => onRevoke('invite')} />
      <AppButton disabled={busy} label="Revoke view links" variant="secondary" onPress={() => onRevoke('view')} />
    </> : <Text style={styles.hint}>Ask the organizer to share an invitation.</Text>}
  </SectionCard>;
}

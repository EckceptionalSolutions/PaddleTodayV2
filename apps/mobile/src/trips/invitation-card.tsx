import { Text } from 'react-native';
import { router } from 'expo-router';
import { isTripRoute, type TripRoute } from '@paddletoday/api-contract';
import { AppButton } from '../components/app-button';
import { SectionCard } from '../components/section-card';
import { useThemedStyles } from '../theme/theme-provider';
import { createStyles } from './styles';

export function InvitationCard({ invitePreview, inviteError, joinError, hasAccess, busy, signedIn, canSignIn, onRetry, onJoin, onSignIn }: {
  invitePreview: { title: string; date: string; route: TripRoute } | null;
  inviteError: 'offline' | 'unavailable' | null;
  joinError: string;
  hasAccess: boolean;
  busy: boolean;
  signedIn: boolean;
  canSignIn: boolean;
  onRetry: () => void;
  onJoin: () => void;
  onSignIn: () => void;
}) {
  const styles = useThemedStyles(createStyles);
  return <SectionCard title={invitePreview?.title || 'Trip invitation'}
      subtitle={invitePreview ? 'Joining lets you view and edit the shared itinerary.' : undefined}>
      <Text accessibilityLiveRegion="polite" style={styles.body}>{invitePreview
        ? `${invitePreview.route.name} · ${invitePreview.date || 'Date to be decided'}`
        : inviteError === 'unavailable' ? 'This invitation is unavailable. Ask the organizer for a new link.'
        : inviteError === 'offline' ? 'Could not load this invitation. Check your connection and try again.'
        : 'Checking this invitation…'}</Text>
      {inviteError === 'offline' ? <AppButton label="Retry invitation" onPress={onRetry} /> : null}
      {invitePreview && isTripRoute(invitePreview.route) && invitePreview.route.slug ? <>
        {invitePreview.route.putInId && invitePreview.route.putInName ? <Text style={styles.body}>Put-in: {invitePreview.route.putInName}</Text> : null}
        {invitePreview.route.takeOutId && invitePreview.route.takeOutName ? <Text style={styles.body}>Take-out: {invitePreview.route.takeOutName}</Text> : null}
        <AppButton variant="secondary" label="Check current conditions" onPress={() => router.push({
          pathname: '/river/[slug]',
          params: { slug: invitePreview.route.slug, putin: invitePreview.route.putInId, takeout: invitePreview.route.takeOutId },
        })} />
      </> : null}
      {joinError && !hasAccess ? <Text accessibilityLiveRegion="polite" style={styles.body}>{joinError}</Text> : null}
      {invitePreview && hasAccess ? <Text style={styles.hint}>You already have access to this trip.</Text>
        : invitePreview && !signedIn && !canSignIn ? <Text style={styles.hint}>Joining a trip requires sign-in, which is unavailable in this build.</Text>
        : invitePreview ? <AppButton disabled={busy} label={signedIn ? 'Join trip' : 'Sign in to join'}
          onPress={signedIn ? onJoin : onSignIn} /> : null}
    </SectionCard>;
}

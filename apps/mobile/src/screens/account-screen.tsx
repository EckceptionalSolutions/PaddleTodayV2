import { accountDeletionMessage, type AccountDeletionResponse } from '@paddletoday/api-client';
import auth, {
  AppleAuthProvider,
  onAuthStateChanged,
  sendSignInLinkToEmail,
  signInWithCredential,
  reauthenticateWithCredential,
  signOut,
} from '@react-native-firebase/auth';
import * as SecureStore from 'expo-secure-store';
import { usePathname, useRouter } from 'expo-router';
import { WebReady } from '../components/web-ready';
import { AppButton } from '../components/app-button';
import { AppleSignInButton } from '../components/apple-sign-in-button';
import { SectionCard } from '../components/section-card';
import { apiClient } from '../api/client';
import { accountOutboxKey, lastSuccessfulSyncKey, deactivateAccountLocalData, listAccountConflicts, pauseAccountBackup, resolveAccountConflict, resumeAccountBackup, syncAccountBackup, type AccountBackupSummary, type AccountConflict } from '../lib/account-backup';
import { accountBackupFailureMessage } from '../lib/account-backup-errors';
import { notifySavedRoutesChanged } from '../lib/account-storage-events';
import { setAccountBackupStatus } from '../lib/account-status';
import { clearAccountLocalOwner, clearGuestImportConsent, grantGuestImportConsent } from '../lib/account-local-state';
import { PENDING_EMAIL, PENDING_EMAIL_ACTION } from '../lib/auth-secure-store-keys';
import { emailLinkSettings } from '../lib/email-link-domain';
import { appleSignInCredential, googleSignInCredential, nativeSignInMethods } from '../lib/native-sign-in';
import { clearClaimedGuestTrips } from '../lib/guest-trip-plans';
import { hasPendingTrips, syncTrips } from '../lib/trip-session';
import { spacing, type AppColors } from '../theme/tokens';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

const LINK_DOMAIN = process.env.EXPO_PUBLIC_FIREBASE_AUTH_LINK_DOMAIN?.trim();
const GOOGLE_WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim();
const GOOGLE_IOS_SIGN_IN_ENABLED = process.env.EXPO_PUBLIC_GOOGLE_IOS_SIGN_IN_ENABLED === '1';
const APPLE_SIGN_IN_ENABLED = process.env.EXPO_PUBLIC_APPLE_SIGN_IN_ENABLED === '1';
const methods = nativeSignInMethods(Platform.OS, GOOGLE_WEB_CLIENT_ID, GOOGLE_IOS_SIGN_IN_ENABLED, APPLE_SIGN_IN_ENABLED);
const GOOGLE_SIGN_IN_ENABLED = methods.google;

export default function AccountScreen() {
  return <WebReady title="Loading account"><AccountContent /></WebReady>;
}

function AccountContent() {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<ReturnType<typeof auth>['currentUser']>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [email, setEmail] = useState('');
  const [emailEntryVisible, setEmailEntryVisible] = useState(false);
  const [emailSent, setEmailSent] = useState(false);
  const [sentEmail, setSentEmail] = useState('');
  const [cooldownEmail, setCooldownEmail] = useState('');
  const [resendAvailableAt, setResendAvailableAt] = useState(0);
  const [clockNow, setClockNow] = useState(Date.now());
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [backup, setBackup] = useState<AccountBackupSummary | null>(null);
  const [conflicts, setConflicts] = useState<AccountConflict[]>([]);
  const closingForDeletion = useRef(false);
  const [deletionPending, setDeletionPending] = useState(false);
  const lastAuthUid = useRef<string | null>(null);
  const normalizedEmail = email.trim().toLowerCase();
  const sentLinkForCurrentEmail = emailSent && normalizedEmail === sentEmail;
  const resendSeconds = normalizedEmail === cooldownEmail ? Math.max(0, Math.ceil((resendAvailableAt - clockNow) / 1000)) : 0;

  useEffect(() => {
    if (!resendAvailableAt) return;
    const timer = setInterval(() => {
      const now = Date.now();
      setClockNow(now);
      if (now >= resendAvailableAt) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [resendAvailableAt]);

  useEffect(() => onAuthStateChanged(auth(), (value) => {
    const nextUid = value?.uid ?? null;
    if (lastAuthUid.current !== nextUid) {
      setBackup(null); setConflicts([]); if (nextUid || !closingForDeletion.current) setMessage(''); setEmail(''); setEmailSent(false); setSentEmail('');
      setEmailEntryVisible(false);
      setCooldownEmail(''); setResendAvailableAt(0);
    }
    lastAuthUid.current = nextUid;
    setAuthChecked(true);
    setUser(value);
    if (value) {
      closingForDeletion.current = false;
      if (pathname === '/account') {
        void inspectPendingDeletion(value).then((pending) => {
          if (!pending) { resumeAccountBackup(); void backupNow(); }
        });
      }
    } else {
      setDeletionPending(false);
      if (!closingForDeletion.current && pathname === '/account') router.replace({ pathname: '/sign-in', params: { returnTo: '/account' } } as never);
    }
  }), [pathname, router]);

  useEffect(() => {
    if (!user) { setConflicts([]); return; }
    void listAccountConflicts(user.uid).then(setConflicts).catch(() => {});
  }, [user, backup]);

  async function runLogin(action: () => Promise<unknown>) {
    if (Platform.OS === 'web' || busy) return;
    if (!auth().currentUser) {
      try { await prepareGuestDataImport(); }
      catch { setMessage('This phone’s saved data could not be checked. Sign-in was paused to protect it.'); return; }
    }
    setBusy(true); setMessage('');
    try {
      await action();
      // Linking updates Firebase's user without changing the signed-in identity,
      // so onAuthStateChanged does not refresh the connected-provider controls.
      setUser(auth().currentUser);
    }
    catch (error) {
      const code = error && typeof error === 'object' && 'code' in error ? String(error.code) : '';
      if (!code.toLowerCase().includes('cancel')) setMessage('Sign-in could not be completed. Check your connection and try again.');
    } finally { if (!auth().currentUser) await clearGuestImportConsent().catch(() => {}); setBusy(false); }
  }

  async function confirmProviderLink(provider: 'Apple' | 'Google' | 'email') {
    const current = auth().currentUser;
    if (!current || (provider !== 'Apple' && !current.providerData.some(item => item.providerId === 'apple.com'))) return true;
    return new Promise<boolean>(resolve => {
      Alert.alert('Connect sign-in methods?',
        `This connects your ${provider} sign-in with the other sign-in methods on this PaddleToday account. If Apple hides your email, the private relay address and the identity from your other sign-in method will belong to the same account.`,
        [{ text: 'Cancel', style: 'cancel', onPress: () => resolve(false) }, { text: 'Connect', onPress: () => resolve(true) }],
        { cancelable: true, onDismiss: () => resolve(false) });
    });
  }

  async function signInGoogle() {
    if (!await confirmProviderLink('Google')) return;
    const webClientId = GOOGLE_WEB_CLIENT_ID;
    if (!webClientId) throw new Error('Google sign-in has not been configured.');
    const credential = await googleSignInCredential(webClientId);
    if (!credential) return;
    const current = auth().currentUser;
    if (current) await current.linkWithCredential(credential);
    else await signInWithCredential(auth(), credential);
  }

  async function signInApple() {
    if (!await confirmProviderLink('Apple')) return;
    const credential = await appleSignInCredential();
    const current = auth().currentUser;
    if (current) await current.linkWithCredential(credential);
    else await signInWithCredential(auth(), credential);
  }

  async function sendEmailLink() {
    const normalized = email.trim().toLowerCase();
    const remainingForAddress = normalized === cooldownEmail ? Math.max(0, Math.ceil((resendAvailableAt - Date.now()) / 1000)) : 0;
    if (remainingForAddress > 0) { setMessage(`Please wait ${remainingForAddress} seconds before requesting another email link to this address.`); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) { setMessage('Enter a valid email address.'); return; }
    if (!LINK_DOMAIN) { setMessage('Email sign-in has not been configured on this build.'); return; }
    if (!await confirmProviderLink('email')) return;
    if (!auth().currentUser) {
      try { await prepareGuestDataImport(); }
      catch { setMessage('This phone’s saved data could not be checked. Email sign-in was paused to protect it.'); return; }
    }
    setBusy(true); setMessage('');
    const cooldownEndsAt = Date.now() + 30_000;
    setClockNow(Date.now());
    setCooldownEmail(normalized);
    setResendAvailableAt(cooldownEndsAt);
    try {
      await SecureStore.setItemAsync(PENDING_EMAIL, normalized);
      await SecureStore.setItemAsync(PENDING_EMAIL_ACTION, auth().currentUser ? 'link' : 'sign-in');
      await sendSignInLinkToEmail(auth(), normalized, emailLinkSettings(LINK_DOMAIN));
      setEmailSent(true);
      setSentEmail(normalized);
      setMessage('If that address can sign in, a link is on its way. Open it on this device to finish.');
    } catch {
      if (!auth().currentUser) await clearGuestImportConsent().catch(() => {});
      setMessage('Could not send a link right now. Check the address and try again shortly.');
    } finally { setBusy(false); }
  }

  async function backupNow() {
    const backupUser = auth().currentUser;
    if (!backupUser || busy || deletionPending) return;
    setBusy(true); setMessage('');
    try {
      const token = await backupUser.getIdToken();
      const summary = await syncAccountBackup(token, backupUser.uid);
      setBackup(summary);
      setConflicts(await listAccountConflicts(backupUser.uid));
      setMessage(summary.localOnlyDrafts ? 'Some trip drafts exceed the backup limits. Your copies are still on this device.'
        : summary.conflicts ? 'Review the conflicting changes below to finish your backup.'
        : summary.pending ? 'Your backup is continuing in the background.' : 'Your routes and trip plans are backed up.');
    } catch (error) {
      setMessage(accountBackupFailureMessage(error));
      setAccountBackupStatus(backupUser.uid, 'attention');
    } finally { setBusy(false); }
  }

  async function resolve(conflict: AccountConflict, choice: 'local' | 'cloud') {
    const current = auth().currentUser;
    if (!current || busy) return;
    setBusy(true);
    try {
      await resolveAccountConflict(current.uid, conflict, choice);
      const token = await current.getIdToken();
      setBackup(await syncAccountBackup(token, current.uid));
      setConflicts(await listAccountConflicts(current.uid));
    } catch { setMessage('The conflict could not be resolved. Both copies were kept on this device.'); }
    finally { setBusy(false); }
  }

  async function deleteAccount() {
    if (!auth().currentUser || busy) return;
    if (deletionPending) { void confirmDelete(); return; }
    Alert.alert('Delete Paddle Today account?', 'Your account and synced routes, notes, and trip plans will be deleted. Offline trip downloads on this phone will also be removed. This action cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete account', style: 'destructive', onPress: () => { void confirmDelete(); } },
    ]);
  }

  async function showDeletion(status: AccountDeletionResponse, uid: string) {
    if (!status.deletionRequested || auth().currentUser?.uid !== uid) return;
    closingForDeletion.current = true;
    setDeletionPending(!status.deletionComplete);
    let notice = accountDeletionMessage(status.deletionStatus);
    try { await pauseAccountBackup(); } catch { /* Still clear local data. */ }
    try { await deactivateAccountLocalData(); } catch { notice += ' Check local account storage.'; }
    try { await clearAccountLocalData(uid); } catch { notice += ' Clear cached app data on this device.'; }
    try { await clearClaimedGuestTrips(uid); } catch { notice += ' Check pending trip storage.'; }
    try { await signOut(auth()); } catch { notice += ' Please sign out of this device.'; }
    setMessage(notice);
    Alert.alert('Account deletion', notice);
  }

  async function confirmDelete() {
    const activeUser = auth().currentUser;
    if (!activeUser) return;
    setBusy(true);
    let deletionToken: string | null = null;
    try {
      await reauthenticateIfNeeded(activeUser);
      await pauseAccountBackup();
      const providers = activeUser.providerData.map((item) => item.providerId);
      if (providers.includes('apple.com') && Platform.OS === 'ios') {
        const AppleAuthentication = await import('expo-apple-authentication');
        const Crypto = await import('expo-crypto');
        const nonce = Crypto.randomUUID();
        const hashedNonce = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, nonce);
        const appleUserId = activeUser.providerData.find((item) => item.providerId === 'apple.com')?.uid;
        const result = await AppleAuthentication.signInAsync({ requestedScopes: [], nonce: hashedNonce });
        if (!result.user || result.user !== appleUserId) throw new Error('Sign in with the same Apple account before deleting this account.');
        if (!result.authorizationCode) throw new Error('Apple did not return an authorization code. Retry account deletion.');
        await auth().revokeToken(result.authorizationCode);
      }
      const token = await activeUser.getIdToken(true);
      deletionToken = token;
      const status = await apiClient.deleteAccount(token);
      if (!status.deletionRequested) throw new Error('request_not_confirmed');
      await showDeletion(status, activeUser.uid);
    } catch (error) {
      if (deletionToken) {
        try {
          const status = await apiClient.getAccountDeletion(deletionToken);
          if (status.deletionRequested) {
            await showDeletion(status, activeUser.uid);
            return;
          }
        } catch {
          setMessage(accountDeletionMessage('none'));
          return;
        }
      }
      resumeAccountBackup();
      if ((error && typeof error === 'object' && 'code' in error && String(error.code) === 'recent_authentication_required')
        || (error instanceof Error && error.message === 'recent_authentication_required')) {
        setMessage('A recent sign-in is required. Sign in again, then retry account deletion.');
      } else if (error instanceof Error && error.message === 'email_reauthentication_link_sent') {
        setMessage('A sign-in link was sent to your account email. Open it, then retry account deletion.');
      } else setMessage('Account deletion could not be completed. Please try again.');
    } finally { setBusy(false); }
  }

  async function reauthenticateIfNeeded(activeUser: NonNullable<ReturnType<typeof auth>['currentUser']>) {
    const result = await activeUser.getIdTokenResult(true);
    const authTime = Date.parse(result.authTime);
    if (Number.isFinite(authTime) && Date.now() - authTime < 5 * 60_000) return;
    const providerIds = activeUser.providerData.map((item) => item.providerId);
    if (providerIds.includes('google.com')) {
      const webClientId = GOOGLE_WEB_CLIENT_ID;
      if (!webClientId) throw new Error('recent_authentication_required');
      const credential = await googleSignInCredential(webClientId);
      if (!credential) throw new Error('recent_authentication_required');
      await reauthenticateWithCredential(activeUser, credential);
      return;
    }
    if (providerIds.includes('apple.com')) {
      const AppleAuthentication = await import('expo-apple-authentication');
      const Crypto = await import('expo-crypto');
      const nonce = Crypto.randomUUID();
      const hashedNonce = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, nonce);
      const result = await AppleAuthentication.signInAsync({ requestedScopes: [], nonce: hashedNonce });
      if (!result.identityToken) throw new Error('recent_authentication_required');
      await reauthenticateWithCredential(activeUser, AppleAuthProvider.credential(result.identityToken, nonce));
      return;
    }
    if (providerIds.includes('password')) {
      const pendingEmail = activeUser.email;
      if (!pendingEmail || !LINK_DOMAIN) throw new Error('recent_authentication_required');
      await SecureStore.setItemAsync(PENDING_EMAIL, pendingEmail);
      await SecureStore.setItemAsync(PENDING_EMAIL_ACTION, 'reauthenticate');
      await sendSignInLinkToEmail(auth(), pendingEmail, emailLinkSettings(LINK_DOMAIN));
      throw new Error('email_reauthentication_link_sent');
    }
    throw new Error('recent_authentication_required');
  }

  async function inspectPendingDeletion(activeUser: NonNullable<ReturnType<typeof auth>['currentUser']>) {
    try {
      const token = await activeUser.getIdToken();
      const status = await apiClient.getAccountDeletion(token);
      if (auth().currentUser?.uid !== activeUser.uid) return true;
      if (!status.deletionRequested) { setDeletionPending(false); return false; }
      await showDeletion(status, activeUser.uid);
      return true;
    } catch { setMessage('Account status is unavailable. Try again before syncing.'); return true; }
  }

  async function signOutAndClear() {
    const activeUser = auth().currentUser;
    if (!activeUser) return;
    setBusy(true);
    try {
      const token = await activeUser.getIdToken();
      const summary = await syncAccountBackup(token, activeUser.uid);
      if (summary.localOnlyDrafts) {
        setBackup(summary);
        setMessage('Review your trip drafts and sync again before signing out. Your copies are still on this device.');
        return;
      }
      if (summary.pending) throw new Error('account_sync_pending');
      if (summary.conflicts) throw new Error('account_conflicts_need_review');
      await syncTrips(activeUser.uid);
      if (hasPendingTrips()) throw new Error('account_sync_pending');
      await pauseAccountBackup();
      await clearAccountLocalData(activeUser.uid);
      await signOut(auth());
      setBackup(null); setMessage('Signed out. Your cloud backup is still available next time you sign in.');
    } catch (error) {
      resumeAccountBackup();
      setMessage(error instanceof Error && error.message === 'account_conflicts_need_review'
        ? 'Review the conflicting changes before signing out.' : error instanceof Error && error.message === 'account_sync_pending'
          ? 'Some changes are still waiting to sync. Stay signed in and try again.'
          : 'Your changes could not be backed up. Stay signed in and try again.');
    }
    finally { setBusy(false); }
  }

  function confirmSignOut() {
    Alert.alert('Sign out on this phone?', 'Saved routes and trip plans will be backed up and removed from this phone. Downloaded offline trip packets are not backed up; they will be removed and need to be downloaded again.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Back up and sign out', style: 'destructive', onPress: () => { void signOutAndClear(); } },
    ]);
  }



  async function prepareGuestDataImport() {
    if (await hasGuestBackupData()) await grantGuestImportConsent();
  }

  if (!authChecked) return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.canvas }}><ActivityIndicator color={colors.accent} accessibilityLabel="Checking account" /></View>;

  return <ScrollView contentContainerStyle={styles.page}>
    {user ? <>
      <SectionCard title="Backup status">
        <Text style={styles.body}>Signed in{user.email ? ' as ' + user.email : ''}.</Text>
        {busy ? <ActivityIndicator color={colors.accent} /> : null}
        {message ? <Text accessibilityLiveRegion="polite" style={styles.message}>{message}</Text> : null}
        {deletionPending ? <AppButton label="Finish account deletion" variant="secondary" disabled={busy} onPress={() => void deleteAccount()} /> : <>
          {backup ? <Text style={styles.body}>{backup.routes} saved routes and {backup.drafts} trip plans. {backup.pending ? 'Changes are waiting to sync. ' : ''}{backup.conflicts ? backup.conflicts + ' changes need review. ' : ''}{backup.lastSyncedAt ? `Last fully synced on this phone ${new Date(backup.lastSyncedAt).toLocaleString()}.` : ''}</Text> : null}
          {backup?.localOnlyDrafts ? <Text style={styles.body}>Review trip drafts in Saved. Keep boat and vehicle details to 120 characters each, group size to 30 and notes to 2,000. Then sync again.</Text> : null}
          {conflicts.map((conflict) => <View key={conflict.key} style={styles.conflict}>
            <Text style={styles.body}>This phone and your backup both changed the same {conflict.kind.startsWith('route') ? 'saved route' : 'trip plan'}. Choose which copy to keep.</Text>
            <Text style={styles.conflictLabel}>This phone</Text>
            <Text selectable style={styles.conflictValue}>{describeConflictValue(conflict.local, conflict.kind.startsWith('route'))}</Text>
            <Text style={styles.conflictLabel}>Account backup</Text>
            <Text selectable style={styles.conflictValue}>{describeConflictValue(conflict.cloud, conflict.kind.startsWith('route'))}</Text>
            <View style={styles.actions}>
              <AppButton label="Keep backed up copy" variant="secondary" disabled={busy} onPress={() => void resolve(conflict, 'cloud')} />
              <AppButton label="Keep this phone's copy" disabled={busy} onPress={() => void resolve(conflict, 'local')} />
            </View>
          </View>)}
          <AppButton label="Sync now" busyLabel="Syncing…" busy={busy} onPress={() => void backupNow()} />
        </>}
        <Text style={styles.privacy}>Backup includes saved routes, personal notes and trip plans. Offline downloads stay on this phone.</Text>
      </SectionCard>
      {!deletionPending && (methods.apple && !user.providerData.some(item => item.providerId === 'apple.com')
        || GOOGLE_SIGN_IN_ENABLED && !user.providerData.some(item => item.providerId === 'google.com')
        || !user.providerData.some(item => item.providerId === 'password')) ? <SectionCard title="Sign-in methods">
        <Text style={styles.body}>Connect another sign-in method so you can recover your account if you lose access to one.</Text>
        {methods.apple && !user.providerData.some((item) => item.providerId === 'apple.com') ? <AppleSignInButton busy={busy} onPress={() => void runLogin(signInApple)} /> : null}
        {GOOGLE_SIGN_IN_ENABLED && !user.providerData.some((item) => item.providerId === 'google.com') ? <AppButton label="Connect Google" variant="secondary" disabled={busy} onPress={() => void runLogin(signInGoogle)} /> : null}
        {!user.providerData.some((item) => item.providerId === 'password') ? emailEntryVisible ? <>
          <TextInput value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address"
            placeholder="you@example.com" placeholderTextColor={colors.textMuted} accessibilityLabel="Email address" style={styles.input} editable={!busy} />
          <AppButton label={resendSeconds > 0 ? `${emailSent && normalizedEmail === sentEmail ? 'Send another link' : 'Try again'} in ${resendSeconds}s` : 'Connect email with a sign-in link'} variant="secondary" busy={busy} disabled={busy || resendSeconds > 0} onPress={() => void sendEmailLink()} />
          <AppButton label="Back to account options" variant="secondary" disabled={busy} onPress={() => setEmailEntryVisible(false)} />
        </> : <AppButton label="Connect email with a sign-in link" variant="secondary" busy={busy} onPress={() => { setEmailEntryVisible(true); setMessage(''); }} /> : null}
        {sentLinkForCurrentEmail ? <AppButton label="Use a different email" variant="secondary" disabled={busy} onPress={() => { setEmail(''); setEmailSent(false); setSentEmail(''); setMessage('Enter a different address. A new link will be sent to that address.'); }} /> : null}
      </SectionCard> : null}
      <SectionCard title="Account actions">
        <AppButton label="Sign out" variant="secondary" disabled={busy} onPress={confirmSignOut} />
        {!deletionPending ? <AppButton label="Delete account" variant="secondary" disabled={busy} onPress={() => void deleteAccount()} /> : null}
      </SectionCard>
    </> : closingForDeletion.current ? <>
      {message ? <Text accessibilityLiveRegion="polite" style={styles.message}>{message}</Text> : null}
      <AppButton label="Return home" onPress={() => router.replace('/')} />
    </> : <ActivityIndicator accessibilityLabel="Opening sign in" color={colors.accent} />}
  </ScrollView>;
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  page: { padding: spacing.md, gap: spacing.md, paddingBottom: 48 },
  body: { color: colors.textMuted, fontSize: 15, lineHeight: 22 },
  privacy: { color: colors.textMuted, fontSize: 12, lineHeight: 18 },
  message: { color: colors.text, fontSize: 14, lineHeight: 20 },
  conflict: { gap: spacing.xs, padding: spacing.sm, backgroundColor: colors.canvasMuted, borderRadius: 12 },
  conflictLabel: { color: colors.text, fontSize: 13, fontWeight: '700' },
  conflictValue: { color: colors.textMuted, fontSize: 13, lineHeight: 19, paddingBottom: spacing.xs },
  actions: { gap: spacing.xs },
  input: { minHeight: 48, borderColor: colors.border, borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, color: colors.text, backgroundColor: colors.surfaceStrong },
});

function describeConflictValue(value: AccountConflict['local'], isRoute: boolean) {
  if (!value) return 'Deleted in this copy';
  if (isRoute && 'slug' in value) {
    return [value.name, value.reach, value.notes ? `Notes: ${value.notes}` : 'No personal notes'].join('\n');
  }
  if (!isRoute && 'draft' in value) {
    const { target, draft } = value;
    return [
      target.routeName ?? target.routeSlug,
      `Put-in: ${target.putInName ?? target.putInId ?? 'Not selected'}`,
      `Take-out: ${target.takeOutName ?? target.takeOutId ?? 'Not selected'}`,
      `Launch: ${draft.launch || 'Not set'} · Expected: ${draft.expected || 'Not set'}`,
      `Check-in: ${draft.checkIn || 'Not set'} · Group: ${draft.groupSize || 'Not set'}`,
      `Boat: ${draft.boat || 'Not set'} · Vehicle: ${draft.vehicle || 'Not set'}`,
      draft.note ? `Notes: ${draft.note}` : 'No personal notes',
    ].join('\n');
  }
  return 'This copy could not be displayed.';
}

async function clearAccountLocalData(uid: string) {
  const ownsSharedData = await clearAccountLocalOwner(uid);
  const keys = await AsyncStorage.getAllKeys();
  const privateKeys = keys.filter((key) => (ownsSharedData && (key === 'paddletoday:saved-rivers'
    || key.startsWith('paddletoday:trip-draft:v1:')
    || key.startsWith('paddletoday:offline-trip:v1:')
    || key.startsWith('paddletoday:offline-trip-data:v1:')))
    || key.startsWith('paddletoday:account-conflict:' + uid + ':')
    || key === 'paddletoday:account-baseline:' + uid
    || key === 'paddletoday:account-pending:' + uid
    || key === lastSuccessfulSyncKey(uid)
    || key === accountOutboxKey(uid));
  if (privateKeys.length) await AsyncStorage.multiRemove(privateKeys);
  notifySavedRoutesChanged();
  await SecureStore.deleteItemAsync(PENDING_EMAIL).catch(() => {});
  await SecureStore.deleteItemAsync(PENDING_EMAIL_ACTION).catch(() => {});
}

async function hasGuestBackupData() {
  const [rawRoutes, keys] = await Promise.all([
    AsyncStorage.getItem('paddletoday:saved-rivers'),
    AsyncStorage.getAllKeys(),
  ]);
  let hasRoutes = false;
  try { const value: unknown = JSON.parse(rawRoutes ?? '[]'); hasRoutes = Array.isArray(value) && value.length > 0; }
  catch { hasRoutes = Boolean(rawRoutes); }
  return hasRoutes || keys.some((key) => key.startsWith('paddletoday:trip-draft:v1:')
    || key.startsWith('paddletoday:offline-trip:v1:') || key.startsWith('paddletoday:offline-trip-data:v1:'));
}

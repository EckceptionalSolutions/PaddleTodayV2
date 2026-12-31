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
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BoardHeader, boardTint } from '../components/board-design';
import { SettingsDivider, SettingsGroup, SettingsRow } from '../components/settings-row';
import { useAccountStatus } from '../hooks/use-account-status';
import { backupPresentation } from '../lib/backup-presentation';
import { androidBottomInset } from '../lib/safe-area';
import { apiClient } from '../api/client';
import { accountOutboxKey, lastSuccessfulSyncKey, deactivateAccountLocalData, listAccountConflicts, pauseAccountBackup, resolveAccountConflict, resumeAccountBackup, syncAccountBackup, type AccountConflict } from '../lib/account-backup';
import { accountBackupFailureMessage } from '../lib/account-backup-errors';
import { notifySavedRoutesChanged } from '../lib/account-storage-events';
import { accountStatusSnapshot, setAccountBackupStatus, type AccountStatus } from '../lib/account-status';
import { clearAccountLocalOwner, clearGuestImportConsent, grantGuestImportConsent } from '../lib/account-local-state';
import { PENDING_EMAIL, PENDING_EMAIL_ACTION } from '../lib/auth-secure-store-keys';
import { emailLinkSettings } from '../lib/email-link-domain';
import { appleSignInCredential, googleSignInCredential, nativeSignInMethods } from '../lib/native-sign-in';
import { clearClaimedGuestTrips } from '../lib/guest-trip-plans';
import { hasPendingTrips, syncTrips } from '../lib/trip-session';
import { radius, spacing, typography, type AppColors } from '../theme/tokens';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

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
  const insets = useSafeAreaInsets();
  const account = useAccountStatus();
  const status = user && user.uid === account.uid ? account : null;
  const backup = status?.summary;
  const [syncing, setSyncing] = useState(false);
  const [failure, setFailure] = useState<{ reason: string; snapshot?: AccountStatus['summary'] } | null>(null);
  // A later background sync supersedes any failure for the previous snapshot.
  const problem = failure && failure.snapshot === backup ? failure.reason : '';
  function setProblem(reason: string) {
    setFailure(reason ? { reason, snapshot: accountStatusSnapshot().summary } : null);
  }
  const [methodMessage, setMethodMessage] = useState('');
  const [methodsOpen, setMethodsOpen] = useState(false);
  const [deletionOpen, setDeletionOpen] = useState(false);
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
      setProblem(''); setConflicts([]); setMethodMessage('');
      setMethodsOpen(false); setDeletionOpen(false);
      if (nextUid || !closingForDeletion.current) setMessage('');
      setEmail(''); setEmailSent(false); setSentEmail('');
      setEmailEntryVisible(false);
      setCooldownEmail(''); setResendAvailableAt(0);
    }
    lastAuthUid.current = nextUid;
    setAuthChecked(true);
    setUser(value);
    if (value) {
      closingForDeletion.current = false;
      if (pathname === '/account') void backupNow();
    } else {
      setDeletionPending(false);
      if (!closingForDeletion.current && pathname === '/account') router.replace({ pathname: '/sign-in', params: { returnTo: '/account' } } as never);
    }
  }), [pathname, router]);

  useEffect(() => {
    if (!user || !backup?.conflicts || problem) { setConflicts([]); return; }
    if (syncing) return;
    let active = true;
    void listAccountConflicts(user.uid).then(items => {
      if (active) {
        setConflicts(items);
        if (!items.length) setProblem('Could not load the copies for review. Sync again to retry.');
      }
    }).catch(() => {
      if (active) setProblem('Could not load the copies for review. Sync again to retry.');
    });
    return () => { active = false; };
  }, [user, backup, problem, syncing]);

  async function runLogin(action: () => Promise<unknown>) {
    if (Platform.OS === 'web' || busy) return;
    if (!auth().currentUser) {
      try { await prepareGuestDataImport(); }
      catch { setMethodMessage('This phone’s saved data could not be checked. Sign-in was paused to protect it.'); return; }
    }
    setBusy(true); setMethodMessage('');
    try {
      await action();
      // Linking updates Firebase's user without changing the signed-in identity,
      // so onAuthStateChanged does not refresh the connected-provider controls.
      setUser(auth().currentUser);
    }
    catch (error) {
      const code = error && typeof error === 'object' && 'code' in error ? String(error.code) : '';
      if (!code.toLowerCase().includes('cancel')) setMethodMessage('Sign-in could not be completed. Check your connection and try again.');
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
    if (remainingForAddress > 0) { setMethodMessage(`Please wait ${remainingForAddress} seconds before requesting another email link to this address.`); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) { setMethodMessage('Enter a valid email address.'); return; }
    if (!LINK_DOMAIN) { setMethodMessage('Email sign-in has not been configured on this build.'); return; }
    if (!await confirmProviderLink('email')) return;
    if (!auth().currentUser) {
      try { await prepareGuestDataImport(); }
      catch { setMethodMessage('This phone’s saved data could not be checked. Email sign-in was paused to protect it.'); return; }
    }
    setBusy(true); setMethodMessage('');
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
      setMethodMessage('If that address can sign in, a link is on its way. Open it on this device to finish.');
    } catch {
      if (!auth().currentUser) await clearGuestImportConsent().catch(() => {});
      setMethodMessage('Could not send a link right now. Check the address and try again shortly.');
    } finally { setBusy(false); }
  }

  async function backupNow(resolution?: { conflict: AccountConflict; choice: 'local' | 'cloud' }) {
    const current = auth().currentUser;
    if (!current || busy || deletionPending || (user && current.uid !== user.uid)) return;
    setBusy(true); setSyncing(true); setProblem(''); setMessage('');
    try {
      if (await inspectPendingDeletion(current)) return;
      if (auth().currentUser?.uid !== current.uid) return;
      if (resolution) {
        await resolveAccountConflict(current.uid, resolution.conflict, resolution.choice);
      } else if (!status || status.backup === 'paused' || status.backup === 'unknown') {
        resumeAccountBackup();
      }
      const token = await current.getIdToken();
      if (auth().currentUser?.uid === current.uid) await syncAccountBackup(token, current.uid);
    } catch (error) {
      if (auth().currentUser?.uid !== current.uid) return;
      setProblem(accountBackupFailureMessage(error));
      setAccountBackupStatus(current.uid, 'attention');
    } finally { setBusy(false); setSyncing(false); }
  }

  function chooseCopy(conflict: AccountConflict, choice: 'local' | 'cloud') {
    const apply = () => void backupNow({ conflict, choice });
    if (conflict[choice]) { apply(); return; }
    const item = conflict.kind.startsWith('route') ? 'saved route' : 'trip plan';
    Alert.alert('Delete ' + item + '?', 'This removes the ' + item + ' from this phone and your backup.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: apply },
    ]);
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
    } catch {
      if (auth().currentUser?.uid === activeUser.uid) setProblem('Could not check your account. Check your connection and try again.');
      return true;
    }
  }

  async function signOutAndClear() {
    const activeUser = auth().currentUser;
    if (!activeUser || activeUser.uid !== user?.uid) return;
    setBusy(true); setSyncing(true); setProblem(''); setMessage('');
    try {
      if (await inspectPendingDeletion(activeUser)) return;
      const token = await activeUser.getIdToken();
      const summary = await syncAccountBackup(token, activeUser.uid);
      if (summary.localOnlyDrafts) {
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
      setMessage('Signed out. Your cloud backup is still available next time you sign in.');
    } catch (error) {
      resumeAccountBackup();
      setMessage(error instanceof Error && error.message === 'account_conflicts_need_review'
        ? 'Review the conflicting changes before signing out.' : error instanceof Error && error.message === 'account_sync_pending'
          ? 'Some changes are still waiting to sync. Stay signed in and try again.'
          : 'Your changes could not be backed up. Stay signed in and try again.');
    }
    finally { setBusy(false); setSyncing(false); }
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

  const providers = user?.providerData.map(item => item.providerId) ?? [];
  const canApple = methods.apple && !providers.includes('apple.com');
  const canGoogle = GOOGLE_SIGN_IN_ENABLED && !providers.includes('google.com');
  const canEmail = Boolean(LINK_DOMAIN) && !providers.includes('password');
  const connected = [
    providers.includes('google.com') && 'Google',
    providers.includes('apple.com') && 'Apple',
    providers.includes('password') && 'Email link',
  ].filter(Boolean).join(' · ');
  const { title, timestamp, icon, notice } = backupPresentation(status, syncing, deletionPending, problem);
  const localOnly = problem ? 0 : backup?.localOnlyDrafts ?? 0;

  return <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: androidBottomInset(insets.bottom) + spacing.xl }}>
      {user ? <>
        <View accessibilityLiveRegion="polite">
          <BoardHeader title={title} subtitle={user.email ?? 'Signed in to PaddleToday'}
            actions={<MaterialCommunityIcons name={icon} color={boardTint} size={30} accessible={false} />} />
        </View>
        <View style={styles.page}>
          {deletionPending ? <AppButton label="Finish account deletion" disabled={busy} onPress={() => void deleteAccount()} /> : <>
            {notice ? <Text accessibilityRole="alert" style={styles.notice}>{notice}</Text> : null}
            {localOnly > 0 ? <View style={styles.warning}>
              <Text style={styles.heading}>{localOnly === 1 ? '1 draft is' : localOnly + ' drafts are'} only on this phone</Text>
              <Text style={styles.body}>Shorten the details in Saved, then sync again. Boat and vehicle details can each have 120 characters, group size 30 and notes 2,000.</Text>
              <AppButton label="Review drafts in Saved" variant="secondary" onPress={() => router.push('/saved?tab=trips')} />
            </View> : null}
            {!problem && Boolean(backup?.conflicts) && conflicts.map((conflict, index) => {
              const isRoute = conflict.kind.startsWith('route');
              return <View key={conflict.key} style={styles.card}>
                <Text accessibilityRole="header" style={styles.heading}>
                  {isRoute ? 'Saved route' : 'Trip plan'} changed in both places
                </Text>
                <Text style={styles.body}>Choose which version to keep{conflicts.length > 1 ? ' (' + (index + 1) + ' of ' + conflicts.length + ')' : ''}.</Text>
                {(['local', 'cloud'] as const).map(choice => {
                  const onPhone = choice === 'local';
                  const copy = conflict[choice];
                  return <View key={choice} style={styles.choice}>
                    <View style={styles.inline}>
                      <MaterialCommunityIcons name={onPhone ? 'cellphone' : 'cloud-outline'} size={20} color={colors.accent} accessible={false} />
                      <Text style={styles.label}>{onPhone ? 'This phone' : 'Account backup'}</Text>
                    </View>
                    <Text selectable style={styles.body}>{describeConflictValue(copy, isRoute)}</Text>
                    <AppButton label={copy ? onPhone ? 'Keep phone copy' : 'Keep backup copy' : isRoute ? 'Delete saved route' : 'Delete trip plan'}
                      variant="secondary" disabled={busy} onPress={() => chooseCopy(conflict, choice)} />
                  </View>;
                })}
              </View>;
            })}
            <View style={styles.card}>
              {backup ? <View style={styles.stats}>
                <View style={styles.stat} accessible>
                  <Text style={styles.count}>{backup.routes}</Text>
                  <Text style={styles.label}>{backup.routes === 1 ? 'Saved route' : 'Saved routes'}</Text>
                </View>
                <View style={styles.separator} />
                <View style={styles.stat} accessible>
                  <Text style={styles.count}>{backup.drafts}</Text>
                  <Text style={styles.label}>{backup.drafts === 1 ? 'Trip plan' : 'Trip plans'}</Text>
                </View>
              </View> : null}
              {timestamp ? <View style={styles.inline}>
                <MaterialCommunityIcons name="clock-check-outline" size={17} color={colors.textMuted} accessible={false} />
                <Text style={styles.small}>Last full sync · {timestamp}</Text>
              </View> : null}
              <AppButton label={problem ? 'Try again' : 'Sync now'} busyLabel="Syncing…" icon="sync"
                busy={syncing} disabled={busy} onPress={() => void backupNow()} />
              <Text style={styles.small}>{backup && !backup.routes && !backup.drafts && !notice && !localOnly && !backup.conflicts && timestamp
                ? 'Save a route or plan a trip to add it to your backup.'
                : 'Saved routes include your notes. Offline downloads stay on this phone.'}</Text>
            </View>
            <SettingsGroup title="Account settings">
              <SettingsRow icon="key-outline" title="Sign-in methods" subtitle={connected || 'Manage ways to sign in'}
                expanded={methodsOpen} onPress={() => setMethodsOpen(!methodsOpen)} />
              {methodsOpen ? <View style={styles.panel}>
                <Text style={styles.body}>{canApple || canGoogle || canEmail
                  ? 'Add another way to sign in if you lose access to your usual method.'
                  : 'All available sign-in methods on this device are connected.'}</Text>
                {canApple ? <AppleSignInButton busy={busy} onPress={() => void runLogin(signInApple)} /> : null}
                {canGoogle ? <AppButton label="Connect Google" icon="google" variant="secondary" disabled={busy} onPress={() => void runLogin(signInGoogle)} /> : null}
                {canEmail ? emailEntryVisible ? <>
                  <TextInput value={email} onChangeText={value => { setEmail(value); setMethodMessage(''); }} autoCapitalize="none" autoComplete="email" keyboardType="email-address"
                    placeholder="you@example.com" placeholderTextColor={colors.textMuted} accessibilityLabel="Email address" style={styles.input} editable={!busy} />
                  <AppButton label={resendSeconds > 0 ? (sentLinkForCurrentEmail ? 'Send again' : 'Try again') + ' in ' + resendSeconds + 's' : 'Send sign-in link'}
                    disabled={busy || resendSeconds > 0} onPress={() => void sendEmailLink()} />
                  {sentLinkForCurrentEmail ? <AppButton label="Use a different email" variant="secondary" disabled={busy}
                    onPress={() => { setEmail(''); setEmailSent(false); setSentEmail(''); setMethodMessage(''); }} /> : null}
                </> : <AppButton label="Connect email" icon="email-outline" variant="secondary" disabled={busy}
                  onPress={() => { setEmailEntryVisible(true); setMethodMessage(''); }} /> : null}
                {methodMessage ? <Text accessibilityLiveRegion="polite" style={styles.body}>{methodMessage}</Text> : null}
              </View> : null}
              <SettingsDivider />
              <Pressable accessibilityRole="button" disabled={busy} accessibilityState={{ disabled: busy }} style={styles.row} onPress={confirmSignOut}>
                <MaterialCommunityIcons name="logout" size={22} color={colors.accent} accessible={false} />
                <Text style={styles.rowLabel}>Sign out</Text>
              </Pressable>
              <SettingsDivider />
              <SettingsRow icon="account-remove-outline" title="Account deletion" expanded={deletionOpen} onPress={() => setDeletionOpen(!deletionOpen)} />
              {deletionOpen ? <View style={styles.panel}>
                <Text style={styles.body}>Deleting your account permanently removes your synced routes, notes and trip plans.</Text>
                <Pressable accessibilityRole="button" disabled={busy} accessibilityState={{ disabled: busy }} style={styles.delete} onPress={() => void deleteAccount()}>
                  <Text style={styles.deleteLabel}>Delete account</Text>
                </Pressable>
              </View> : null}
            </SettingsGroup>
          </>}
          {message ? <Text accessibilityLiveRegion="polite" style={styles.notice}>{message}</Text> : null}
        </View>
      </> : closingForDeletion.current ? <View style={styles.page}>
        {message ? <Text accessibilityLiveRegion="polite" style={styles.body}>{message}</Text> : null}
        <AppButton label="Return home" onPress={() => router.replace('/')} />
      </View> : <ActivityIndicator accessibilityLabel="Opening sign in" color={colors.accent} />}
    </ScrollView>
  </KeyboardAvoidingView>;
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  page: { padding: spacing.md, gap: spacing.md, width: '100%', maxWidth: 600, alignSelf: 'center' },
  card: { padding: spacing.lg, gap: spacing.md, backgroundColor: colors.surfaceStrong, borderRadius: radius.lg },
  stats: { flexDirection: 'row', gap: spacing.md, paddingBottom: spacing.md, borderBottomWidth: 1, borderColor: colors.canvasMuted },
  stat: { flex: 1, alignItems: 'center', gap: 2 },
  separator: { width: 1, backgroundColor: colors.canvasMuted },
  count: { color: colors.accentDeep, fontSize: 30, lineHeight: 36, fontWeight: '800', fontVariant: ['tabular-nums'] },
  label: { ...typography.label, color: colors.text, textAlign: 'center', flexShrink: 1 },
  inline: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
  heading: { ...typography.section, color: colors.text },
  small: { ...typography.supporting, color: colors.textMuted, flexShrink: 1 },
  body: { color: colors.text, fontSize: 15, lineHeight: 22 },
  notice: { backgroundColor: colors.fairSoft, padding: spacing.md, borderRadius: radius.md, color: colors.text, fontSize: 15, lineHeight: 22 },
  warning: { backgroundColor: colors.fairSoft, padding: spacing.md, borderRadius: radius.lg, gap: spacing.sm },
  choice: { backgroundColor: colors.canvas, borderRadius: radius.md, gap: spacing.sm, padding: spacing.md },
  panel: { gap: spacing.md, padding: spacing.md },
  row: { minHeight: 54, flexDirection: 'row', alignItems: 'center', padding: spacing.md, gap: spacing.md },
  rowLabel: { color: colors.text, fontSize: 16, lineHeight: 22, fontWeight: '600', flexShrink: 1 },
  delete: { minHeight: 48, padding: spacing.md, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.noGoSoft, borderRadius: radius.md },
  deleteLabel: { ...typography.label, color: colors.noGo, textAlign: 'center' },
  input: { minHeight: 48, borderColor: colors.border, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: 14, fontSize: 16, color: colors.text, backgroundColor: colors.surfaceStrong },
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

import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { ACCOUNT_BACKUP_INVITATION_DISMISSED_KEY, WELCOME_CHOICE_STORAGE_KEY, WELCOME_COMPLETED_STORAGE_KEY } from '../lib/onboarding';
import { radius, spacing, type AppColors } from '../theme/tokens';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';

const INVITATION_SHOWN_KEY = 'paddletoday:account-backup-invitation-shown:v1';

export function AccountBackupInvitation({ returnTo }: { returnTo: '/saved?tab=routes' | '/saved?tab=offline' }) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const [authReady, setAuthReady] = useState(Platform.OS === 'web' || process.env.EXPO_PUBLIC_ACCOUNT_AUTH_ENABLED !== '1');
  const [signedIn, setSignedIn] = useState(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (Platform.OS === 'web' || process.env.EXPO_PUBLIC_ACCOUNT_AUTH_ENABLED !== '1') return;
    let active = true;
    let unsubscribe: (() => void) | null = null;
    void import('@react-native-firebase/auth').then(({ getAuth, onAuthStateChanged }) => {
      if (!active) return;
      unsubscribe = onAuthStateChanged(getAuth(), user => {
        setSignedIn(Boolean(user));
        setAuthReady(true);
      });
    }).catch(() => {});
    return () => { active = false; unsubscribe?.(); };
  }, []);

  useEffect(() => {
    if (!authReady || signedIn) return;
    let active = true;
    void Promise.all([
      AsyncStorage.getItem(WELCOME_COMPLETED_STORAGE_KEY),
      AsyncStorage.getItem(WELCOME_CHOICE_STORAGE_KEY),
      AsyncStorage.getItem(ACCOUNT_BACKUP_INVITATION_DISMISSED_KEY),
      AsyncStorage.getItem(INVITATION_SHOWN_KEY),
    ]).then(([completed, choice, dismissed, shown]) => {
      if (!active || completed !== '1' || choice === 'account' || dismissed === '1' || shown === '1') return;
      setVisible(true);
      return AsyncStorage.setItem(INVITATION_SHOWN_KEY, '1');
    }).catch(() => {});
    return () => { active = false; };
  }, [authReady, signedIn]);

  async function dismiss() {
    setVisible(false);
    await AsyncStorage.setItem(ACCOUNT_BACKUP_INVITATION_DISMISSED_KEY, '1').catch(() => {});
  }

  async function signIn() {
    await dismiss();
    router.push({ pathname: '/sign-in', params: { returnTo } } as never);
  }

  if (!visible || signedIn) return null;
  return (
    <View style={styles.card} accessibilityLiveRegion="polite">
      <View style={styles.copy}>
        <View style={styles.icon}><MaterialCommunityIcons name="cloud-upload-outline" size={20} color={colors.accentDeep} /></View>
        <View style={styles.text}>
          <Text accessibilityRole="header" style={styles.title}>Keep your paddling plans safe</Text>
          <Text style={styles.body}>Create an account to back up saved rivers, notes, and trip plans.</Text>
        </View>
      </View>
      <View style={styles.actions}>
        <Pressable accessibilityRole="button" onPress={() => void signIn()} style={styles.primaryAction}>
          <Text style={styles.primaryLabel}>Set up backup</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Dismiss account backup invitation" onPress={() => void dismiss()} style={styles.dismiss}>
          <MaterialCommunityIcons name="close" size={20} color={colors.textMuted} />
        </Pressable>
      </View>
    </View>
  );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  card: { gap: spacing.sm, padding: spacing.md, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceStrong },
  copy: { minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  icon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accentSoft },
  text: { flex: 1, minWidth: 0, gap: 2 },
  title: { color: colors.text, fontSize: 14, lineHeight: 19, fontWeight: '900' },
  body: { color: colors.textMuted, fontSize: 12, lineHeight: 16 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  primaryAction: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill, backgroundColor: colors.accent, paddingHorizontal: spacing.md },
  primaryLabel: { color: colors.onAccent, fontSize: 13, fontWeight: '800' },
  dismiss: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});

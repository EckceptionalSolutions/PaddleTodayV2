import { useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import type { RiverAlertThreshold } from '@paddletoday/api-contract';
import { alertThresholdLabel } from '../lib/alerts';
import type { SavedRouteAlertRecord } from '../providers/alert-preferences-provider';
import { useThemedStyles } from '../theme/theme-provider';
import { radius, spacing, type AppColors } from '../theme/tokens';
import { AppButton } from './app-button';

export function PhoneAlertChoices({ slug, name, label, alerts, canAdd, pendingAlertKey, onTurnOff, onSubmitAlert }: {
  slug: string;
  name: string;
  label?: string;
  alerts: SavedRouteAlertRecord[];
  canAdd: boolean;
  pendingAlertKey: string | null;
  onTurnOff: (alert: SavedRouteAlertRecord) => void;
  onSubmitAlert: (threshold: RiverAlertThreshold) => void;
}) {
  const styles = useThemedStyles(createStyles);
  const [confirm, setConfirm] = useState<SavedRouteAlertRecord | null>(null);
  const { fontScale } = useWindowDimensions();
  // Reserve label space before wrapping. Android can clip the last word
  // when the button is sized solely from its text's intrinsic width.
  const confirmButton = { flexGrow: 1, flexBasis: 116 * Math.max(1, fontScale) };
  const hasPhone = alerts.some(alert => alert.deliveryMethod === 'push');
  return (
    <View style={styles.row}>
      {confirm && alerts.includes(confirm) ? <>
        <Text style={styles.alertPrompt}>Turn off {alertThresholdLabel(confirm.threshold)} alerts on this phone for {name}?</Text>
        <AppButton label="Keep alert" style={confirmButton} variant="secondary" disabled={!!pendingAlertKey} onPress={() => setConfirm(null)} />
        <AppButton label="Turn off" style={confirmButton} disabled={!!pendingAlertKey} onPress={() => { onTurnOff(confirm); setConfirm(null); }} />
      </> : <>
        {(canAdd || hasPhone) && <Text style={styles.alertPrompt}>
          {hasPhone ? 'Select a saved alert to turn it off.' : 'Choose Good or higher, Strong only, or both.'}
        </Text>}
        {(['good', 'strong'] as const).map(threshold => {
          const pending = pendingAlertKey === slug + ':' + threshold;
          const savedPhone = alerts.find(alert => alert.threshold === threshold && alert.deliveryMethod === 'push');
          if (!savedPhone && !canAdd) return null;
          const selected = !!savedPhone;
          return (
            <Pressable key={threshold} accessibilityRole="button"
              style={[styles.alertMiniButton, selected && styles.alertMiniButtonSelected, !!pendingAlertKey && styles.alertMiniButtonDisabled]}
              accessibilityLabel={label ? `${alertThresholdLabel(threshold)} phone alert for ${label}` : `Phone alert at ${alertThresholdLabel(threshold)}`}
              accessibilityHint={selected ? 'Review turning this alert off' : 'Set up this alert'}
              accessibilityState={{ disabled: !!pendingAlertKey, busy: pending, selected }}
              aria-busy={pending} aria-pressed={selected} disabled={!!pendingAlertKey}
              onPress={() => savedPhone ? setConfirm(savedPhone) : onSubmitAlert(threshold)}>
              <Text style={[styles.alertMiniButtonText, selected && styles.alertMiniButtonTextSelected]}>
                {pending ? '…' : selected ? alertThresholdLabel(threshold) + ' · Saved' : threshold === 'good' ? 'Good or higher' : 'Strong only'}
              </Text>
            </Pressable>
          );
        })}
      </>}
    </View>
  );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  row: { width: '100%', flexWrap: 'wrap', flexDirection: 'row', gap: spacing.sm },
  alertPrompt: { width: '100%', color: colors.text, fontSize: 13, fontWeight: '700' },
  alertMiniButton: {
    flexGrow: 1, flexBasis: 105,
    minHeight: 44,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceStrong,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  alertMiniButtonSelected: {
    borderColor: colors.accent,
    backgroundColor: colors.accent,
  },
  alertMiniButtonDisabled: {
    opacity: 0.6,
  },
  alertMiniButtonText: {
    color: colors.accent,
    textAlign: 'center', fontSize: 13,
    fontWeight: '900',
  },
  alertMiniButtonTextSelected: {
    color: colors.onAccent,
  },
});

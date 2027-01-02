import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useAppTheme } from '../theme/theme-provider';
import { radius, spacing } from '../theme/tokens';

export function FirstPaddleGuide() {
  const { colors } = useAppTheme();
  const [open, setOpen] = useState(false);
  const copy = { color: colors.text, fontSize: 14, lineHeight: 20 };
  return <View style={{ padding: spacing.md, backgroundColor: colors.surfaceStrong, borderRadius: radius.lg, gap: spacing.xs }}>
    <Text accessibilityRole="header" style={{ ...copy, fontWeight: '900' }}>First paddle</Text>
    <Text style={copy}>Easy recreational routes up to 3 hours with named landings and a Paddle call. Conditions can change.</Text>
    <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(value => !value)}
      style={{ minHeight: 44, justifyContent: 'center' }}>
      <Text style={{ ...copy, color: colors.accent, fontWeight: '800' }}>{open ? 'Hide checklist −' : 'Before you go · 4 checks +'}</Text>
    </Pressable>
    {open && <View style={{ gap: spacing.sm }}>
      <Text style={copy}>1. Open the route. Check the latest call, hazards and weather with an experienced paddler.</Text>
      <Text style={copy}>2. In Access, confirm permission at both landings and arrange your ride back.</Text>
      <Text style={copy}>3. Check life jacket fit, water temperature and gear with your group.</Text>
      <Text style={copy}>4. Share your return time with someone on shore. Save an offline copy before leaving.</Text>
    </View>}
  </View>;
}

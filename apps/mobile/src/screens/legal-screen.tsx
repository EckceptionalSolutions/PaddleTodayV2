import { Stack } from 'expo-router';
import { useRef, useState } from 'react';
import { AccessibilityInfo, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BoardHeader } from '../components/board-design';
import { AppButton } from '../components/app-button';
import { useReducedMotion } from '../hooks/use-reduced-motion';
import { openExternalUrl } from '../lib/external-links';
import { androidBottomInset } from '../lib/safe-area';
import { radius, spacing, typography, type AppColors } from '../theme/tokens';
import { useThemedStyles } from '../theme/theme-provider';

type LegalScreenKind = 'privacy' | 'terms';

const legalCopy = {
  privacy: {
    title: 'Privacy',
    heading: 'Privacy Policy',
    updated: 'Last updated: September 8, 2026',
    intro:
      'PaddleToday uses only the information needed to provide route recommendations, feedback and support, alerts, and app diagnostics.',
    sections: [
      {
        title: 'Information we use',
        body:
          'The app may use your approximate or precise location when you choose location-aware route sorting.\nIf you sign in and explicitly start GPS recording for a paddle, precise location is recorded until you pause or finish. The resulting route, time, and distance are saved with your private paddle recap.\nFeedback, route requests, support emails, alerts, and community submissions may include the contact details and notes you provide.',
      },
      {
        title: 'How it is used',
        body:
          'Location is used to estimate drive-aware route recommendations and, only during a paddle recording you start, to create a route for your private recap. On Android, an ongoing recording shows a notification; on iPhone, location access may continue in the background so recording can continue while the screen is locked.\nSubmitted feedback, route, alert, support, and report details are used to operate PaddleToday, improve the app and route data, and respond when needed.',
      },
      {
        title: 'Planning data on your device',
        body:
          'Saved routes, personal route notes, trip drafts, paddle recaps, photos, and GPS tracks are stored on your device and, when saved while signed in, synced to your account. Paddle recaps, photos, and GPS tracks remain private to your account; they are not included in shared trip plans or view links.\nYou can remove notes and drafts in Saved, and use Clear history under Recently viewed to remove recent-route shortcuts. The recent list does not sync to an account. Trip sharing and exports include the plan details you choose to share.',
      },
      {
        title: 'Diagnostics',
        body:
          'Release builds may report crashes and app errors after observability is configured. Diagnostics are used to maintain the app and are not a substitute for official river, weather, access, or safety sources.',
      },
      {
        title: 'Contact',
        body:
          'Email hello@paddletoday.com with privacy questions, access requests, correction requests, or deletion requests.',
      },
    ],
  },
  terms: {
    title: 'Terms',
    heading: 'Terms and Safety',
    updated: 'Last updated: June 17, 2026',
    intro:
      'PaddleToday is a planning aid. Paddling has inherent risks, and the app does not replace official gauges, forecasts, closures, local knowledge, or judgment at the launch.',
    sections: [
      {
        title: 'How route scores work',
        body:
          'Scores, ratings, forecasts, warnings, access points, and explanations are informational only. They are not safety advice, professional instruction, or a guarantee that a route is safe, legal to access, current, or suitable for your group.',
      },
      {
        title: 'Paddler responsibility',
        body:
          'You are responsible for checking official sources, weather, closures, access legality, hazards, takeouts, skill fit, group readiness, and proper equipment before deciding whether to launch.',
      },
      {
        title: 'Changing conditions',
        body:
          'Water levels, strainers, dams, releases, cold water, wind, storms, access status, private-bank issues, and route hazards can change without notice or be reported incorrectly. Paddling can involve serious injury or death.',
      },
      {
        title: 'Emergency services',
        body:
          'PaddleToday is not an emergency, rescue, dispatch, or real-time safety monitoring service. Use official sources, local authorities, and emergency services when needed.',
      },
      {
        title: 'Submissions',
        body:
          'Feedback, route requests, reports, notes, and photos may be reviewed, edited for clarity, rejected, or used to improve PaddleToday. Only submit material you have the right to share.',
      },
      {
        title: 'Contact',
        body:
          'Email hello@paddletoday.com if you spot incorrect route data, unsafe guidance, access changes, or other issues.',
      },
    ],
  },
} satisfies Record<LegalScreenKind, LegalContent>;

interface LegalContent {
  title: string;
  heading: string;
  updated: string;
  intro: string;
  sections: Array<{
    title: string;
    body: string;
  }>;
}

export function PrivacyScreen() {
  return <LegalScreen kind="privacy" />;
}

export function TermsScreen() {
  return <LegalScreen kind="terms" />;
}

function LegalScreen({ kind }: { kind: LegalScreenKind }) {
  const styles = useThemedStyles(createStyles);
  const copy = legalCopy[kind];
  const insets = useSafeAreaInsets();
  const bottomContentInset = androidBottomInset(insets.bottom);

  const scroll = useRef<ScrollView>(null);
  const intro = useRef<Text>(null);
  const offsets = useRef<number[]>([]);
  const headings = useRef<Array<Text | null>>([]);
  const reducedMotion = useReducedMotion();
  const [showContents, setShowContents] = useState(false);

  function jump(index?: number) {
    const heading = index === undefined ? intro.current : headings.current[index];
    if (heading) {
      if (Platform.OS === 'web') heading.focus();
      else AccessibilityInfo.sendAccessibilityEvent(heading, 'focus');
    }
    scroll.current?.scrollTo({ y: index === undefined ? 0 : Math.max(0, (offsets.current[index] ?? 0) - spacing.md), animated: !reducedMotion });
  }

  return (
    <>
      <Stack.Screen options={{ title: copy.title }} />
      <ScrollView ref={scroll} style={styles.screen}
        contentContainerStyle={[styles.content, { paddingBottom: spacing.xl + bottomContentInset }]}>
        <BoardHeader title={copy.heading} subtitle={copy.updated} />
        <Text ref={intro} selectable {...(Platform.OS === 'web' ? { tabIndex: -1 } : {})} style={styles.intro}>{copy.intro}</Text>
        <View style={styles.contents}>
          <Pressable accessibilityRole="button" accessibilityLabel="Jump to section"
            accessibilityState={{ expanded: showContents }} aria-expanded={showContents}
            style={styles.menu} onPress={() => setShowContents(value => !value)}>
            <Text style={styles.menuTitle}>Jump to section</Text>
            <Text style={styles.symbol} accessible={false}>{showContents ? '−' : '+'}</Text>
          </Pressable>
          {showContents ? copy.sections.map((section, index) => (
            <Pressable key={section.title} accessibilityRole="button" accessibilityLabel={section.title}
              style={({ pressed }) => [styles.entry, pressed && styles.pressed]} onPress={() => jump(index)}>
              <Text style={styles.number}>{index + 1}</Text>
              <Text style={styles.entryTitle}>{section.title}</Text>
            </Pressable>
          )) : null}
        </View>
        {copy.sections.map((section, index) => (
          <View key={section.title} style={styles.section} onLayout={e => { offsets.current[index] = e.nativeEvent.layout.y; }}>
            <Text accessibilityRole="header" ref={node => { headings.current[index] = node; }}
              {...(Platform.OS === 'web' ? { tabIndex: -1 } : {})} style={styles.title}>{section.title}</Text>
            {section.body.split('\n').map(paragraph => <Text key={paragraph} selectable style={styles.body}>{paragraph}</Text>)}
            {section.title === 'Contact' ? <AppButton label="Email support" variant="secondary"
              onPress={() => void openExternalUrl('mailto:hello@paddletoday.com', 'Email')} /> : null}
          </View>
        ))}
        <AppButton label="Back to top" variant="secondary" style={styles.top}
          onPress={() => jump()} />
      </ScrollView>
    </>
  );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  content: { width: '100%', maxWidth: 680, alignSelf: 'center', gap: spacing.md },
  intro: { fontSize: 16, lineHeight: 24, color: colors.text, marginHorizontal: spacing.lg },
  menu: { flexDirection: 'row', alignItems: 'center', minHeight: 48, gap: spacing.sm, paddingHorizontal: spacing.lg, backgroundColor: colors.accentSoft },
  menuTitle: { ...typography.label, color: colors.accentDeep, flex: 1 },
  symbol: { color: colors.accentDeep, fontSize: 23, fontWeight: '600' },
  entry: { minHeight: 48, paddingVertical: spacing.sm, paddingHorizontal: spacing.lg, flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderTopWidth: 1, borderTopColor: colors.canvasMuted },
  number: { ...typography.label, color: colors.accent },
  entryTitle: { flex: 1, color: colors.text, fontSize: 15, lineHeight: 21, fontWeight: '600' },
  pressed: { backgroundColor: colors.accentSoft },
  contents: { backgroundColor: colors.surfaceStrong, marginHorizontal: spacing.md, borderRadius: radius.lg, overflow: 'hidden' },
  section: { marginHorizontal: spacing.md, padding: spacing.lg, backgroundColor: colors.surfaceStrong, borderRadius: radius.lg, gap: spacing.sm },
  title: { ...typography.section, color: colors.accentDeep },
  body: { color: colors.text, fontSize: 16, lineHeight: 24 },
  top: { marginHorizontal: spacing.md },
});

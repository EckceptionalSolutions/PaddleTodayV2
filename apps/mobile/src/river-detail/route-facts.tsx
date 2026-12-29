import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useReducedMotion } from '../hooks/use-reduced-motion';
import { MotionReveal } from '../components/motion-reveal';
import { MotionChevron } from '../components/motion-chevron';
import {
  buildRouteSafetyViewModel,
  type RiverDetailApiResult,
} from '@paddletoday/api-contract';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { RoutePhotoCard } from '../components/route-photo-card';
import { SectionCard } from '../components/section-card';
import { normalizeApiText } from '../lib/format';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';
import { createStyles } from './styles';
import { routeCampingLabel } from './route-camping';

export function RouteSafetyPanel({ detail }: { detail: RiverDetailApiResult }) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const reducedMotion = useReducedMotion();
  const profile = detail.river.safetyProfile;
  const safetyModel = buildRouteSafetyViewModel(profile, {
    standardTitle: 'Before you launch',
    standardSummary: 'Confirm access, shuttle, source data, hazards, closures, and takeouts before launching.',
  });
  const riskLevel = safetyModel.riskLevel;
  const advanced = riskLevel === 'advanced';
  const safetyTitle = advanced ? 'Advanced hazards' : safetyModel.title;
  const caution = riskLevel === 'caution';
  const [expanded, setExpanded] = useState(false);

  return (
    <View style={[styles.safetyPanel, !expanded ? styles.safetyPanelCollapsed : null, advanced ? styles.safetyPanelAdvanced : caution ? styles.safetyPanelCaution : null]}>
      <Pressable
        style={styles.safetyHeader}
        onPress={() => setExpanded((current) => !current)}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        aria-expanded={expanded}
        accessibilityLabel={`${expanded ? 'Collapse' : 'Expand'} safety details, ${safetyTitle}`}
      >
        <MaterialCommunityIcons
          name={advanced ? 'alert-octagon-outline' : caution ? 'alert-outline' : 'shield-check-outline'}
          color={advanced ? colors.noGo : caution ? colors.fair : colors.accent}
          size={20}
        />
        <View style={styles.safetyHeaderText}>
          <Text style={styles.safetyKicker}>Safety</Text>
          <Text style={styles.safetyTitle}>{safetyTitle}</Text>
        </View>
        <MotionChevron
          expanded={expanded}
          color={advanced ? colors.noGo : caution ? colors.fair : colors.accent}
          size={20}
        />
      </Pressable>
      {expanded ? <MotionReveal reducedMotion={reducedMotion}><Text style={styles.safetyBody}>{safetyModel.summary}</Text></MotionReveal> : null}
      {safetyModel.hazards.length > 0 ? (
        <View style={styles.safetyChipRow}>
          {safetyModel.hazards.map((hazard) => (
            <Text key={hazard.key} style={[
              styles.safetyChip, styles.safetyChipText,
              caution ? styles.safetyChipTextCaution : null,
            ]}>{hazard.label}</Text>
          ))}
        </View>
      ) : null}
      {expanded ? safetyModel.notes.map((note) => (
        <Text key={note} style={styles.safetyNote}>{normalizeApiText(note)}</Text>
      )) : null}
    </View>
  );
}

// The header already shows simple durations. Keep any context the compact label may omit.
const simpleDuration = /^(?:about\s+|~\s*)?\d+(?:\.\d+)?(?:\s*(?:to|[-–—])\s*\d+(?:\.\d+)?)?\s*(?:hours?|hrs?|h|minutes?|mins?|m)\.?$/i;

export function AboutRouteCard({ detail }: { detail: RiverDetailApiResult }) {
  const styles = useThemedStyles(createStyles);
  const logistics = detail.river.logistics;
  const time = normalizeApiText(detail.river.estimatedPaddleTime);

  return (
    <SectionCard spacious title="About this route"
      cover={<RoutePhotoCard river={detail.river} cover showCaption={false} />}>
      <Text style={styles.aboutRouteText}>
        {normalizeApiText(logistics?.summary || detail.explanation)}
      </Text>
      {time && !simpleDuration.test(time) ? <Text style={styles.aboutRouteText}>Paddle time: {time}</Text> : null}
      <LogisticsBulletList
        title="Watch for"
        items={logistics?.watchFor ?? []}
        empty="No hazard notes available. Check local conditions."
        tone="warning"
      />
      <LogisticsPanel
        title="Camping"
        summary={routeCampingLabel(logistics)}
        body={logistics?.camping || 'Camping information is not tracked yet for this route.'}
      />
    </SectionCard>
  );
}

export function LogisticsPanel({ title, body, summary }: { title: string; body: string; summary?: string }) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.logisticsPanel}>
      <View style={styles.logisticsPanelHeader}>
        <LogisticsIcon title={title} />
        <Text accessibilityRole="header" style={styles.logisticsPanelTitle}>{title}</Text>
      </View>
      {summary ? <Text style={styles.routeMetaLine}>{summary}</Text> : null}
      <Text style={styles.logisticsPanelText}>{normalizeApiText(body)}</Text>
    </View>
  );
}

export function LogisticsBulletList({
  title,
  items,
  empty,
  tone = 'normal',
}: {
  title: string;
  items: string[];
  empty: string;
  tone?: 'normal' | 'warning';
}) {
  const styles = useThemedStyles(createStyles);
  const visibleItems = items.map(normalizeApiText).filter(Boolean);

  return (
    <View style={[styles.logisticsPanel, tone === 'warning' ? styles.logisticsPanelWarning : null]}>
      <View style={styles.logisticsPanelHeader}>
        <LogisticsIcon title={title} warning={tone === 'warning'} />
        <Text accessibilityRole="header" style={styles.logisticsPanelTitle}>{title}</Text>
      </View>
      {visibleItems.length > 0 ? (
        <View style={styles.logisticsBulletList}>
          {visibleItems.map((item, index) => (
            <View key={index} style={styles.logisticsBullet}>
              <View style={[styles.logisticsBulletDot, tone === 'warning' ? styles.logisticsBulletDotWarning : null]} />
              <Text style={styles.logisticsBulletText}>{item}</Text>
            </View>
          ))}
        </View>
      ) : (
        <Text style={styles.logisticsPanelText}>{empty}</Text>
      )}
    </View>
  );
}

function LogisticsIcon({ title, warning = false }: { title: string; warning?: boolean }) {
  const { colors } = useAppTheme();
  return (
    <MaterialCommunityIcons
      name={logisticsIconName(title) as never}
      color={warning ? colors.noGo : colors.accent}
      size={18}
    />
  );
}

function logisticsIconName(title: string) {
  const normalized = title.toLowerCase();
  if (normalized.includes('watch')) return 'alert-outline';
  if (normalized.includes('camp')) return 'tent';
  if (normalized.includes('shuttle')) return 'car';
  if (normalized.includes('permit')) return 'ticket-confirmation-outline';
  if (normalized.includes('access')) return 'map-marker-alert-outline';
  return 'information-outline';
}

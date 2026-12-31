import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useReducedMotion } from '../hooks/use-reduced-motion';
import { MotionReveal } from '../components/motion-reveal';
import { MotionChevron } from '../components/motion-chevron';
import {
  buildRouteSafetyViewModel,
  type RiverDetailApiResult,
} from '@paddletoday/api-contract';
import { useState } from 'react';
import { Pressable, Text, useWindowDimensions, View } from 'react-native';
import { SectionCard } from '../components/section-card';
import { normalizeApiText } from '../lib/format';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';
import { createStyles } from './styles';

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
  // Match the published mandatory takeout and low-head dam flags. The route's
  // overall risk level and the other warnings stay exactly as supplied.
  const priority = safetyModel.hazards.filter(({ key }) => key === 'mandatory_takeout' || key === 'low_head_dam')
    .sort((a, b) => Number(b.key === 'mandatory_takeout') - Number(a.key === 'mandatory_takeout'));
  const { height } = useWindowDimensions();
  const compact = height < 600 && priority.length === 1;
  const remaining = safetyModel.hazards.filter(hazard => !priority.includes(hazard));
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
          <Text style={styles.safetyKicker}>Route hazards</Text>
          <Text style={styles.safetyTitle}>{safetyTitle}</Text>
        </View>
        <MotionChevron
          expanded={expanded}
          color={advanced ? colors.noGo : caution ? colors.fair : colors.accent}
          size={20}
        />
      </Pressable>
      {safetyModel.hazards.length > 0 ? (
        <View style={styles.safetyChipRow}>
          {priority.length > 0 ? (
            <View style={[styles.priorityHazards, compact && styles.compactHazard]}>
              <MaterialCommunityIcons name="alert-octagon" color={colors.onAccent} size={compact ? 16 : 19} />
              <View style={styles.priorityCopy}>
                {priority.map(hazard => (
                  <Text key={hazard.key} style={[styles.priorityHazardText, compact && styles.compactHazardText]}>{hazard.label}</Text>
                ))}
              </View>
            </View>
          ) : null}
          {remaining.map(hazard => (
            <Text key={hazard.key} style={[styles.safetyChip, styles.safetyChipText, caution && styles.safetyChipTextCaution]}>
              {hazard.label}
            </Text>
          ))}
        </View>
      ) : null}
      {expanded ? <MotionReveal reducedMotion={reducedMotion}><Text style={styles.safetyBody}>{safetyModel.summary}</Text></MotionReveal> : null}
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
  const summary = normalizeApiText(logistics?.summary);
  const time = normalizeApiText(detail.river.estimatedPaddleTime);
  const showTime = time && !simpleDuration.test(time);
  if (!summary && !showTime) return null;

  return (
    <SectionCard spacious title="About this route">
      {summary ? <Text style={styles.aboutRouteText}>{summary}</Text> : null}
      {showTime ? <Text style={styles.aboutRouteText}>Paddle time: {time}</Text> : null}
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

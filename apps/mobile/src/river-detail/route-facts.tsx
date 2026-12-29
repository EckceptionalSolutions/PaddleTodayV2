import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { compactPaddleTime } from '../lib/route-facts';
import { useReducedMotion } from '../hooks/use-reduced-motion';
import { MotionReveal } from '../components/motion-reveal';
import { MotionChevron } from '../components/motion-chevron';
import {
  buildRiverDetailLogisticsViewModel,
  buildRouteSafetyViewModel,
  type RiverDetailApiResult,
} from '@paddletoday/api-contract';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { SectionCard } from '../components/section-card';
import { normalizeApiText } from '../lib/format';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';
import { createStyles } from './styles';
import { routeCampingLabel } from './route-camping';
import { capitalize } from './detail-format';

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
        accessibilityLabel={expanded ? 'Collapse safety details' : 'Expand safety details'}
      >
        <MaterialCommunityIcons
          name={advanced ? 'alert-octagon-outline' : caution ? 'alert-outline' : 'shield-check-outline'}
          color={advanced ? colors.noGo : caution ? colors.fair : colors.accent}
          size={20}
        />
        <View style={styles.safetyHeaderText}>
          <Text style={styles.safetyKicker}>Safety</Text>
          <Text style={styles.safetyTitle}>{advanced ? 'Advanced hazards' : safetyModel.title}</Text>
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
              caution ? styles.safetyChipCaution : null,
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

export function RouteBasicsCard({ detail }: { detail: RiverDetailApiResult }) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const basics = [
    { label: 'Paddle time', value: compactPaddleTime(detail.river.estimatedPaddleTime) || 'Not tracked', icon: 'clock-outline' },
    { label: 'Difficulty', value: capitalize(detail.river.profile.difficulty), icon: 'waves' },
    { label: 'Camping', value: routeCampingLabel(detail.river.logistics), icon: 'tent' },
  ];

  return (
    <SectionCard title="Route details">
      <View style={styles.routeBasicsGrid}>
        {basics.map((item) => (
          <View key={item.label} style={styles.routeBasicCell}>
            <View style={styles.routeBasicLabelRow}>
              <MaterialCommunityIcons name={item.icon as never} color={colors.accent} size={16} />
              <Text style={styles.routeBasicLabel}>{item.label}</Text>
            </View>
            <Text style={styles.routeBasicValue}>{item.value}</Text>
          </View>
        ))}
      </View>
      {detail.river.estimatedPaddleTime ? <Text style={styles.aboutRouteText}>Paddle time: {normalizeApiText(detail.river.estimatedPaddleTime)}</Text> : null}
    </SectionCard>
  );
}

export function AboutRouteCard({ detail }: { detail: RiverDetailApiResult }) {
  const styles = useThemedStyles(createStyles);
  const logistics = detail.river.logistics;

  return (
    <SectionCard title="About this route">
      <Text style={styles.aboutRouteText}>
        {normalizeApiText(logistics?.summary || detail.explanation)}
      </Text>
      <LogisticsBulletList
        title="Watch for"
        items={logistics?.watchFor ?? []}
        empty="No hazard notes available. Check local conditions."
        tone="warning"
      />
      <LogisticsPanel
        title="Camping"
        body={logistics?.camping || 'Camping information is not tracked yet for this route.'}
      />
    </SectionCard>
  );
}

export function LogisticsPanel({ title, body }: { title: string; body: string }) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.logisticsPanel}>
      <View style={styles.logisticsPanelHeader}>
        <LogisticsIcon title={title} />
        <Text accessibilityRole="header" style={styles.logisticsPanelTitle}>{title}</Text>
      </View>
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

export function TripPlanningCard({ detail }: { detail: RiverDetailApiResult }) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const logistics = buildRiverDetailLogisticsViewModel(detail.river.logistics);
  const rows = [
    { label: 'Shuttle', value: logistics.compactShuttle, icon: 'car' },
    { label: 'Permits', value: logistics.compactPermits, icon: 'ticket-confirmation-outline' },
    { label: 'Camping', value: routeCampingLabel(detail.river.logistics), icon: 'tent' },
  ];

  return (
    <View style={styles.tripPlanningCard}>
      <Text accessibilityRole="header" style={styles.tripPlanningTitle}>Route planning</Text>
      <View style={styles.tripPlanningRows}>
        {rows.map((row) => (
          <View key={row.label} style={styles.tripPlanningRow}>
            <MaterialCommunityIcons name={row.icon as never} color={colors.accent} size={18} />
            <Text style={styles.tripPlanningLabel}>{row.label}</Text>
            <Text style={styles.tripPlanningValue} numberOfLines={2}>{row.value}</Text>
          </View>
        ))}
      </View>
    </View>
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

import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { type RiverDetailApiResult } from '@paddletoday/api-contract';
import { useRef } from 'react';
import { Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { formatGaugeValue, formatPercent } from '../lib/format';
import { openExternalUrl } from '../lib/external-links';
import { trackAppEvent } from '../lib/observability';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';
import { createStyles } from './styles';
import { capitalize } from './detail-format';

type GaugeBandVisualModel = {
  currentPercent: number;
  idealLeftPercent: number;
  idealWidthPercent: number;
  currentLabel: string;
  statusLabel: string;
  targetRangeLabel: string;
  lowLabel: string;
  idealLabel: string;
  highLabel: string;
  markerTone: object;
};

export function trendValue(detail: RiverDetailApiResult) {
  if (!detail.gauge) {
    return 'Trend unavailable';
  }

  const trend = capitalize(detail.gauge.trend);
  const delta =
    detail.gauge.delta24h !== null
      ? formatGaugeValue(detail.gauge.delta24h, detail.gauge.unit, '0')
      : null;
  return delta ? `${trend} (${delta})` : trend;
}

export function GaugeBandCard({ detail }: { detail: RiverDetailApiResult }) {
  const styles = useThemedStyles(createStyles);
  const model = gaugeBandVisualModel(detail, styles);

  if (!model) {
    return null;
  }

  return (
    <View style={styles.gaugeBandPanel}>
      <View style={styles.gaugeBandHeader}>
        <View style={styles.gaugeBandTitleWrap}>
          <Text style={styles.gaugeBandKicker}>Gauge band</Text>
          <Text style={styles.gaugeBandStatus}>{model.statusLabel}</Text>
          <Text style={styles.gaugeBandRange} numberOfLines={1}>
            Target {model.targetRangeLabel}
          </Text>
        </View>
        <View style={[styles.gaugeBandCurrentPill, model.markerTone]}>
          <Text style={styles.gaugeBandCurrentText}>{model.currentLabel}</Text>
        </View>
      </View>
      <View style={styles.gaugeBandMeter}>
        <View style={styles.gaugeBandTrack}>
          <View
            style={[
              styles.gaugeBandIdealSegment,
              {
                left: `${model.idealLeftPercent}%`,
                width: `${model.idealWidthPercent}%`,
              },
            ]}
          />
          <View
            style={[
              styles.gaugeBandMarker,
              model.markerTone,
              {
                left: `${model.currentPercent}%`,
              },
            ]}
          />
        </View>
        <View style={styles.gaugeBandLabels}>
          <Text style={styles.gaugeBandLabel} numberOfLines={1}>{model.lowLabel}</Text>
          <Text style={[styles.gaugeBandLabel, styles.gaugeBandLabelCenter]} numberOfLines={1}>{model.idealLabel}</Text>
          <Text style={[styles.gaugeBandLabel, styles.gaugeBandLabelRight]} numberOfLines={1}>{model.highLabel}</Text>
        </View>
      </View>
    </View>
  );
}

export function GaugeSourceActions({ detail }: { detail: RiverDetailApiResult }) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const sourceUrl = detail.river.gaugeSource.detailUrl;
  const hydrographUrl = detail.river.gaugeSource.hydrographUrl;

  if (!sourceUrl && !hydrographUrl) {
    return null;
  }

  return (
    <View style={styles.sourceActionsPanel}>
      <View style={styles.sourceActionsCopy}>
        <Text style={styles.sourceActionsTitle}>Verify the gauge</Text>
        <Text style={styles.sourceActionsText} numberOfLines={2}>
          {detail.river.gaugeSource.display.shortLabel || detail.river.gaugeSource.display.label}
        </Text>
      </View>
      <View style={styles.sourceActionsButtons}>
        {sourceUrl ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Open gauge source" style={styles.sourceActionButton} onPress={() => openGaugeSource(detail, sourceUrl, 'detail')}>
            <MaterialCommunityIcons name="open-in-new" color={colors.accent} size={16} />
            <Text style={styles.sourceActionText}>Source</Text>
          </Pressable>
        ) : null}
        {hydrographUrl ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Open gauge graph" style={styles.sourceActionButton} onPress={() => openGaugeSource(detail, hydrographUrl, 'hydrograph')}>
            <MaterialCommunityIcons name="chart-line" color={colors.accent} size={16} />
            <Text style={styles.sourceActionText}>Graph</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

export function GaugeTrendChart({ detail }: { detail: RiverDetailApiResult }) {
  const styles = useThemedStyles(createStyles);
  const chartRef = useRef<ScrollView>(null);
  const { fontScale } = useWindowDimensions();
  const unit = detail.gauge?.unit ?? detail.river.gaugeSource.unit;
  const samples = (detail.gauge?.recentSamples ?? []).slice(-10);

  if (samples.length === 0) {
    return <Text style={styles.emptyText}>Recent gauge samples are unavailable right now.</Text>;
  }

  const values = samples.map((sample) => sample.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(max - min, 1);

  return (
    <View style={styles.gaugeChartWrap}>
      <View style={styles.gaugeSummaryRow}>
        <GaugeSummaryPill
          label={detail.river.gaugeSource.display.primaryMetricLabel || 'Current gauge'}
          value={detail.gauge ? formatGaugeValue(detail.gauge.current, detail.gauge.unit) : 'No reading'}
        />
        <GaugeSummaryPill
          label={detail.river.gaugeSource.unit === 'cfs' ? '24h flow change' : '24h gauge change'}
          value={
            detail.gauge?.delta24h !== null && detail.gauge
              ? formatGaugeValue(detail.gauge.delta24h, detail.gauge.unit, '0')
              : 'Unavailable'
          }
        />
      </View>

      <Text style={styles.gaugeChartHint}>Swipe to view readings. Times are shown in local time.</Text>
      <ScrollView horizontal ref={chartRef} contentContainerStyle={styles.gaugeChart}
        onContentSizeChange={() => chartRef.current?.scrollToEnd({ animated: false })}>
        {samples.map((sample, index) => {
          const normalized = (sample.value - min) / span;
          const height = 26 + normalized * 96;
          const isLatest = index === samples.length - 1;
          return (
            <View key={`${sample.observedAt}-${index}`} style={[styles.gaugeColumn, { width: Math.ceil(72 * fontScale) }]}
              accessible accessibilityLabel={`${new Date(sample.observedAt).toLocaleString('en-US')}, ${formatGaugeValue(sample.value, unit)}${isLatest ? ', latest reading' : ''}`}>
              <Text style={[styles.gaugeValue, isLatest ? styles.gaugeValueLatest : null]}>
                {compactGaugeSample(sample.value, unit)}
              </Text>
              <View style={styles.gaugeBarTrack}>
                <View
                  style={[
                    styles.gaugeBar,
                    { height },
                    isLatest ? styles.gaugeBarLatest : null,
                  ]}
                />
              </View>
              <Text style={styles.gaugeTime} numberOfLines={1}>{formatShortTime(sample.observedAt)}</Text>
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

function GaugeSummaryPill({ label, value }: { label: string; value: string }) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.gaugeSummaryPill}>
      <Text style={styles.gaugeSummaryLabel}>{label}</Text>
      <Text style={styles.gaugeSummaryValue}>{value}</Text>
    </View>
  );
}

function openGaugeSource(detail: RiverDetailApiResult, url: string, target: 'detail' | 'hydrograph') {
  trackAppEvent('gauge_source_opened', {
    slug: detail.river.slug,
    provider: detail.river.gaugeSource.provider,
    target,
  });
  void openExternalUrl(url, target === 'detail' ? 'Gauge source' : 'Hydrograph');
}

export function trendSubvalue(detail: RiverDetailApiResult) {
  if (!detail.gauge) {
    return 'Recent samples unavailable';
  }

  if (detail.gauge.changePercent24h !== null) {
    return `${formatPercent(detail.gauge.changePercent24h)} over 24h`;
  }

  if (detail.gauge.delta24h !== null) {
    return `${formatGaugeValue(detail.gauge.delta24h, detail.gauge.unit, '0')} over 24h`;
  }

  return '24h change unavailable';
}

function formatShortTime(value: string) {
  const parsed = new Date(value);
  if (!Number.isFinite(parsed.getTime())) {
    return '--';
  }

  return parsed.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
}

function compactGaugeSample(value: number, unit: RiverDetailApiResult['river']['gaugeSource']['unit']) {
  if (unit === 'ft') {
    return value.toFixed(2).replace(/\.00$/, '');
  }

  const rounded = Math.round(value);
  if (rounded >= 1000) {
    return `${(rounded / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  }

  return `${rounded}`;
}

function gaugeBandVisualModel(detail: RiverDetailApiResult, styles: ReturnType<typeof createStyles>): GaugeBandVisualModel | null {
  const gauge = detail.gauge;
  const unit = detail.river.gaugeSource.unit;
  const { idealMin, idealMax, tooLow, tooHigh, thresholdModel } = detail.river.profile;

  if (
    !gauge ||
    thresholdModel !== 'two-sided' ||
    typeof idealMin !== 'number' ||
    typeof idealMax !== 'number' ||
    idealMax <= idealMin
  ) {
    return null;
  }

  const idealSpan = Math.max(idealMax - idealMin, 1);
  const nonnegativeDischarge = unit === 'cfs';
  const inferredLow = typeof tooLow === 'number' && tooLow < idealMin ? tooLow : idealMin - idealSpan * 0.75;
  const lowEdge = nonnegativeDischarge ? Math.max(0, inferredLow) : inferredLow;
  const highEdge = typeof tooHigh === 'number' && tooHigh > idealMax ? tooHigh : idealMax + idealSpan * 0.75;
  const rawMin = Math.min(lowEdge, idealMin, gauge.current);
  const rawMax = Math.max(highEdge, idealMax, gauge.current);
  const domainSpan = Math.max(rawMax - rawMin, 1);
  const paddedMin = rawMin - domainSpan * 0.05;
  const domainMin = nonnegativeDischarge ? Math.max(0, paddedMin) : paddedMin;
  const domainMax = rawMax + domainSpan * 0.05;
  const domain = Math.max(domainMax - domainMin, 1);
  const percent = (value: number) => clampToRange(((value - domainMin) / domain) * 100, 0, 100);

  return {
    currentPercent: percent(gauge.current),
    idealLeftPercent: percent(idealMin),
    idealWidthPercent: Math.max(percent(idealMax) - percent(idealMin), 8),
    currentLabel: formatGaugeValue(gauge.current, gauge.unit),
    statusLabel: gaugeBandStatusLabel(detail, idealMin, idealMax),
    targetRangeLabel: `${formatGaugeValue(idealMin, unit)} to ${formatGaugeValue(idealMax, unit)}`,
    lowLabel: formatGaugeValue(lowEdge, unit),
    idealLabel: 'Target',
    highLabel: formatGaugeValue(highEdge, unit),
    markerTone: gaugeBandMarkerTone(detail.gaugeBand, styles),
  };
}

function gaugeBandStatusLabel(detail: RiverDetailApiResult, idealMin: number, idealMax: number) {
  const current = detail.gauge?.current;

  if (typeof current !== 'number') {
    return detail.gaugeBandLabel;
  }

  if (current < idealMin) {
    return 'Below target band';
  }

  if (current > idealMax) {
    return 'Above target band';
  }

  const position = (current - idealMin) / Math.max(idealMax - idealMin, 1);

  if (position < 0.35) {
    return 'Low side of target';
  }

  if (position > 0.65) {
    return 'High side of target';
  }

  return 'Middle of target';
}

function gaugeBandMarkerTone(gaugeBand: RiverDetailApiResult['gaugeBand'], styles: ReturnType<typeof createStyles>) {
  if (gaugeBand === 'too-low' || gaugeBand === 'too-high') {
    return styles.conditionSkip;
  }

  if (gaugeBand === 'low-shoulder' || gaugeBand === 'high-shoulder' || gaugeBand === 'minimum-met') {
    return styles.conditionWatch;
  }

  return styles.conditionGood;
}

function clampToRange(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

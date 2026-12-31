import Svg, { Circle, Line } from 'react-native-svg';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { hourlyWeatherConditionKind, buildHourlyWeatherTimingViewModel, type HourlyWeatherPoint, type HourlyWeatherRisk, type HourlyWeatherTimingViewModel, type RiverDetailApiResult } from '@paddletoday/api-contract';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View, type ViewStyle } from 'react-native';
import { openExternalUrl } from '../lib/external-links';
import { formatPercent, formatTemperature, normalizeApiText } from '../lib/format';
import { temperatureTrace, weatherChanges, weatherHourLabel, type currentWeatherView } from '../lib/weather-view';
import { radius, spacing, type AppColors } from '../theme/tokens';
import { useAppTheme, useThemedStyles } from '../theme/theme-provider';
import { useReducedMotion } from '../hooks/use-reduced-motion';
import { AppButton } from './app-button';

function ForecastHours({ reference, step, compact, children }: {
  reference: boolean;
  step: number;
  compact?: boolean;
  children: ReactNode;
}) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const reducedMotion = useReducedMotion();
  const scroll = useRef<ScrollView>(null);
  const offset = useRef(0);
  const [width, setWidth] = useState(0);
  const [content, setContent] = useState(0);
  const [edges, setEdges] = useState({ first: true, last: false });
  const limit = Math.max(0, content - width);

  function track(x: number, end: number) {
    offset.current = x;
    const first = x <= 1, last = x >= end - 1;
    setEdges(prev => prev.first === first && prev.last === last ? prev : { first, last });
  }

  useEffect(() => {
    track(Math.min(offset.current, limit), limit);
  }, [limit]);

  function arrow(back: boolean) {
    const disabled = back ? edges.first : edges.last;
    const page = Math.max(1, Math.floor((width + spacing.sm) / step)) * step;
    return (
      <Pressable style={styles.hourControl} accessibilityRole="button"
        accessibilityLabel={back ? 'Show earlier forecast hours' : 'Show later forecast hours'}
        disabled={disabled} accessibilityState={{ disabled }}
        onPress={() => {
          const next = offset.current + (back ? -page : page);
          // The temperature trace can extend a few pixels beyond the final card on web.
          if (!back && next >= limit - 1) scroll.current?.scrollToEnd({ animated: !reducedMotion });
          else scroll.current?.scrollTo({ x: Math.max(0, next), animated: !reducedMotion });
        }}>
        <MaterialCommunityIcons name={back ? 'chevron-left' : 'chevron-right'} size={23}
          color={disabled ? colors.textMuted : colors.accentDeep} style={disabled && { opacity: 0.4 }} />
      </Pressable>
    );
  }

  return (
    <View style={styles.forecastHours}>
      <View style={styles.hoursHeader}>
        <View style={styles.hoursTitle}>
          <Text accessibilityRole="header" style={styles.forecastLabel}>{reference ? 'Hourly reference' : 'Hourly forecast'}</Text>
          {compact ? <Text style={styles.hoursKey}>Temperature · Precipitation · Wind</Text> : null}
        </View>
        {width > 0 && limit > 1 ? <View style={styles.hourArrows}>{arrow(true)}{arrow(false)}</View> : null}
      </View>
      <ScrollView ref={scroll} horizontal showsHorizontalScrollIndicator scrollEventThrottle={32}
        contentContainerStyle={styles.weatherStrip} testID="forecast-hours"
        onLayout={event => setWidth(event.nativeEvent.layout.width)}
        onContentSizeChange={setContent}
        onScroll={({ nativeEvent }) => track(nativeEvent.contentOffset.x, nativeEvent.contentSize.width - nativeEvent.layoutMeasurement.width)}>
        {children}
      </ScrollView>
    </View>
  );
}

function TemperatureLine({ sample, step, color }: {
  sample?: ReturnType<typeof temperatureTrace>[number];
  step: number;
  color: string;
}) {
  if (!sample) return null;
  const y = (position: number) => position * 36 / 26;
  return (
    <View accessible={false} pointerEvents="none" style={{ alignSelf: 'center', width: step, height: 36 }}>
      <Svg width={step} height={36}>
        {sample.y != null ? <>
          {sample.left != null ? <Line x1={0} y1={y(sample.left)} x2={step / 2} y2={y(sample.y)} stroke={color} strokeWidth={3} /> : null}
          {sample.right != null ? <Line x1={step / 2} y1={y(sample.y)} x2={step} y2={y(sample.right)} stroke={color} strokeWidth={3} /> : null}
          <Circle cx={step / 2} cy={y(sample.y)} r={4.5} fill={color} />
        </> : null}
      </Svg>
    </View>
  );
}

function PrecipitationBar({ chance, color }: { chance?: number | null; color: string }) {
  const width = chance != null && Number.isFinite(chance) ? Math.max(0, Math.min(100, chance)) : null;
  return (
    <View accessible={false} pointerEvents="none" style={{ width: '100%', height: 5 }}>
      {width != null ? <>
        <View style={{ ...StyleSheet.absoluteFillObject, backgroundColor: color, opacity: 0.16, borderRadius: 3 }} />
        <View testID="precipitation-bar" style={{ backgroundColor: color, borderRadius: 3, height: 5, width: `${width}%` }} />
      </> : null}
    </View>
  );
}

function useForecastColor(reference: boolean) {
  const { colors, colorScheme } = useAppTheme();
  return reference ? colors.textMuted : colorScheme === 'dark' ? '#A8DBFF' : '#185D88';
}

export function HourlyWeatherStrip({ view }: { view: ReturnType<typeof currentWeatherView> }) {
  const styles = useThemedStyles(createStyles);
  const { fontScale } = useWindowDimensions();
  const [expandedTime, setExpandedTime] = useState<string | null>(null);
  const points = (view.weather?.todayHourly ?? []).slice(0, 10);
  const sky = useForecastColor(view.reference);
  const trace = view.reference ? [] : temperatureTrace(points);
  const expanded = points.find(point => point.time === expandedTime);
  const cellWidth = 148 * Math.max(1, fontScale);

  if (points.length === 0) {
    return <Text style={styles.emptyText}>Hourly weather is unavailable right now.</Text>;
  }

  return (
    <View style={{ gap: spacing.sm }}>
      <ForecastHours key={points[0].time} reference={view.reference} step={cellWidth + spacing.sm}>
        {points.map((point, index) => (
          <View key={`${point.time}-${index}`} style={[
            styles.weatherCard,
            { width: cellWidth },
            index === 0 && !view.reference ? styles.weatherCardCurrent : null,
          ]}>
            <Text style={styles.weatherHour}>{weatherHourLabel(point.time, view.reference, view.now)}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <MaterialCommunityIcons name={forecastIcon(point)} accessible={false} color={sky} size={26} />
              <Text style={styles.weatherTemp}>{formatTemperature(point.temperatureF, '--')}</Text>
            </View>
            <TemperatureLine sample={trace[index]} step={cellWidth + spacing.sm} color={sky} />
            <Text style={styles.weatherCondition} accessibilityLabel={normalizeApiText(point.conditionLabel || 'Mixed')} textBreakStrategy="simple">
              {compactWeatherDescription(point.conditionLabel || 'Mixed')}
            </Text>
            <PrecipitationBar chance={point.precipProbability} color={sky} />
            <Text style={styles.weatherMeta}>
              {typeof point.precipProbability === 'number' && Number.isFinite(point.precipProbability) ? `${formatPercent(point.precipProbability)} rain` : 'Rain chance unavailable'}
            </Text>
            <Text style={styles.weatherMeta}>
              {typeof point.windMph === 'number' && Number.isFinite(point.windMph) ? `${Math.round(point.windMph)} mph wind` : 'Wind unavailable'}
            </Text>
            <AppButton label={expandedTime === point.time ? 'Hide details' : 'Details'} variant="secondary" expanded={expandedTime === point.time} style={{ minHeight: 48 }}
              accessibilityLabel={`${expandedTime === point.time ? 'Hide' : 'Show'} full forecast for ${weatherHourLabel(point.time, view.reference, view.now)}`}
              onPress={() => setExpandedTime(current => current === point.time ? null : point.time)} />
          </View>
        ))}
      </ForecastHours>
      {expanded ? <Text style={styles.aboutRouteText} accessibilityLiveRegion="polite">
        {weatherHourLabel(expanded.time, view.reference, view.now)}: {normalizeApiText(expanded.conditionLabel || 'Mixed')}
      </Text> : null}
    </View>
  );
}

function compactWeatherDescription(value: string) {
  const text = normalizeApiText(value).toLowerCase()
    .replace(/\bthunderstorms\b/g, 'storms')
    .replace(/\band\b/g, '+');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function WeatherDecisionCard({ view, refreshing, onRefresh }: { view: ReturnType<typeof currentWeatherView>; refreshing: boolean; onRefresh: () => void }) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const model = buildHourlyWeatherTimingViewModel(view.weather);

  if (!model) {
    return <View style={styles.weatherDecisionPanel}>
      <Text style={styles.weatherDecisionTitle}>Hourly forecast unavailable</Text>
      <Text style={styles.weatherDecisionText}>This update has no hourly forecast to help time your trip.</Text>
      <AppButton label="Refresh weather" variant="secondary" busy={refreshing} busyLabel="Refreshing weather…" onPress={onRefresh} />
    </View>;
  }

  const badge = mobileWeatherDecisionBadge(model, styles);

  return (
    <View style={styles.weatherDecisionPanel}>
      <View style={styles.weatherDecisionHeader}>
        <View style={styles.weatherDecisionTitleWrap}>
          <Text style={styles.weatherDecisionKicker}>{view.reference ? 'Weather reference' : 'Paddle window'}</Text>
          <Text style={styles.weatherDecisionTitle}>{view.reference ? 'Current paddle window unavailable' : model.title}</Text>
        </View>
        <View style={[styles.weatherDecisionBadge, view.reference ? { backgroundColor: colors.textMuted } : badge.style]}>
          <MaterialCommunityIcons name={view.reference ? 'history' : badge.icon} color={colors.onAccent} size={15} />
          <Text style={styles.weatherDecisionBadgeText}>{view.reference ? 'Reference' : model.badgeLabel}</Text>
        </View>
      </View>
      <Text style={styles.weatherDecisionText}>{view.reference ? 'These weather values do not establish a current launch window. Refresh the forecast before timing your trip.' : model.summary}</Text>
      {view.reference ? <AppButton label="Refresh weather" variant="secondary" busy={refreshing} busyLabel="Refreshing weather…" onPress={onRefresh} /> : null}
      <WeatherTrajectory view={view} model={model} />
    </View>
  );
}

function forecastIcon(point: HourlyWeatherPoint): keyof typeof MaterialCommunityIcons.glyphMap {
  const kind = hourlyWeatherConditionKind(point);
  if ((kind === 'clear' || kind === 'mixed') && /partly|mostly sunny/i.test(point.conditionLabel || '')) {
    return point.isDaytime === false ? 'weather-night-partly-cloudy' : 'weather-partly-cloudy';
  }
  switch (kind) {
    case 'storm': return 'weather-lightning';
    case 'cold': return 'weather-snowy';
    case 'rain': return 'weather-rainy';
    case 'clear': return point.isDaytime === false ? 'weather-night' : 'weather-sunny';
    default: return /fog|mist/i.test(point.conditionLabel || '') ? 'weather-fog' : 'weather-cloudy';
  }
}

export function WeatherTrajectory({ view, model = buildHourlyWeatherTimingViewModel(view.weather) }: {
  view: ReturnType<typeof currentWeatherView>;
  model?: HourlyWeatherTimingViewModel | null;
}) {
  const styles = useThemedStyles(createStyles);
  const sky = useForecastColor(view.reference);
  const { colors } = useAppTheme();
  const { fontScale, width } = useWindowDimensions();
  if (!model) return null;
  const changes = weatherChanges(view);
  const columns = width >= 360 ? 4 : 3;
  const cellWidth = view.reference ? 128 : Math.max(68, Math.min(100, (width - 56 - (columns - 1) * spacing.sm) / columns));
  const trace = view.reference ? [] : temperatureTrace(model.points);
  const step = cellWidth * Math.max(1, fontScale) + spacing.sm;
  const twoLines = model.points.some(p => weatherHourLabel(p.time, false, view.now).length > 9);
  return (
    <View testID="weather-trajectory" style={{ gap: spacing.sm }}>
      <ForecastHours key={model.points[0].time} reference={view.reference} step={step} compact>
        {model.points.map((point, index) => {
          const sample = trace[index];
          const risk = point.risk;
          const riskVisual = mobileHourlyWeatherRiskVisual(risk, colors);
          const hour = weatherHourLabel(point.time, view.reference, view.now);
          const temperature = formatTemperature(point.temperatureF, '—');
          const precip = formatPercent(point.precipProbability, 'Rain chance unavailable');
          const wind = typeof point.windMph === 'number' && Number.isFinite(point.windMph)
            ? Math.round(point.windMph) + ' mph' : 'Wind unavailable';
          return (
            <View
              key={point.time + '-' + index}
              accessible
              accessibilityLabel={[view.reference ? 'Saved forecast' : 'Forecast', hour, point.conditionLabel, formatTemperature(point.temperatureF, 'Temperature unavailable'),
                'Precipitation ' + precip, 'Wind ' + wind, !view.reference && risk.level !== 'clear' ? risk.level : null].filter(Boolean).join(', ')}
              style={[
                styles.weatherTimelineCell,
                { width: cellWidth * Math.max(1, fontScale) },
                !view.reference && index === 0 ? styles.weatherTimelineCellCurrent : null,
                !view.reference && risk.level === 'watch' ? styles.weatherTimelineCellWatch : null,
                !view.reference && risk.level === 'skip' ? styles.weatherTimelineCellSkip : null,
              ]}
            >
              <Text style={[styles.weatherTimelineHour, twoLines && { minHeight: 32 * Math.max(1, fontScale) }]}>{hour}</Text>
              <MaterialCommunityIcons name={risk.kind === 'clear' ? forecastIcon(point) : riskVisual.icon}
                color={view.reference ? colors.textMuted : risk.kind === 'clear' ? sky : riskVisual.color} size={25} />
              <Text style={styles.timelineTemperature}>{temperature}</Text>
              <TemperatureLine sample={sample} step={step} color={sky} />
              <PrecipitationBar chance={point.precipProbability} color={sky} />
              <Text style={styles.weatherTimelineRain}>{precip}</Text>
              <Text style={styles.weatherTimelineWind}>{wind}</Text>
            </View>
          );
        })}
      </ForecastHours>
      {changes ? <Text style={styles.weatherDecisionText}>{changes}</Text> : null}
    </View>
  );
}

export function WinterEvidence({ winter }: { winter: NonNullable<RiverDetailApiResult['winter']> }) {
  const styles = useThemedStyles(createStyles);
  // The route overview already shows the full warning above the tabs.
  if (!winter.source && !winter.evidenceAt) return null;
  return (
    <View style={styles.weatherDecisionPanel}>
      <Text style={styles.weatherDecisionKicker}>Winter observations</Text>
      {winter.source && !winter.source.startsWith('https://') ? <Text style={styles.weatherDecisionText}>{winter.source}</Text> : null}
      {winter.evidenceAt ? <Text style={styles.weatherDecisionText}>Observed {new Date(winter.evidenceAt).toLocaleString()}</Text> : null}
      {winter.source?.startsWith('https://') ? <AppButton label="View source report" variant="secondary" onPress={() => void openExternalUrl(winter.source!)} /> : null}
    </View>
  );
}

function mobileWeatherDecisionBadge(model: HourlyWeatherTimingViewModel, styles: ReturnType<typeof createStyles>): {
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  style: ViewStyle;
} {
  if (model.tone === 'open') {
    return { icon: 'check-circle', style: styles.weatherDecisionBadgeGood };
  }
  if (model.badgeKind === 'storm') {
    return { icon: 'weather-lightning', style: model.tone === 'watch' ? styles.weatherDecisionBadgeWatch : styles.weatherDecisionBadgeSkip };
  }
  if (model.badgeKind === 'clock') {
    return { icon: 'clock-outline', style: styles.weatherDecisionBadgeWatch };
  }
  return { icon: 'alert-circle', style: styles.weatherDecisionBadgeSkip };
}

function mobileHourlyWeatherRiskVisual(risk: HourlyWeatherRisk, colors: AppColors): {
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  color: string;
} {
  if (risk.kind === 'unknown') {
    return { icon: 'help-circle-outline', color: colors.textMuted };
  }
  if (risk.kind === 'storm') {
    return { icon: 'weather-lightning', color: colors.noGo };
  }
  if (risk.kind === 'rain') {
    return {
      icon: risk.level === 'skip' ? 'weather-pouring' : 'weather-rainy',
      color: risk.level === 'skip' ? colors.noGo : colors.fair,
    };
  }
  if (risk.kind === 'wind') {
    return {
      icon: 'weather-windy',
      color: risk.level === 'skip' ? colors.noGo : colors.fair,
    };
  }
  return { icon: 'weather-partly-cloudy', color: colors.accent };
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  aboutRouteText: {
    color: colors.text,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '700',
  },
  forecastHours: { gap: spacing.sm },
  hoursHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  hoursTitle: { flex: 1, gap: 2 },
  forecastLabel: { color: colors.text, fontWeight: '700', fontSize: 14 },
  hoursKey: { color: colors.textMuted, fontSize: 12 },
  hourArrows: { flexDirection: 'row', backgroundColor: colors.surfaceStrong, borderRadius: radius.pill },
  hourControl: { width: 44, height: 44, justifyContent: 'center', alignItems: 'center' },
  weatherStrip: { gap: spacing.sm },
  weatherCard: {
    width: 148,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: 5,
    borderWidth: 1,
    borderColor: colors.border,
  },
  weatherCardCurrent: {
    backgroundColor: colors.accentSoft,
    borderColor: colors.accentBorder,
  },
  weatherHour: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '800',
  },
  weatherTemp: {
    color: colors.text,
    fontSize: 22,
    fontWeight: '700',
  },
  weatherCondition: {
    color: colors.text,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
    minHeight: 36,
  },
  weatherMeta: {
    color: colors.textMuted,
    fontSize: 12,
  },
  weatherDecisionPanel: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.lg,
    gap: spacing.sm,
  },
  weatherDecisionHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  weatherDecisionTitleWrap: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  weatherDecisionKicker: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  weatherDecisionTitle: {
    color: colors.text,
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '700',
  },
  weatherDecisionText: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 18,
  },
  weatherDecisionBadge: {
    minHeight: 30,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 7,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  weatherDecisionBadgeGood: {
    backgroundColor: colors.strong,
  },
  weatherDecisionBadgeWatch: {
    backgroundColor: colors.fair,
  },
  weatherDecisionBadgeSkip: {
    backgroundColor: colors.noGo,
  },
  weatherDecisionBadgeText: {
    color: colors.onAccent,
    fontSize: 11,
    fontWeight: '700',
  },
  weatherTimelineCell: {
    minHeight: 92,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingVertical: spacing.sm,
    paddingHorizontal: 4,
    alignItems: 'center',
    gap: 4,
  },
  weatherTimelineCellCurrent: {
    borderColor: colors.accentBorder,
    backgroundColor: colors.accentSoft,
  },
  weatherTimelineCellWatch: {
    borderColor: 'rgba(138, 106, 42, 0.46)',
    backgroundColor: colors.fairSoft,
  },
  weatherTimelineCellSkip: {
    borderColor: 'rgba(140, 74, 54, 0.5)',
    backgroundColor: colors.noGoSoft,
  },
  weatherTimelineHour: {
    textAlign: 'center', lineHeight: 16,
    color: colors.text,
    fontSize: 12,
    fontWeight: '700',
  },
  timelineTemperature: { color: colors.text, fontSize: 18, fontWeight: '700' },
  weatherTimelineRain: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '700',
  },
  weatherTimelineWind: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '700',
  },
  emptyText: {
    color: colors.textMuted,
    fontSize: 14,
    lineHeight: 20,
  },
});

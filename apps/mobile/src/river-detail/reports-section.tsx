import { useState } from 'react';
import { type ApprovedCommunityPhoto, type ApprovedTripReport } from '@paddletoday/api-contract';
import { useRouter } from 'expo-router';
import type { useSectionRetry } from './use-section-retry';
import { Image, Pressable, ScrollView, Text, View } from 'react-native';
import { type useRouteCommunityQuery } from '../api/queries';
import { AppRefreshNotice } from '../components/app-state';
import { RoutePhotoFallback } from '../components/route-photo-fallback';
import { SectionCard } from '../components/section-card';
import { resolveApiUrl } from '../lib/api-base-url';
import { normalizeApiText } from '../lib/format';
import { openExternalUrl } from '../lib/external-links';
import { trackAppEvent } from '../lib/observability';
import { useThemedStyles } from '../theme/theme-provider';
import { createStyles } from './styles';
import { ageLabel } from './detail-format';

export function ReportsSection({ communityQuery, riverSlug, reportSubmitting, hasReportChanges, setReportSheetVisible, retry, sectionContentYRef }: {
  communityQuery: ReturnType<typeof useRouteCommunityQuery>;
  riverSlug: string;
  reportSubmitting: boolean;
  hasReportChanges: boolean;
  setReportSheetVisible: (visible: boolean) => void;
  sectionContentYRef: { current: number };
  retry: ReturnType<typeof useSectionRetry>;
}) {
  const router = useRouter();
  const styles = useThemedStyles(createStyles);
  const community = communityQuery.data ?? null;
  const communityReports = community?.reports ?? [];
  const communityPhotos = community?.photos ?? [];
  return (
    <View
      style={styles.reportSectionStack}
      onLayout={(event) => {
        sectionContentYRef.current = event.nativeEvent.layout.y;
      }}
    >
      <SectionCard
        title="Community reports"
        subtitle={
          communityReports.length > 0
            ? `${communityReports.length} approved reports about the route and access.`
            : communityQuery.isError || retry.retrying
              ? 'Community reports are unavailable right now.'
              : communityQuery.isLoading
              ? 'Loading approved paddler reports.'
              : 'No approved reports yet.'
        }
      >
        <AppRefreshNotice
          isError={communityQuery.isError || retry.retrying}
          retrying={communityQuery.isFetching}
          dataUpdatedAt={communityQuery.dataUpdatedAt}
          label={community ? 'Showing the last available community update.' : 'Photos and reports could not be loaded. Please try again.'}
          actionLabel="Retry community reports"
          onRetry={retry.retry}
        />
        {communityPhotos.length > 0 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.communityPhotoStrip}>
            {communityPhotos.slice(0, 6).map((photo) => (
              <CommunityPhotoCard key={photo.id} photo={photo} />
            ))}
          </ScrollView>
        ) : null}
        {communityReports.length > 0 ? (
          <View style={styles.communityReportList}>
            {communityReports.slice(0, 3).map((report) => (
              <CommunityReportCard key={report.id} report={report} />
            ))}
          </View>
        ) : (
          <Text style={styles.emptyText}>
            {communityQuery.isError
              ? 'Approved community notes could not be loaded right now.'
              : communityQuery.isLoading
                ? 'Loading photos and trip reports…'
              : 'Photos and trip reports will show up here after approval.'}
          </Text>
        )}
      </SectionCard>

      <View style={styles.reportCta}>
        <View style={styles.reportCtaCopy}>
          <Text style={styles.reportCtaTitle}>Contribute route photos</Text>
          <Text style={styles.reportCtaText}>
            Add access, condition, and route photos with an optional caption. Photos are reviewed before publishing.
          </Text>
        </View>
        <Pressable
          style={styles.reportCtaButton}
          accessibilityRole="button"
          accessibilityLabel="Contribute route photos"
          onPress={() => {
            trackAppEvent('route_photo_contribution_started', { slug: riverSlug, source: 'reports_section' });
            router.push({ pathname: '/contribute-photo/[slug]', params: { slug: riverSlug } });
          }}
        >
          <Text style={styles.reportCtaButtonText}>Photos</Text>
        </Pressable>
      </View>

      <View style={styles.reportCta}>
        <View style={styles.reportCtaCopy}>
          <Text style={styles.reportCtaTitle}>{reportSubmitting ? 'Report sending' : hasReportChanges ? 'Your unsent report' : 'Add a full report'}</Text>
          <Text style={styles.reportCtaText}>
            {reportSubmitting ? 'Your report is still sending. Open it to check the result.' : hasReportChanges ? 'Continue editing the report you started for this route.' : 'Send access notes, wood, pace, water level, or optional photos. We review reports before publishing.'}
          </Text>
        </View>
        <Pressable
          style={styles.reportCtaButton}
          accessibilityRole="button"
          accessibilityLabel={reportSubmitting ? 'View pending route report' : hasReportChanges ? 'Continue route report' : 'Send route report'}
          onPress={() => {
            trackAppEvent('route_report_started', { slug: riverSlug });
            setReportSheetVisible(true);
          }}
        >
          <Text style={styles.reportCtaButtonText}>{reportSubmitting ? 'View' : hasReportChanges ? 'Continue' : 'Report'}</Text>
        </Pressable>
      </View>
    </View>
  );
}

function CommunityPhotoCard({ photo }: { photo: ApprovedCommunityPhoto }) {
  const styles = useThemedStyles(createStyles);
  const imageUrl = resolveApiUrl(photo.src);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const description = normalizeApiText(photo.alt || photo.caption || 'Approved route photo');

  return (
    <Pressable
      style={styles.communityPhotoCard}
      onPress={() => void openExternalUrl(imageUrl, 'Community photo')}
      accessibilityRole="button"
      accessibilityLabel={`Open community photo: ${description}`}
    >
      {failedUrl === imageUrl ? (
        <View style={[styles.communityPhotoImage, { overflow: 'hidden' }]}><RoutePhotoFallback compact label="Photo unavailable" /></View>
      ) : <Image source={{ uri: imageUrl }} onError={() => setFailedUrl(imageUrl)} style={styles.communityPhotoImage} resizeMode="cover" />}
      <Text style={styles.communityPhotoCaption} numberOfLines={2}>
        {normalizeApiText(photo.caption || 'Approved route photo')}
      </Text>
      <Text style={styles.communityPhotoMeta} numberOfLines={1}>
        {photo.credit ? `Photo by ${photo.credit}` : 'Approved photo'}
      </Text>
    </Pressable>
  );
}

function CommunityReportCard({ report }: { report: ApprovedTripReport }) {
  const styles = useThemedStyles(createStyles);
  const metaBits = [formatTripDate(report.tripDate), sentimentLabel(report.sentiment), report.contributorName].filter(Boolean);

  return (
    <View style={styles.communityReportCard}>
      <View style={styles.communityReportHeader}>
        <Text style={styles.communityReportTitle}>{metaBits[0] || 'Recent paddle'}</Text>
        <Text style={styles.communityReportAge}>{ageLabel(report.approvedAt)}</Text>
      </View>
      {metaBits.length > 1 ? (
        <Text style={styles.communityReportMeta}>{metaBits.slice(1).join(' / ')}</Text>
      ) : null}
      <Text style={styles.communityReportBody}>{normalizeApiText(report.report)}</Text>
      {report.notes ? <Text style={styles.communityReportNotes}>{normalizeApiText(report.notes)}</Text> : null}
      {report.photos?.length ? (
        <Text style={styles.communityReportPhotos}>{report.photos.length} photo{report.photos.length === 1 ? '' : 's'} attached</Text>
      ) : null}
    </View>
  );
}

function formatTripDate(value: string) {
  if (!value) {
    return '';
  }

  const parsed = new Date(`${value}T12:00:00`);
  if (!Number.isFinite(parsed.getTime())) {
    return value;
  }

  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function sentimentLabel(value: string) {
  switch ((value || '').trim().toLowerCase()) {
    case 'great':
      return 'Great day';
    case 'good':
      return 'Good day';
    case 'mixed':
      return 'Mixed day';
    case 'rough':
      return 'Rough day';
    default:
      return '';
  }
}

import type { AccountStatus } from './account-status';

export function backupPresentation(status: AccountStatus | null, syncing: boolean, deletionPending: boolean, problem: string) {
  const summary = status?.summary;
  const last = summary?.lastSyncedAt;
  const timestamp = last && Number.isFinite(Date.parse(last))
    ? new Intl.DateTimeFormat(undefined, {
      month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit',
    }).format(new Date(last)) : null;
  if (deletionPending) return { title: 'Deletion pending', icon: 'account-clock-outline', timestamp: null, notice: '' } as const;
  if (syncing) return { title: 'Syncing…', icon: 'sync', timestamp, notice: '' } as const;
  if (problem) return { title: 'Backup interrupted', icon: 'cloud-alert-outline', timestamp, notice: problem } as const;
  if (summary?.conflicts || summary?.localOnlyDrafts) {
    return { title: 'Review backup', icon: 'cloud-alert-outline', timestamp, notice: '' } as const;
  }
  if (status?.backup === 'attention') {
    return { title: 'Backup interrupted', icon: 'cloud-alert-outline', timestamp,
      notice: 'Your last sync could not finish. Try again when you have a connection.' } as const;
  }
  if (status?.backup === 'paused') return { title: 'Backup paused', icon: 'cloud-off-outline', timestamp, notice: '' } as const;
  if (summary?.pending || status?.backup === 'pending') {
    return { title: 'Changes pending', icon: 'cloud-upload-outline', timestamp,
      notice: 'Some changes are still on this phone. Sync now or wait for automatic backup.' } as const;
  }
  if (status?.backup === 'complete' && timestamp) {
    return { title: 'Backup complete', icon: 'cloud-check-outline', timestamp, notice: '' } as const;
  }
  return { title: 'Backup unconfirmed', icon: 'cloud-question-outline', timestamp, notice: 'Sync now to check your backup.' } as const;
}

import { accountSyncStorage, type AccountSyncStorage, type AccountDeletionDocument } from '../lib/account-sync-storage';
import { tripStorage } from '../lib/trip-storage';
import { deleteFirebaseUser, firebaseUserExists } from './account-auth';

export interface DeletionDependencies {
  accounts: AccountSyncStorage;
  removeTrips(uid: string): Promise<boolean>;
  removeIdentity(uid: string): Promise<void>;
  identityExists(uid: string): Promise<boolean>;
}

function services(): DeletionDependencies {
  return {
    accounts: accountSyncStorage(),
    removeTrips: uid => tripStorage().deleteAccount(uid),
    removeIdentity: deleteFirebaseUser,
    identityExists: firebaseUserExists,
  };
}

export function deletionResponse(job: AccountDeletionDocument | null) {
  const deletionComplete = job?.status === 'completed' && !!job.completedAt;
  return {
    deletionRequested: !!job, deletionComplete, deleted: deletionComplete,
    deletionStatus: !job ? 'none' : deletionComplete ? 'complete' : job.status === 'completed' ? 'retry-needed' : job.status ?? 'requested',
  };
}

// One bounded batch per invocation. Identity removal and verification are
// idempotent, including a lost reply after deletion and before the terminal write.
export async function advanceDeletion(uid: string, deps = services()) {
  const { accounts } = deps;
  try {
    const job = await accounts.progress(uid, 'processing');
    if (job.status === 'completed') return 'completed';
    await accounts.tombstone(uid);
    if (!await deps.removeTrips(uid)) return 'processing';
    try { await deps.removeIdentity(uid); }
    catch (error) {
      if (!(error && typeof error === 'object' && 'code' in error && error.code === 'auth/user-not-found')) throw error;
    }
    if (await deps.identityExists(uid)) throw new Error('Identity still present');
    await accounts.completeDeletion(uid);
    return 'completed';
  } catch {
    await accounts.progress(uid, 'retry-needed');
    return 'retry-needed';
  }
}

export async function runDeletionMaintenance(deps = services()) {
  const stats = { processing: 0, completed: 0, retry: 0, oldestPendingSeconds: 0 };
  const scan = await deps.accounts.scanDeletions(async job => {
    const result = await advanceDeletion(job.uid, deps);
    if (result === 'completed') stats.completed++;
    else {
      if (result === 'processing') stats.processing++;
      else stats.retry++;
      stats.oldestPendingSeconds = Math.max(stats.oldestPendingSeconds, Math.floor((Date.now() - Date.parse(job.requestedAt)) / 1000));
    }
  });
  return { ...stats, ...scan };
}

import { timeAlertRun } from '../lib/alert-run-timing';
import { evaluateAreaNotifications } from '../lib/area-notification-evaluator';

timeAlertRun('area', evaluateAreaNotifications)
  .then((stats) => {
    if (stats.pushMode === 'invalid' || stats.pushDeferred || stats.failures || stats.uncertain || stats.unavailable) process.exitCode = 1;
    console.log('[area-notifications]', JSON.stringify(stats));
  })
  .catch(() => {
    console.error('[area-notifications] evaluation failed');
    process.exitCode = 1;
  });

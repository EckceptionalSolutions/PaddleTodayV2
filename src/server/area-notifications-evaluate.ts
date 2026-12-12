import { evaluateAreaNotifications } from '../lib/area-notification-evaluator';

evaluateAreaNotifications()
  .then((stats) => {
    if (stats.failures) process.exitCode = 1;
    console.log(`[area-notifications] evaluated ${stats.evaluated}, sent ${stats.sent}, failures ${stats.failures}, skipped ${stats.skipped}`);
  })
  .catch(() => {
    console.error('[area-notifications] evaluation failed');
    process.exitCode = 1;
  });

import { evaluateRiverAlerts } from '../lib/alert-evaluator';

async function main() {
  const stats = await evaluateRiverAlerts();
  if (stats.pushFailures || stats.emailFailures || stats.snapshotFailures) process.exitCode = 1;
  console.log(
    `[alerts] evaluated ${stats.evaluated}, triggered ${stats.triggered}, pending re-arm ${stats.pendingRearm}, reset ${stats.resetToBelow}, skipped ${stats.skipped}, email acceptances ${stats.emailsSent}, simulated ${stats.simulated}, snapshot failures ${stats.snapshotFailures}, push tickets ${stats.pushesSent}, failures ${stats.emailFailures + stats.pushFailures}`
  );
}

main().catch(() => {
  console.error('[alerts] evaluation failed');
  process.exitCode = 1;
});

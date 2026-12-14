import { timeAlertRun } from '../lib/alert-run-timing';
import { evaluateRiverAlerts } from '../lib/alert-evaluator';

async function main() {
  const stats = await timeAlertRun('threshold', evaluateRiverAlerts);
  if (stats.emailMode === 'invalid' || stats.pushMode === 'invalid' || stats.pushDeferred || stats.pushFailures || stats.emailFailures || stats.snapshotFailures || stats.uncertain || stats.recordingFailures) process.exitCode = 1;
  console.log(
    `[alerts] listed ${stats.listed}, evaluated ${stats.evaluated}, catalog holds ${stats.catalogHeld}, recorded ${stats.triggered}, recording failures ${stats.recordingFailures}, uncertain ${stats.uncertain}, recovered ${stats.recovered}, pending re-arm ${stats.pendingRearm}, reset ${stats.resetToBelow}, skipped ${stats.skipped}, email acceptances ${stats.emailsSent}, email mode ${stats.emailMode}, held ${stats.emailHeld}, simulated ${stats.simulated}, snapshot failures ${stats.snapshotFailures}, push tickets ${stats.pushesSent}, push mode ${stats.pushMode}, held ${stats.pushHeld}, deferred ${stats.pushDeferred}, failures ${stats.emailFailures + stats.pushFailures}`
  );
}

main().catch(() => {
  console.error('[alerts] evaluation failed');
  process.exitCode = 1;
});

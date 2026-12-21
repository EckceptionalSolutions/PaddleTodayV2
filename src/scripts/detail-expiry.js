import { assessmentDeadline, flowCheckExpired, expiredAssessmentMessage as expiredMessage } from '@paddletoday/api-contract';

function expiredDetail(result) {
  const keepWarning = ['skip', 'withheld'].includes(result.readiness?.status);
  return {
    ...result,
    score: null,
    rating: null,
    scoreBreakdown: null,
    explanation: keepWarning ? result.explanation : expiredMessage,
    readiness: keepWarning ? result.readiness : { status: 'withheld', label: 'Not enough data', reason: expiredMessage },
    liveData: {
      ...result.liveData,
      overall: result.liveData?.overall === 'offline' ? 'offline' : 'degraded',
      summary: expiredMessage,
    },
    outlooks: (result.outlooks ?? []).map(outlook => outlook.availability !== 'available' ? outlook : {
      ...outlook, availability: 'withheld', score: null, rating: null, scoreRange: null,
      explanation: outlook.winter?.reason ?? expiredMessage,
    }),
  };
}

// Cache hydration and a new response share one timer. On tab resume the
// browser may still be holding the timer, so recheck the same deadline.
export function createDetailRenderer(render) {
  let timer;
  let pending;

  function recheck() {
    if (!pending) return;
    clearTimeout(timer);
    const remaining = assessmentDeadline(pending) - Date.now();
    if (remaining > 0) {
      timer = setTimeout(recheck, Math.min(remaining, 2_147_483_647));
      return;
    }
    const result = pending;
    pending = undefined;
    render(expiredDetail(result));
  }

  function show(result) {
    clearTimeout(timer);
    pending = undefined;
    if (flowCheckExpired(result, Date.now())) return render(expiredDetail(result));
    pending = assessmentDeadline(result) === Infinity ? undefined : result;
    if (pending) {
      recheck();
      if (!pending) return;
    }
    render(result);
  }

  return { show, recheck };
}

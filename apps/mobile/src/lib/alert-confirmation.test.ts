import { expect, it } from 'vitest';
import { alertMutationMessage } from './alerts';

for (const method of ['email', 'push'] as const) {
  for (const threshold of ['good', 'strong'] as const) {
    it.each(['new', 'duplicate', 'reactivated'])('confirms a %s ' + threshold + ' ' + method + ' preference without promising delivery', state => {
      const response = {
        requestId: 'test', ok: true as const, duplicate: state === 'duplicate', reactivated: state === 'reactivated',
        alert: { id: 'test', threshold, riverSlug: 'river', deliveryMethod: method, lastState: 'below_threshold' as const },
      };
      const channel = method === 'push' ? 'phone' : 'email';
      const status = state === 'duplicate' ? 'already saved' : state === 'reactivated' ? 'saved again' : 'saved';
      expect(alertMutationMessage(response, threshold, method)).toBe(
        `${threshold === 'good' ? 'Good' : 'Strong'} ${channel} alert ${status}. Delivery is unconfirmed.`
      );
    });
  }
}

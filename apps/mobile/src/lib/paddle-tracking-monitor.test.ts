import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { observePaddleTracking } from './paddle-tracking-monitor';
const mocks = vi.hoisted(() => ({ recover: vi.fn(), checkpoint: vi.fn(), remove: vi.fn(), onState: vi.fn() }));
vi.mock('react-native', () => ({ AppState: { currentState: 'active', addEventListener: mocks.onState } }));
vi.mock('./paddle-tracking', () => ({ recoverPaddleTrackingSession: mocks.recover, checkpointPaddleTrackingSession: mocks.checkpoint }));
beforeEach(() => { vi.useFakeTimers(); vi.resetAllMocks(); mocks.onState.mockReturnValue({ remove: mocks.remove }); });
afterEach(() => vi.useRealTimers());

it('only checkpoints a recording and recovers on resume', async () => {
  mocks.recover.mockResolvedValueOnce(null).mockResolvedValueOnce({ status: 'recording' });
  mocks.checkpoint.mockResolvedValueOnce({ status: 'recording' }).mockResolvedValueOnce({ status: 'paused' });
  const receive = vi.fn();
  const stop = observePaddleTracking(receive);
  await vi.advanceTimersByTimeAsync(15_000);
  expect(mocks.checkpoint).not.toHaveBeenCalled();
  mocks.onState.mock.calls[0][1]('active');
  await vi.advanceTimersByTimeAsync(15_000);
  expect(mocks.checkpoint).toHaveBeenCalledTimes(2);
  expect(receive).toHaveBeenLastCalledWith({ status: 'paused' });
  stop();
  expect(mocks.remove).toHaveBeenCalledOnce();
});

it('ignores a recovery that finishes after unsubscribe', async () => {
  let finish!: (session: null) => void;
  mocks.recover.mockReturnValue(new Promise(resolve => { finish = resolve; }));
  const receive = vi.fn();
  const stop = observePaddleTracking(receive);
  stop();
  finish(null);
  await vi.advanceTimersByTimeAsync(3000);
  expect(receive).not.toHaveBeenCalled();
  expect(mocks.checkpoint).not.toHaveBeenCalled();
});

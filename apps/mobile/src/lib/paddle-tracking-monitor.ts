import { AppState } from 'react-native';
import { checkpointPaddleTrackingSession, recoverPaddleTrackingSession, type PaddleTrackingSession } from './paddle-tracking';

export function observePaddleTracking(receive: (session: PaddleTrackingSession | null) => void) {
  let generation = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  function cancel() {
    generation++;
    clearTimeout(timer);
  }
  async function refresh(recover: boolean, current: number) {
    const session = recover ? await recoverPaddleTrackingSession() : await checkpointPaddleTrackingSession();
    if (current !== generation) return;
    receive(session);
    if (session?.status === 'recording' && AppState.currentState === 'active') {
      timer = setTimeout(() => void refresh(false, current), 3000);
    }
  }
  void refresh(true, generation);
  const listener = AppState.addEventListener('change', state => {
    cancel();
    if (state === 'active') void refresh(true, generation);
  });
  return () => { cancel(); listener.remove(); };
}

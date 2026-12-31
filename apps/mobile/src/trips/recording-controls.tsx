import { Alert } from 'react-native';
import { type PaddleTrackingSession } from '../lib/paddle-tracking';
import { PaddleRecordingCard } from '../components/paddle-recording-card';

export function RecordingControls({ tracking, busy, isFallback, onOpen, onPause, onResume, onFinish, onDiscard }: {
  tracking: PaddleTrackingSession;
  busy: boolean;
  isFallback: boolean;
  onOpen?: () => void;
  onPause: () => void;
  onResume: () => void;
  onFinish: () => void;
  onDiscard: () => void;
}) {
  return <PaddleRecordingCard session={tracking} busy={busy} isFallback={isFallback}
    onPause={onPause} onResume={onResume} onFinish={() => {
      if (tracking.status === 'finished') { onFinish(); return; }
      Alert.alert('Finish this paddle?', 'Your track will be saved privately. You can add notes and photos afterward.', [
        { text: 'Keep open', style: 'cancel' }, { text: 'Finish & save', onPress: onFinish },
      ]);
    }}
    onDiscard={() => confirmDiscard(onDiscard)} onOpen={onOpen} />;
}

export function confirmDiscard(onDiscard: () => void) {
  Alert.alert('Discard this recording?', 'This removes the unsaved GPS track from this device.', [
    { text: 'Keep track', style: 'cancel' }, { text: 'Discard track', style: 'destructive', onPress: onDiscard },
  ]);
}

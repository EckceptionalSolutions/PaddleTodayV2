import { expect, it, vi } from 'vitest';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { feedbackExperienceDecision, markFeedbackPromptShown, markFeedbackSubmitted } from './feedback-usage';

vi.mock('@react-native-async-storage/async-storage', () => ({
  default: { getItem: vi.fn(), setItem: vi.fn() },
}));

const day = 86400000;
const now = 20000 * day;

it.each([
  [3 * day, 3, 3, true],
  [3 * day - 1, 3, 3, false],
  [3 * day, 2, 3, false],
  [3 * day, 3, 2, false],
] as const)('checks feedback eligibility at age %i ms, %i opens and %i actions', async (age, openCount, meaningfulActionCount, eligible) => {
  vi.mocked(AsyncStorage.getItem).mockResolvedValue(JSON.stringify({ firstOpenedAt: now - age, openCount, meaningfulActionCount }));
  expect((await feedbackExperienceDecision('qa', now)).showFeedback).toBe(eligible);
});

it('preserves the 30 day prompt and 120 day submission cooldowns', async () => {
  let state = JSON.stringify({ firstOpenedAt: now - 3 * day, openCount: 3, meaningfulActionCount: 3 });
  vi.mocked(AsyncStorage.getItem).mockImplementation(async () => state);
  vi.mocked(AsyncStorage.setItem).mockImplementation(async (_, value) => { state = value; });
  await markFeedbackPromptShown(now);
  expect((await feedbackExperienceDecision('qa', now + 30 * day - 1)).showFeedback).toBe(false);
  expect((await feedbackExperienceDecision('qa', now + 30 * day)).showFeedback).toBe(true);
  await markFeedbackSubmitted(now);
  expect((await feedbackExperienceDecision('qa', now + 120 * day - 1)).showFeedback).toBe(false);
  expect((await feedbackExperienceDecision('qa', now + 120 * day)).showFeedback).toBe(true);
});

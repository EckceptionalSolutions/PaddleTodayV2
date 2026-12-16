import { isTripPlan, type TripPlan } from '@paddletoday/api-contract';

export function validatePlan(editing: TripPlan) {
  if (!editing.route.name.trim()) throw new Error('Choose an app route or enter a custom route name.');
  if (!editing.title.trim()) throw new Error('Enter a name for this trip.');
  if (editing.launch && !editing.date) throw new Error('Choose a planned date for your launch time.');
  if (editing.expectedDate && (!editing.expected || !editing.date || editing.expectedDate < editing.date)) throw new Error('Choose a return time and a date on or after launch.');
  if ((editing.preparation?.note.length ?? 0) > 2000) throw new Error('Keep trip notes to 2,000 characters or fewer. Your existing details are kept until you save.');
  if (!isTripPlan(editing)) throw new Error('Check the dates, times, time zone, and optional group details before saving.');
}

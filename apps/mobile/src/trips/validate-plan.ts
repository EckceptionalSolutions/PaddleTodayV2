import { isTripPlan, tripTimeIssue, validTimeZone, validTripDate, validTripTime, type TripPlan } from '@paddletoday/api-contract';

type PlanIssue = { message: string; section?: 'schedule' | 'crew' | 'itinerary' };

export function planIssue(plan: TripPlan): PlanIssue | undefined {
  const { route, title, launch, date, timeZone, expectedDate, expected, preparation } = plan;
  if (!route.name.trim()) return { message: 'Enter a river or location, or choose a route.' };
  if (route.name.length > 240) return { message: 'Shorten the route name to 240 characters or fewer.' };
  if (route.putInName.length > 240 || route.takeOutName.length > 240) return { message: 'Keep each landing name within 240 characters.' };
  if (!title.trim() || title.length > 160) return { section: 'crew', message: 'Enter a trip name of 1 to 160 characters.' };
  if (launch && !date) return { message: 'Choose a planned date for your launch time.' };
  if (!validTripDate(date) || !validTripTime(launch)) return { message: 'Check the planned date and launch time.' };
  if (!validTimeZone(timeZone)) return { section: 'schedule', message: 'Enter a time zone such as America/Chicago.' };
  if (tripTimeIssue(date, launch, timeZone)) return { message: 'Choose a launch time outside the daylight saving clock change.' };
  if (!validTripTime(expected) || (expectedDate && (!validTripDate(expectedDate) || !expected || !date || expectedDate < date))) {
    return { section: 'schedule', message: 'Choose a return time and a date on or after launch.' };
  }
  if (tripTimeIssue(expectedDate || date, expected, timeZone)) return { section: 'schedule', message: 'Choose a return time outside the daylight saving clock change.' };
  if ((preparation?.note.length ?? 0) > 2000) return { message: 'Keep trip notes to 2,000 characters or fewer.' };
  const size = preparation?.groupSize;
  if (size != null && (!Number.isInteger(size) || size < 1 || size > 100)) return { section: 'crew', message: 'Enter a group size from 1 to 100.' };
  if (plan.itinerary.some(stop => !validTripTime(stop.time) || stop.location.length > 300 || stop.note.length > 2000)) {
    return { section: 'itinerary', message: 'Check stop times, meeting places (300 characters) and notes (2,000 characters).' };
  }
  if (!isTripPlan(plan)) return { section: 'crew', message: 'Check the group check-in date and time before saving.' };
}

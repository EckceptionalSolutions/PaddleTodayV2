// A planning placeholder only. Never overwrite restored times or imply tomorrow has a call.
export function suggestedLaunch(now: Date, windowEnded: boolean) {
  const launch = new Date(now.getTime() + 60 * 60 * 1000);
  launch.setMinutes(0, 0, 0);
  if (windowEnded) {
    launch.setFullYear(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    launch.setHours(10, 0, 0, 0);
  }
  return launch;
}

export function localTripTime(value: Date) {
  const pad = (part: number) => String(part).padStart(2, '0');
  return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())} ${pad(value.getHours())}:${pad(value.getMinutes())}`;
}

export function parseTripTime(value: string) {
  const match = value.trim().match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const [, yearText, monthText, dayText, hourText, minuteText] = match;
  const year = Number(yearText), month = Number(monthText), day = Number(dayText), hour = Number(hourText), minute = Number(minuteText);
  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59) return null;
  const date = new Date(year, month - 1, day, hour, minute);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day && date.getHours() === hour && date.getMinutes() === minute ? date : null;
}

// Native date pickers may return a midnight timestamp. Preserve the other half
// of the local value rather than letting a date selection erase the chosen time.
export function mergeTripTime(base: Date, selected: Date, mode: 'date' | 'time') {
  const result = new Date(base);
  if (mode === 'date') result.setFullYear(selected.getFullYear(), selected.getMonth(), selected.getDate());
  else result.setHours(selected.getHours(), selected.getMinutes(), 0, 0);
  return localTripTime(result);
}

type TripSchedule = { launch: string; expected: string; checkIn: string };

// A reference download may have no schedule or just a launch. Never accept
// a check-in without a return, or silently discard a malformed field.
export function tripTimingError(times: TripSchedule, requireFull = false) {
  const { launch, expected, checkIn } = times;
  if (!requireFull && !launch.trim() && !expected.trim() && !checkIn.trim()) return null;
  const start = parseTripTime(launch);
  if (!start) return { field: 'launch', message: 'Enter launch as YYYY-MM-DD HH:MM.' } as const;
  if (!requireFull && !expected.trim() && !checkIn.trim()) return null;
  const end = parseTripTime(expected);
  if (!end) return { field: 'expected', message: 'Enter expected take-out as YYYY-MM-DD HH:MM.' } as const;
  if (end <= start) return { field: 'expected', message: 'Expected take-out must be after launch.' } as const;
  if (checkIn.trim()) {
    const check = parseTripTime(checkIn);
    if (!check) return { field: 'checkIn', message: 'Enter check-in as YYYY-MM-DD HH:MM, or leave it blank.' } as const;
    if (check <= end) return { field: 'checkIn', message: 'Check-in time should be after the expected take-out.' } as const;
  }
  return null;
}

// Treat a picker date change as a calendar shift, preserving overnight offsets
// and wall times across DST. Keep a nonexistent local hour invalid for review.
export function changeLaunchDate(times: TripSchedule, launch: string) {
  const before = parseTripTime(times.launch);
  const after = parseTripTime(launch);
  if (!before || !after) return { launch };
  // A time-only change to a fresh suggestion keeps its estimated duration.
  // The caller leaves edited or restored return times alone.
  if (before.toDateString() === after.toDateString()) {
    const move = (value: string) => {
      const date = parseTripTime(value);
      return date ? localTripTime(new Date(date.getTime() + (after.getTime() - before.getTime()))) : value;
    };
    return { launch, expected: move(times.expected), checkIn: move(times.checkIn) };
  }
  const day = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  const shift = (value: string) => {
    const date = parseTripTime(value);
    if (!date) return value;
    return new Date(day(date) + day(after) - day(before)).toISOString().slice(0, 10) + localTripTime(date).slice(10);
  };
  return { launch, expected: shift(times.expected), checkIn: shift(times.checkIn) };
}

export function offlineSchedule<T extends TripSchedule>(draft: T) {
  const problem = tripTimingError(draft);
  return { problem, fields: problem ? { ...draft, launch: '', expected: '', checkIn: '' } : draft };
}

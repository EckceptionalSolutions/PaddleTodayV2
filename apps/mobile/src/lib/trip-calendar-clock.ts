const dayMs = 86_400_000;

export function nextTripMidnight(timeZones: Iterable<string>, now: Date): number | undefined {
  const start = now.getTime();
  let earliest: number | undefined;
  for (const zone of new Set(timeZones)) {
    const options = { day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' } as const;
    let clock: Intl.DateTimeFormat;
    try { clock = new Intl.DateTimeFormat('en-US', { ...options, timeZone: zone || 'UTC' }); }
    catch { clock = new Intl.DateTimeFormat('en-US', { ...options, timeZone: 'UTC' }); }
    const parts = Object.fromEntries(clock.formatToParts(now).map(part => [part.type, part.value]));
    const elapsed = ((Number(parts.hour) % 24 * 60 + Number(parts.minute)) * 60 + Number(parts.second)) * 1000 + now.getUTCMilliseconds();
    const sameDay = (time: number) => clock.formatToParts(time).find(part => part.type === 'day')?.value === parts.day;
    let boundary = start + dayMs - elapsed;
    // Most dates have 24 hours. A time-zone transition can shift midnight.
    if (!sameDay(boundary - 1) || sameDay(boundary)) {
      let lower = start;
      let upper = start + 2 * dayMs;
      while (upper - lower > 1) {
        const middle = Math.floor((lower + upper) / 2);
        if (sameDay(middle)) lower = middle;
        else upper = middle;
      }
      boundary = upper;
    }
    earliest = earliest === undefined ? boundary : Math.min(earliest, boundary);
  }
  return earliest;
}

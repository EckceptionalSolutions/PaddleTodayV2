import type { ShuttleVehicle, Trip } from '@paddletoday/api-contract';

export function passengerCapacity(value: string, taken: number) {
  if (!/^\d{1,2}$/.test(value.trim())) return null;
  const capacity = Number(value);
  return capacity <= 20 && capacity >= taken ? capacity : null;
}

export function shuttlePlan(trip: Pick<Trip, 'shuttle' | 'members'>, uid: string) {
  const members = new Map(trip.members.map(m => [m.uid, m]));
  const name = (id: string) => members.get(id)?.name.trim() || 'Paddler';
  const driver = trip.shuttle.find(v => v.driverUid === uid);
  const ride = trip.shuttle.find(v => v.passengers.includes(uid));
  const assigned = new Set(trip.shuttle.flatMap(v => [v.driverUid, ...v.passengers]));
  const unassigned = trip.members.filter(m => m.rsvp === 'going' && !assigned.has(m.uid)).map(m => name(m.uid));
  const recheck = [...assigned].filter(id => members.get(id)?.rsvp !== 'going').map(name);
  function seats(v: ShuttleVehicle) {
    const open = v.seats - v.passengers.length;
    return !v.seats ? 'No passenger seats offered' : !open ? 'Full' : open === 1 ? '1 seat open' : open + ' seats open';
  }
  function action(v: ShuttleVehicle) {
    if (driver) return null;
    if (ride?.id === v.id) return 'Leave seat';
    if (v.passengers.length >= v.seats || members.get(uid)?.rsvp !== 'going') return null;
    return ride ? 'Move my seat here' : 'Take a seat';
  }
  const summary = [
    unassigned.length && 'No ride assigned · ' + unassigned.join(', '),
    recheck.length && 'Recheck attendance · ' + recheck.join(', '),
  ].filter(Boolean).join('\n');
  return { name, driver, ride, seats, action, summary };
}

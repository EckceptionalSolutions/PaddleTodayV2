import { winterWaterStatus, waterTemperatureLabel } from '@paddletoday/api-contract';

// The gauge can retain an older raw sample than the one used for scoring.
// Never fill a missing reviewed measurement with a different thermometer.
export function detailWaterTemperature(result, now = Date.now()) {
  const trip = result?.winterTrip;
  const reading = trip ? trip.water : result?.gauge;
  const reviewed = trip?.representative === true;
  const status = winterWaterStatus(reading, true, now, now);
  if (status === 'missing' || status === 'invalid' || status === 'expired') return null;
  const label = waterTemperatureLabel(reading.waterTempF);
  const station = trip?.waterUnverified ? 'Unverified · ' : trip && !reviewed ? 'Station only · ' : '';
  const expired = result?.winterValidUntil !== undefined && !(Date.parse(result.winterValidUntil) > now);
  if (expired || status === 'stale') {
    const date = new Date(reading.waterTempObservedAt).toISOString().slice(0, 10);
    return station + 'Last measured ' + label + ' on ' + date + ' UTC';
  }
  return station + label;
}

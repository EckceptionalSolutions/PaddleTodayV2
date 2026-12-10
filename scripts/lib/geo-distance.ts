import { distanceMiles as coordinateDistanceMiles } from '@paddletoday/api-contract';

export type Coordinate = { latitude: number; longitude: number };

export const FEET_PER_MILE = 5280;

export function radians(value: number) {
  return (value * Math.PI) / 180;
}

export function distanceMiles(left: Coordinate, right: Coordinate) {
  return coordinateDistanceMiles(left.latitude, left.longitude, right.latitude, right.longitude);
}

export function distanceFeet(left: Coordinate, right: Coordinate) {
  return distanceMiles(left, right) * FEET_PER_MILE;
}

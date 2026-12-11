export function monthsInRange(firstMonth: number, lastMonth: number): number[] {
  return Array.from({ length: lastMonth - firstMonth + 1 }, (_, index) => firstMonth + index);
}

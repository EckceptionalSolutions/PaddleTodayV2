/** Mileage bands used by both river hub pickers. A published zero is a short route. */
export function riverHubDistanceBand(miles: number | null) {
  if (miles === null) return null;
  if (miles < 5) return 'short';
  if (miles < 10) return 'medium';
  return 'long';
}

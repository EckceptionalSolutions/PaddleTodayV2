import type { OfflineAccess } from './offline-trips';

type OutlineMarker = Pick<OfflineAccess, 'id' | 'latitude' | 'longitude'>;

export function projectOfflineOutline(lines: number[][][], putIn: OutlineMarker, takeOut: OutlineMarker, width: number, height: number, thumbnail = false) {
  const cos = Math.cos((putIn.latitude + takeOut.latitude) * Math.PI / 360);
  let minX = Math.min(putIn.longitude, takeOut.longitude) * cos;
  let maxX = Math.max(putIn.longitude, takeOut.longitude) * cos;
  let minY = Math.min(putIn.latitude, takeOut.latitude);
  let maxY = Math.max(putIn.latitude, takeOut.latitude);
  let count = 0;
  for (const line of lines) {
    count += line.length;
    for (const [lon, lat] of line) {
      const x = lon * cos;
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, lat);
      maxY = Math.max(maxY, lat);
    }
  }
  const padding = 26;
  const scale = Math.min((width - padding * 2) / Math.max(maxX - minX, 0.0001),
    (height - padding * 2) / Math.max(maxY - minY, 0.0001));
  const project = (lon: number, lat: number) => ({
    x: width / 2 + (lon * cos - (minX + maxX) / 2) * scale,
    y: height / 2 - (lat - (minY + maxY) / 2) * scale,
  });
  const stride = Math.max(1, Math.ceil(count / 700));
  const commands: string[] = [];
  const xy = (p: { x: number; y: number }) => `${p.x.toFixed(2)} ${p.y.toFixed(2)}`;
  for (const line of lines) {
    for (let index = 0; index < line.length; index++) {
      if (index % stride && index !== line.length - 1) continue;
      const point = project(line[index][0], line[index][1]);
      // Soften only miniature previews. Each segment starts and ends on its actual GPS fix.
      if (!index) commands.push('M' + xy(point));
      else if (thumbnail && index < line.length - 1) {
        const inset = (other: number[]) => {
          const next = project(other[0], other[1]);
          const dx = next.x - point.x, dy = next.y - point.y;
          const fraction = Math.min(0.5, 8 / Math.hypot(dx, dy));
          return xy({ x: point.x + dx * fraction, y: point.y + dy * fraction });
        };
        commands.push(`L${inset(line[index - stride])} Q${xy(point)} ${inset(line[Math.min(index + stride, line.length - 1)])}`);
      } else commands.push('L' + xy(point));
    }
  }
  const markers = [putIn, takeOut].map(point => ({ id: point.id, ...project(point.longitude, point.latitude) }));
  return { path: commands.join(' '), markers };
}

type TrackPoint = { latitude: number; longitude: number };

/** Draw recorded segments independently so a pause never becomes a straight crossing. */
export function projectTrackOutline(segments: TrackPoint[][], width: number, height: number, thumbnail = false) {
  const lines = segments.filter(segment => segment.length);
  if (!lines.length) return null;
  const first = lines[0][0];
  const lastLine = lines[lines.length - 1];
  const last = lastLine[lastLine.length - 1];
  return projectOfflineOutline(
    lines.map(line => line.map(point => [point.longitude, point.latitude])),
    { ...first, id: 'start' }, { ...last, id: 'finish' }, width, height, thumbnail,
  );
}

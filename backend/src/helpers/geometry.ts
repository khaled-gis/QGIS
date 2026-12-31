import type { GeoJsonLineString, GeoJsonMultiLineString } from '@/types/gis';

function perpendicularDistance(
  p: number[],
  a: number[],
  b: number[],
): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  if (dx === 0 && dy === 0) {
    return Math.hypot(p[0] - a[0], p[1] - a[1]);
  }
  const t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy);
  const projX = a[0] + t * dx;
  const projY = a[1] + t * dy;
  return Math.hypot(p[0] - projX, p[1] - projY);
}

/**
 * Iterative Douglas-Peucker simplification keeping GeoJSON tracks lean (< 1 MB)
 * for Vercel serverless responses while preserving route shape.
 */
export function simplifyLine(coords: number[][], tolerance = 0.0018): number[][] {
  if (coords.length <= 2) return coords;

  const keep = new Uint8Array(coords.length);
  keep[0] = 1;
  keep[coords.length - 1] = 1;

  const stack: Array<[number, number]> = [[0, coords.length - 1]];
  while (stack.length > 0) {
    const [start, end] = stack.pop()!;
    let maxDist = 0;
    let index = start;
    for (let i = start + 1; i < end; i++) {
      const dist = perpendicularDistance(coords[i], coords[start], coords[end]);
      if (dist > maxDist) {
        maxDist = dist;
        index = i;
      }
    }
    if (maxDist > tolerance && index !== start && index !== end) {
      keep[index] = 1;
      stack.push([start, index], [index, end]);
    }
  }

  const out: number[][] = [];
  for (let i = 0; i < coords.length; i++) {
    if (keep[i]) {
      out.push([
        Math.round(coords[i][0] * 100000) / 100000,
        Math.round(coords[i][1] * 100000) / 100000,
      ]);
    }
  }
  return out;
}

export function simplifyTrackGeometry(
  geometry: GeoJsonMultiLineString | GeoJsonLineString,
  tolerance = 0.0018,
): GeoJsonMultiLineString | GeoJsonLineString {
  if (geometry.type === 'LineString') {
    return {
      type: 'LineString',
      coordinates: simplifyLine(geometry.coordinates, tolerance),
    };
  }
  return {
    type: 'MultiLineString',
    coordinates: geometry.coordinates.map((line) => simplifyLine(line, tolerance)),
  };
}

/**
 * Ensures every LineString part has at least 2 distinct vertices so MongoDB
 * 2dsphere indexes accept degenerate 0-length tracks without losing metadata.
 */
function ensureValidLine(line: number[][]): number[][] {
  if (line.length === 0) return line;
  const first = line[0];
  const hasDistinct = line.some((pt) => pt[0] !== first[0] || pt[1] !== first[1]);
  if (!hasDistinct) {
    return [first, [Number(first[0]) + 0.000001, Number(first[1])]];
  }
  return line;
}

export function sanitizeTrackGeometry(
  geometry: GeoJsonMultiLineString | GeoJsonLineString,
): GeoJsonMultiLineString | GeoJsonLineString {
  if (geometry.type === 'LineString') {
    return { type: 'LineString', coordinates: ensureValidLine(geometry.coordinates) };
  }
  return {
    type: 'MultiLineString',
    coordinates: geometry.coordinates.map((line) => ensureValidLine(line)),
  };
}

// Groups map pins that would sit on top of each other at the current zoom.
//
// Why: on iOS, react-native-maps draws a plain <Marker pinColor> as an
// MKMarkerAnnotationView, and MapKit hides those when they collide. Trevor
// (13 Dec 2026) saw "5 available jobs" but only 2 pins until he zoomed
// right in. Jobs close together now show as one numbered bubble instead.

export type LatLng = { latitude: number; longitude: number };
export type MapRegion = LatLng & { latitudeDelta: number; longitudeDelta: number };
export type MapSize = { width: number; height: number };

export type Cluster<T> = {
  key: string;
  coordinate: LatLng;
  members: T[];
};

type Pinned = { id: string; site_lat?: number | null; site_lng?: number | null };

// Mercator y for a latitude, so pixel distances stay right away from the equator.
function mercY(lat: number): number {
  const r = (lat * Math.PI) / 180;
  return Math.log(Math.tan(Math.PI / 4 + r / 2));
}

export function clusterJobs<T extends Pinned>(
  jobs: T[],
  region: MapRegion | null,
  size: MapSize | null,
  radiusPx = 56,
): Cluster<T>[] {
  const pinned = jobs.filter(j => j.site_lat != null && j.site_lng != null);
  const single = (j: T): Cluster<T> => ({
    key: j.id,
    coordinate: { latitude: j.site_lat!, longitude: j.site_lng! },
    members: [j],
  });
  if (!region || !size || !size.width || !size.height) return pinned.map(single);

  const top = mercY(region.latitude + region.latitudeDelta / 2);
  const bottom = mercY(region.latitude - region.latitudeDelta / 2);
  const pxPerY = size.height / Math.max(top - bottom, 1e-9);
  const pxPerLng = size.width / Math.max(region.longitudeDelta, 1e-9);
  const toPx = (lat: number, lng: number) => ({ x: lng * pxPerLng, y: -mercY(lat) * pxPerY });

  // Stable order, so bubbles don't jump about between refreshes.
  const sorted = [...pinned].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const groups: { x: number; y: number; members: T[] }[] = [];
  for (const j of sorted) {
    const p = toPx(j.site_lat!, j.site_lng!);
    const g = groups.find(c => Math.hypot(c.x - p.x, c.y - p.y) <= radiusPx);
    if (g) {
      g.members.push(j);
      const n = g.members.length;
      g.x += (p.x - g.x) / n;
      g.y += (p.y - g.y) / n;
    } else {
      groups.push({ x: p.x, y: p.y, members: [j] });
    }
  }

  return groups.map(g => {
    if (g.members.length === 1) return single(g.members[0]);
    const lat = g.members.reduce((s, m) => s + m.site_lat!, 0) / g.members.length;
    const lng = g.members.reduce((s, m) => s + m.site_lng!, 0) / g.members.length;
    return {
      key: 'c:' + g.members.map(m => m.id).join(','),
      coordinate: { latitude: lat, longitude: lng },
      members: g.members,
    };
  });
}

// True when zooming in can't separate the jobs: they're all within ~30 m,
// e.g. two jobs geocoded to the same postcode centroid.
export function sameSpot(points: LatLng[], metres = 30): boolean {
  if (points.length < 2) return true;
  const toM = (a: LatLng, b: LatLng) => {
    const dLat = (b.latitude - a.latitude) * 111_320;
    const dLng = (b.longitude - a.longitude) * 111_320 * Math.cos((a.latitude * Math.PI) / 180);
    return Math.hypot(dLat, dLng);
  };
  return points.every(p => toM(points[0], p) <= metres);
}

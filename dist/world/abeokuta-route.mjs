// Itoku market pin and the Olumo Rock outcrop. The climb is scaled for play.
export const ABEOKUTA_ROUTE = {
  id: 'abeokuta-lookout', name: 'Abeokuta Lookout Trail',
  region: 'Itoku, Ogun State', lat: 7.1566877, lng: 3.3425123,
  dropAlt: 210, kind: 'landmark'
};

export const OLUMO = { lat: 7.1672, lng: 3.3426 };
export const OLUMO_GATE = { lat: 7.166630, lng: 3.341575, name: 'Olumo Rock entrance' };
// Foot route from OpenStreetMap via FOSSGIS OSRM. Ordered south to north.
export const ABEOKUTA_WALK = [
  [7.156645, 3.341393], [7.156971, 3.341422], [7.156966, 3.341780],
  [7.157212, 3.342014], [7.159616, 3.342526], [7.160963, 3.342008],
  [7.163229, 3.340904], [7.166388, 3.340494], [7.166461, 3.341517]
].map(([lat, lng]) => ({ lat, lng, name: 'Walk to Olumo Rock', arrivalRadius: 0 }));

export const OLUMO_STAIR_WIDTH = 4.8;
export const OLUMO_CLIMB = [
  [-48, 0.15, 48], [-48, 0.15, 41], [-48, 10, 22], [-48, 10, 14],
  [-48, 19, -5], [-42, 19, -5], [-18, 27, -5], [3, 27, -5]
];

export function sampleOlumoClimb(x, z, maxY) {
  let surface = -Infinity;
  for (let i = 1; i < OLUMO_CLIMB.length; i++) {
    const [ax, ay, az] = OLUMO_CLIMB[i - 1];
    const [bx, by, bz] = OLUMO_CLIMB[i];
    const dx = bx - ax;
    const dz = bz - az;
    const t = ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz);
    if (t < -0.03 || t > 1.03) continue;
    const u = Math.max(0, Math.min(t, 1));
    if (Math.hypot(x - ax - dx * u, z - az - dz * u) > OLUMO_STAIR_WIDTH * 0.5) continue;
    const y = ay + (by - ay) * u;
    if (y <= maxY) surface = Math.max(surface, y);
  }
  return surface;
}

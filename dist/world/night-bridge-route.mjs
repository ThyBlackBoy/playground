export const NIGHT_BRIDGE_RUN = Object.freeze({
  id: 'third-mainland-night', name: 'Third Mainland Night Run',
  region: 'Lagos Lagoon · Night flight', kind: 'landmark',
  lat: 6.470033, lng: 3.390749
});

export const NIGHT_BRIDGE_CHECKPOINTS = [
  { name: 'Bridge flyby', lat: 6.475927, lng: 3.390563, radius: 95, maxAgl: 48,
    hint: 'Fly through the bridge beacon below 48 m. W to fly, Shift to boost.' },
  { name: 'Lagoon hover', lat: 6.480886, lng: 3.392088, radius: 135, maxAgl: 85,
    hint: 'Release W and Shift at the lagoon beacon. Hold a hover to reveal the bridge.' },
  { name: 'Adekunle landing', lat: 6.488986, lng: 3.39256, radius: 110,
    hint: 'Fly to the Adekunle beacon. Release W, then hold C to touch down.' }
];

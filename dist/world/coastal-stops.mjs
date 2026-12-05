// Shared by the overview and City Life. Landfall anchors sit behind the
// OpenFreeMap waterline; Kuramo records the old shore after land reclamation.
export const COASTAL_STOPS = Object.freeze([
  { id: 'elegushi-beach', placeId: 'elegushi-lagos', city: 'lagos', name: 'Elegushi Royal Beach',
    district: 'Ikate, Lekki', lat: 6.42196, lng: 3.48901, coastType: 'beach',
    reply: 'Atlantic surf and beach shade at Elegushi Royal Beach.' },
  { id: 'tarkwa-bay', city: 'lagos', name: 'Tarkwa Bay Beach',
    district: 'Lagos Harbour', lat: 6.40169, lng: 3.39584, coastType: 'sheltered',
    reply: 'A sheltered landing on the harbour side of the breakwater.' },
  { id: 'eko-atlantic-beach', city: 'lagos', name: 'Eko Atlantic Seawall (Bar Beach)',
    district: 'Victoria Island', lat: 6.40676, lng: 3.42228, coastType: 'seawall',
    reply: 'The Great Wall of Lagos protects reclaimed land offshore from the former Bar Beach.' },
  { id: 'kuramo-beach', city: 'lagos', name: 'Kuramo Beach Historic Shore',
    district: 'Victoria Island', lat: 6.424, lng: 3.437, coastType: 'historic',
    reply: 'Kuramo marks the former beach district. For the present Atlantic edge, visit the Eko Atlantic Seawall.' },
  { id: 'lekki-beach', city: 'lagos', name: 'Lekki Beach',
    district: 'Lekki, Lagos', lat: 6.42234, lng: 3.49437, coastType: 'beach',
    reply: 'A sandy Atlantic stretch with open surf east of Elegushi.' },
  { id: 'ibeno-beach-akwa', city: 'akwa', name: 'Ibeno Beach',
    district: 'Ibeno, Akwa Ibom', lat: 4.54063, lng: 8.00670, coastType: 'beach',
    reply: 'The open Akwa Ibom coast near the Qua Iboe River.' },
  { id: 'finima-beach', city: 'rivers', name: 'Finima Beach, Bonny Island',
    district: 'Bonny, Rivers State', lat: 4.40546, lng: 7.13374, coastType: 'sheltered',
    reply: 'Bonny Island shoreline near Finima.' }
]);

export function coastalVenue(id) {
  const stop = COASTAL_STOPS.find(entry => entry.id === id);
  const beach = stop.coastType === 'beach' || stop.coastType === 'sheltered';
  return { ...stop, category: beach ? 'Beach' : 'Waterfront', style: beach ? 'beach' : 'coastal-lookout' };
}

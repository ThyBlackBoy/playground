// Builds city data for the major Nigerian capitals in one pass, so every state
// the player can travel to has a real street network to walk.
// usage: node tools/build-cities.mjs
import { execFileSync } from 'node:child_process';

const CITIES = [
  ['ikeja-extended', '6.5835,3.33275,6.6095,3.36675', 'Ikeja, Lagos'],
  ['abuja', '9.0450,7.4650,9.0850,7.5050', 'Wuse, Abuja'],
  ['kano', '11.9850,8.5050,12.0150,8.5450', 'Kano City'],
  ['port-harcourt', '4.7750,6.9850,4.8150,7.0250', 'Port Harcourt'],
  ['ibadan', '7.3750,3.8750,7.4150,3.9150', 'Ibadan'],
  ['enugu', '6.4250,7.4900,6.4600,7.5300', 'Enugu'],
  ['benin', '6.3150,5.6000,6.3500,5.6400', 'Benin City'],
  ['kaduna', '10.5000,7.4200,10.5350,7.4600', 'Kaduna'],
  ['jos', '9.8950,8.8550,9.9250,8.8950', 'Jos'],
  ['uyo', '5.0200,7.9200,5.0500,7.9600', 'Uyo'],
  ['abuja-garki', '9.0100,7.4700,9.0400,7.5100', 'Garki, Abuja']
];

for (const [name, bbox, label] of CITIES) {
  process.stdout.write(`${name}: `);
  try {
    const out = execFileSync('node', ['tools/build-city.mjs', name, bbox, label], { encoding: 'utf8' });
    const line = out.trim().split('\n').pop();
    console.log(line);
  } catch (e) {
    console.log('FAILED ' + (e.stdout || e.message).toString().slice(0, 200));
  }
}

import fs from 'node:fs';
const b = fs.readFileSync('C:/Users/HomePC/playground/dist/assets/models/player-female.glb');
const n = b.readUInt32LE(12);
const j = b.slice(20, 20 + n).toString('utf8');
const names = [...j.matchAll(/"name":"([^"]+)"/g)].map((m) => m[1]);
console.log(names.join('\n'));

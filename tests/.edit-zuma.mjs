// Scratch: one-shot surgical edits for the Zuma landmark pass. Not a test.
// Needles are plain single-quoted strings (joined by \n) so `${` and ` need no escaping.
import fs from 'node:fs';

function sub(src, oldText, newText, label) {
  const n = src.split(oldText).length - 1;
  if (n !== 1) throw new Error(label + ': expected 1 match, found ' + n);
  console.log('ok  ' + label);
  return src.split(oldText).join(newText);
}
const J = (a) => a.join('\n');

// ---------------------------------------------------------------- renderer: fog control
let r = fs.readFileSync('dist/core/renderer.mjs', 'utf8');

r = sub(r, J([
' groundDetail = false',
'} = {}) {'
]), J([
' groundDetail = false,',
' // Landmark readability. A 260 m rock 2.9 km out sits behind ~3.4 optical depths of',
' // FogExp2 haze and washes out to a pale smudge; a landmark lets its material sit',
' // further back in the fog than the terrain it rises from. fogScale stretches the fog',
' // distance (uniform density / scale) and fogMax caps how completely a surface can be',
' // replaced by the haze colour, so a distant silhouette keeps some of its own value.',
' fogScale = 1,',
' fogMax = 1',
'} = {}) {'
]), 'renderer: signature');

r = sub(r, J([
' if (materialCache.has(cacheKey)) return materialCache.get(cacheKey);'
]), J([
' const fogKey = (fogScale === 1 && fogMax === 1) ? \'\'',
'  : \':f\' + fogScale + \'/\' + fogMax;',
' const fullKey = cacheKey + fogKey;',
' if (materialCache.has(fullKey)) return materialCache.get(fullKey);'
]), 'renderer: cache lookup');

r = sub(r, J([
' materialCache.set(cacheKey, mat);'
]), J([
' materialCache.set(fullKey, mat);'
]), 'renderer: cache store');

r = sub(r, J([
' shader.uniforms.uEnvTime = ENVIRONMENT_UNIFORMS.uEnvTime;'
]), J([
' shader.uniforms.uEnvTime = ENVIRONMENT_UNIFORMS.uEnvTime;',
' shader.uniforms.uFogScale = { value: fogScale };',
' shader.uniforms.uFogMax = { value: fogMax };'
]), 'renderer: fog uniforms');

r = sub(r, J([
'uniform float uEnvTime;${GROUND_DETAIL_DECL}`'
]), J([
'uniform float uEnvTime;',
'uniform float uFogScale;',
'uniform float uFogMax;${GROUND_DETAIL_DECL}`'
]), 'renderer: fog uniform decls');

const FOG_BODY = J([
'#ifdef USE_FOG',
'  #ifdef FOG_EXP2',
' float gwFogDensity = fogDensity * uFogScale;',
' float gwFogFactor = 1.0 - exp( - gwFogDensity * gwFogDensity * vFogDepth * vFogDepth );',
'  #else',
' float gwFogFactor = smoothstep( fogNear / uFogScale, fogFar / uFogScale, vFogDepth );',
'  #endif',
' gwFogFactor = min( gwFogFactor, uFogMax );',
' gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, gwFogFactor );',
'#endif'
]);

r = sub(r, J([
' gl_FragColor.rgb = mix(gl_FragColor.rgb, uRimColor, rimEdge * uRimAlpha);',
'#include <dithering_fragment>`',
' );'
]), J([
' gl_FragColor.rgb = mix(gl_FragColor.rgb, uRimColor, rimEdge * uRimAlpha);',
'#include <dithering_fragment>`',
' );',
' // Fog is applied after the rim pass, where three would apply it, but with this',
' // material\'s own density and a ceiling on how much haze can cover it.',
' shader.fragmentShader = shader.fragmentShader.replace(',
' \'#include <fog_fragment>\',',
' `' + FOG_BODY + '`',
' );'
]), 'renderer: fog fragment');

r = sub(r, J([
'mat.customProgramCacheKey = () => `toon-rim-${rimAlpha}-${map ? \'map\' : \'nomap\'}-${groundDetail ? \'gd\' : \'plain\'}`;'
]), J([
'mat.customProgramCacheKey = () => `toon-rim-${rimAlpha}-${map ? \'map\' : \'nomap\'}-${groundDetail ? \'gd\' : \'plain\'}${fogKey}`;'
]), 'renderer: program cache key');

fs.writeFileSync('dist/core/renderer.mjs', r);

// ---------------------------------------------------------------- zuma: palette
let z = fs.readFileSync('dist/world/landmarks/zuma.mjs', 'utf8');

z = sub(z, J([
' const colBase = new THREE.Color(0x8b7761);',
' const colDark = new THREE.Color(0x453a2e);',
' const colCrown = new THREE.Color(0xa2927c);'
]), J([
' // Zuma\'s granite is a cool neutral grey that bleaches toward buff in the sun and',
' // stains brown where it drains. The earlier palette was a saturated tan throughout,',
' // which is what made the mass read as a clay lump rather than as stone.',
' const colBase = new THREE.Color(0x827a6e);',
' const colDark = new THREE.Color(0x3d372f);',
' const colCrown = new THREE.Color(0x9a9384);'
]), 'zuma: palette');

// ---------------------------------------------------------------- zuma: gullies + crags
z = sub(z, J([
' const flute = radiusScale * (lobes + Math.sin(angle * 9 + 0.4) * 0.018);',
' const rx = 132 * (radiusScale + flute);',
' const rz = 96 * (radiusScale + flute);'
]), J([
' // Runoff gullies. A granite inselberg is grooved by water shedding off the dome:',
' // narrow vertical channels from summit to foot, separated by rounded ribs. Every',
' // harmonic stays at or below 17 cycles per turn, so at 72 radial segments there are',
' // still more than 4 samples per cycle and the channels resolve continuously instead',
' // of aliasing into the per-column stipple that previously inked as vertical smears.',
' const gullyRaw = Math.sin(angle * 17 - 2.1) * 0.55',
'  + Math.sin(angle * 11 + 0.9) * 0.3',
'  + Math.sin(angle * 5 - 1.4) * 0.15;',
' const gully = Math.pow(Math.max(0, gullyRaw), 2.2); // 0 on a rib, 1 mid-channel',
'',
' // Buttress and terrace modulation. The profile is a function of height alone, which',
' // on its own is a surface of revolution and shades as one flat mass; coupling height',
' // back into angle pushes tors and ledges out so the flank stacks into crags.',
' const ledge = Math.sin(hFrac * 9.5 + angle * 2.3) * Math.sin(hFrac * 4.1 - angle * 1.1);',
'',
' const flute = radiusScale * (lobes + Math.sin(angle * 9 + 0.4) * 0.018);',
' const relief = 1 + ledge * 0.022 - gully * 0.032;',
' const rx = 132 * (radiusScale + flute) * relief;',
' const rz = 96 * (radiusScale + flute) * relief;'
]), 'zuma: gullies and crags');

// ---------------------------------------------------------------- zuma: colour breakup
z = sub(z, J([
' tmp.copy(colBase).lerp(colDark, Math.min(1, wallShade * 0.28 + band * 0.16));',
' if (hFrac > 0.58) tmp.lerp(colCrown, Math.min(1, (hFrac - 0.58) * 1.8));'
]), J([
' // The gullies sit in their own shade, and a slow drift of tone across the face keeps',
' // the dome from reading as a single flat mass. Both are functions of angle, so they',
' // follow the surface instead of banding horizontally across it.',
' const gullyShade = Math.min(1, gully * 0.5);',
' tmp.copy(colBase).lerp(colDark, Math.min(1, wallShade * 0.26 + band * 0.13 + gullyShade));',
' const tone = Math.sin(angle * 3 + 1.7) * 0.5 + Math.sin(angle * 7 - 0.6) * 0.5;',
' if (tone > 0) tmp.lerp(colCrown, tone * 0.11);',
' else tmp.lerp(colDark, -tone * 0.09);',
' if (hFrac > 0.58) tmp.lerp(colCrown, Math.min(1, (hFrac - 0.58) * 1.8));'
]), 'zuma: colour breakup');

// ---------------------------------------------------------------- zuma: landmark fog
z = sub(z, J([
' rimAlpha: 0.2,',
' groundDetail: true // world-space granite grain layered over the authored vertex weathering'
]), J([
' rimAlpha: 0.2,',
' groundDetail: true, // world-space granite grain layered over the authored vertex weathering',
' // Zuma is the horizon landmark: it has to still read as rock from the 3 km viewpoint,',
' // where the scene\'s FogExp2 haze would otherwise eat ~97% of its contrast.',
' fogScale: 0.5,',
' fogMax: 0.7'
]), 'zuma: landmark fog');

fs.writeFileSync('dist/world/landmarks/zuma.mjs', z);
console.log('done');

// Lot « paysage » : ciel du parc. Dôme calculé pour la hauteur réelle du soleil, la nébulosité et la brume du moment (live.js), nuages compris.
// Il est peint une fois par réglage dans un cube, qui sert à la fois de fond et de lumière d'ambiance : le coût par image est celui d'une texture.
// Teintes et formes de nuages : ÉVOCATION ; position du soleil et part de ciel couvert : données du jour.
import * as THREE from 'three';

const K = [ // hauteur du soleil (°), zénith, horizon, lueur du côté du soleil (valeurs linéaires)
  [-18, [0.0045, 0.0075, 0.019], [0.008, 0.0105, 0.02], [0, 0, 0]], [-9, [0.010, 0.019, 0.05], [0.036, 0.034, 0.055], [0.05, 0.022, 0.012]], [-4, [0.045, 0.085, 0.21], [0.24, 0.17, 0.17], [0.42, 0.15, 0.05]],
  [0, [0.12, 0.21, 0.44], [0.66, 0.46, 0.34], [0.95, 0.40, 0.13]], [6, [0.17, 0.33, 0.66], [0.90, 0.76, 0.60], [0.85, 0.48, 0.2]], [18, [0.17, 0.38, 0.80], [0.78, 0.86, 0.92], [0.45, 0.36, 0.22]], [60, [0.13, 0.34, 0.80], [0.70, 0.84, 0.98], [0.3, 0.28, 0.22]]];
const ss = THREE.MathUtils.smoothstep;
export function teintes(h) { let i = 0; while (i < K.length - 2 && h > K[i + 1][0]) i++; const t = Math.min(1, Math.max(0, (h - K[i][0]) / (K[i + 1][0] - K[i][0]))), m = (k) => new THREE.Color(...K[i][k].map((v, j) => v + (K[i + 1][k][j] - v) * t)); return { zenith: m(1), horizon: m(2), lueur: m(3) }; }

const FRAG = /* glsl */`
varying vec3 vD; uniform vec3 uS, uZ, uH, uG, uSolC, uLum, uGris; uniform float uCouv, uBrume, uGain, uDisque;
float h2(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float bruit(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
float nuage(vec2 p) { float a = 0.5, s = 0.0; mat2 m = mat2(1.6, 1.2, -1.2, 1.6); vec2 q = p; for (int i = 0; i < 7; i++) { s += a * bruit(q); q = m * q + 3.7; a *= 0.5; } return s; }
void main() {
  vec3 d = normalize(vD); float y = max(d.y, 0.0), c = dot(d, uS), pres = pow(max(1.0 - y, 0.0), 5.0);
  vec3 ciel = mix(uZ, uH, pres * 0.85 + 0.15 * exp(-y * 3.0));
  float cote = max(dot(normalize(d.xz + 1e-5), normalize(uS.xz + 1e-5)) * 0.5 + 0.5, 0.0);
  ciel += uG * (pow(cote, 3.0) * exp(-y * 5.5) * 0.75 + pow(max(c, 0.0), 24.0) * 0.55 + pow(max(c, 0.0), 220.0) * 1.2);
  float dens = 0.0;
  if (d.y > 0.0) {
    vec2 p = d.xz / (d.y + 0.16) * 1.05 + 7.3; vec2 w = vec2(nuage(p * 0.7 + 11.0), nuage(p * 0.7 + 29.0)); p += (w - 0.5) * 1.1;
    float n = nuage(p * vec2(1.0, 1.35)), seuil = mix(0.72, 0.24, uCouv), larg = mix(0.13, 0.26, uCouv); dens = smoothstep(seuil, seuil + larg, n) * smoothstep(0.0, 0.05, d.y);
    vec2 v = normalize(uS.xz + 1e-4) * 0.10; float o = smoothstep(seuil, seuil + larg * 1.5, nuage((p + v) * vec2(1.0, 1.35)));          // côté tourné vers le soleil : éclairé
    float epais = smoothstep(seuil + larg * 0.4, seuil + larg * 2.2, n);
    vec3 clair = uLum * (0.9 + 1.3 * pow(max(c, 0.0), 6.0)) + uH * 0.35, sombre = mix(uZ, uH, 0.55) * 0.62; vec3 nu = mix(clair, sombre, clamp(o * 0.55 + epais * 0.5, 0.0, 1.0));
    nu = mix(nu, uGris * (0.82 + 0.35 * n), smoothstep(0.65, 1.0, uCouv)); nu = mix(nu, ciel, exp(-d.y * 9.0) * 0.6); dens = mix(dens, 1.0, smoothstep(0.82, 1.0, uCouv));
    ciel = mix(ciel, nu, dens * 0.93);
  }
  ciel += uLum * uDisque * smoothstep(0.99985, 0.99994, c) * 9.0 * (1.0 - dens);
  ciel = mix(ciel, mix(uH, uGris, uCouv), uBrume * (0.35 + 0.65 * pow(1.0 - y, 3.0)));
  ciel = mix(ciel, uSolC, smoothstep(0.0, -0.06, d.y));
  gl_FragColor = vec4(ciel * uGain, 1.0);
}`;

export function creerCiel(renderer, taille = 1024) {
  const U = { uS: { value: new THREE.Vector3(0, 1, 0) }, uCouv: { value: 0 }, uBrume: { value: 0 }, uGain: { value: 1 }, uDisque: { value: 1 } }; ['uZ', 'uH', 'uG', 'uSolC', 'uLum', 'uGris'].forEach((k) => { U[k] = { value: new THREE.Color() }; });
  const peintre = new THREE.Scene(), sphere = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, toneMapped: false, uniforms: U, vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: FRAG })); peintre.add(sphere);
  const cube = (n) => new THREE.WebGLCubeRenderTarget(n, { type: THREE.HalfFloatType, generateMipmaps: false, minFilter: THREE.LinearFilter }), rt = cube(taille), rtE = cube(128), cc = new THREE.CubeCamera(1, 100, rt), ce = new THREE.CubeCamera(1, 100, rtE), pm = new THREE.PMREMGenerator(renderer); let env = null;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(3000, 48, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { tC: { value: rt.texture } },
    vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position.z = gl_Position.w * 0.99999; }',
    fragmentShader: 'varying vec3 vD; uniform samplerCube tC; void main(){ vec3 d = normalize(vD); gl_FragColor = vec4(textureCube(tC, vec3(-d.x, d.y, d.z)).rgb, 1.0); \n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n float g = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5; gl_FragColor.rgb += g / 255.0; }' }));
  dome.name = 'Ciel_parc'; dome.renderOrder = -10; dome.frustumCulled = false; let cle = '';
  return { dome, get env() { return env; },
    // S : direction du soleil ; h : hauteur en degrés ; couv, brume : 0 à 1 ; soleil : couleur x intensité de la lampe (pour le sol et les nuages) ; gainEnv : part d'ambiance.
    peindre({ S, h, couv, brume, soleil, gainEnv = 1.15 }) {
      const k = [h.toFixed(1), S.x.toFixed(2), couv.toFixed(2), brume.toFixed(2)].join(); if (k === cle) return false; cle = k;
      const T = teintes(h), jour = ss(h, -6, 12); U.uS.value.copy(S); U.uZ.value.copy(T.zenith); U.uH.value.copy(T.horizon); U.uG.value.copy(T.lueur).multiplyScalar(1 - 0.85 * couv); U.uCouv.value = couv; U.uBrume.value = brume;
      const l = (T.horizon.r + T.horizon.g + T.horizon.b) / 3; U.uGris.value.setRGB(0.93 * l, 0.97 * l, 1.03 * l).multiplyScalar(0.8 - 0.12 * jour); U.uLum.value.copy(soleil).multiplyScalar(0.075).lerp(U.uGris.value, 0.25).addScalar(0.0); if (h < -1) U.uLum.value.copy(T.lueur).add(T.horizon).multiplyScalar(0.8);
      U.uSolC.value.copy(T.horizon).multiplyScalar(0.28).add(new THREE.Color().copy(soleil).multiplyScalar(0.075 * Math.max(0.1, S.y))); U.uDisque.value = h > -1 ? 1 - couv : 0;
      const tm = renderer.toneMapping, sh = renderer.shadowMap.autoUpdate; renderer.toneMapping = THREE.NoToneMapping; renderer.shadowMap.autoUpdate = false; U.uGain.value = 1; cc.update(renderer, peintre); U.uDisque.value = 0; U.uGain.value = gainEnv; ce.update(renderer, peintre);
      const vieux = env; env = pm.fromCubemap(rtE.texture).texture; if (vieux) vieux.dispose(); renderer.toneMapping = tm; renderer.shadowMap.autoUpdate = sh; return true;
    },
    couleurBrume(h, couv) { const T = teintes(h); const l = (T.horizon.r + T.horizon.g + T.horizon.b) / 3 * 0.72; return T.horizon.lerp(new THREE.Color(l * 0.95, l, l * 1.04), couv).lerp(T.zenith, 0.12); } };
}

// matiere.js — matières de la rue : patine, relief de la chaussée, lumière indirecte. Commun à rue.js (page seule) et à rue-module.js (rue branchée au casino).
const INT = /^(interieur|bois_sombre|bocal|boite|marbre_int|laiton)/;
/** Patine (UV1) et lumière indirecte cuite. gi : { value } commun, réglable par la page d'accueil. */
export const creerPatch = ({ patine, relief, gi }) => (m) => {
  const dedans = INT.test(m.name) ? 0.62 : m.name === 'rideau' ? 0.75 : 1.22;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.tPatine = { value: patine }; sh.uniforms.tRelief = { value: relief }; sh.uniforms.gi = gi; sh.uniforms.giK = { value: dedans };
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D tPatine, tRelief; uniform float gi, giK;')
      .replace('#include <map_fragment>', '#include <map_fragment>\n#ifdef USE_AOMAP\n diffuseColor.rgb *= texture2D( tPatine, vAoMapUv ).rgb;\n' + (m.name === 'chaussee' ? ' { vec2 e0 = texture2D( tRelief, vAoMapUv ).xy * 2.0 - 1.0; diffuseColor.rgb *= clamp( 1.0 + 1.5 * dot( e0, vec2( 0.3, -0.8 ) ), 0.74, 1.28 ); }\n' : '') + '#endif')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + (m.name === 'chaussee' ? `\n { vec2 e = ( texture2D( tRelief, vAoMapUv ).xy * 2.0 - 1.0 ) * 1.2; normal = normalize( normal + ( viewMatrix * vec4( e.y, 0.0, - e.x, 0.0 ) ).xyz ); }` : ''))
      .replace('#include <aomap_fragment>', `#ifdef USE_AOMAP
        vec3 giT = texture2D( aoMap, vAoMapUv ).rgb; giT = giT * giT * gi * giK;
        vec3 nW = inverseTransformDirection( normal, viewMatrix );
        reflectedLight.indirectDiffuse = material.diffuseColor * giT * ( 1.0 + 0.35 * nW.y * ( 1.0 - abs( nW.y ) * 0.4 ) );
        reflectedLight.indirectSpecular *= clamp( dot( giT, vec3( 0.45 ) ) * 1.3, 0.0, 1.0 );
      #endif`);
  };
  m.customProgramCacheKey = () => (m.name === 'chaussee' ? 'patineR' : 'patine');
};

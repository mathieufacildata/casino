// portraits.js — les personnages jouables, dessinés dans le style de l'application (aplats, trait marine). Dessins originaux ; mêmes tenues que les modèles 3D.
// Repère : 200 × 560, tête vers y 105, pieds vers y 535. En carte basse, on ne voit que le haut (preserveAspectRatio xMidYMin slice).
const M = '#0E3A4B', P = '#F7CDB0', PO = '#EBAE8E', svg = (d, t) => `<svg class="perso" viewBox="0 0 200 560" preserveAspectRatio="xMidYMin slice" role="img" aria-label="${t}"><g stroke="${M}" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round" fill="none">${d}</g></svg>`;
const oeil = (x, c, cils = 0) => `<path d="M${x - 6.5} 117q6.5-6.5 13 0q-6.5 5-13 0z" fill="#fff" stroke="none"/><circle cx="${x}" cy="116.5" r="3.3" fill="${c}" stroke="none"/><circle cx="${x}" cy="116.5" r="1.6" fill="${M}" stroke="none"/><path d="M${x - 7.5} 117q7.5-8.5 15 0" stroke-width="${cils ? 2.8 : 2.2}"/>${cils ? `<path d="M${x + (x > 100 ? 7 : -7)} 116l${x > 100 ? 3.5 : -3.5}-3" stroke-width="2.2"/>` : ''}`;
const visage = (yeux, cils, bouche, joue = '#F2A08C') => `<path d="M73 98c0-24 54-24 54 0v20c0 17-14 31-27 31s-27-14-27-31z" fill="${P}"/><path d="M101 119q4 9-2 11" stroke="${PO}" stroke-width="2.4"/><circle cx="83" cy="129" r="5.5" fill="${joue}" opacity=".55" stroke="none"/><circle cx="117" cy="129" r="5.5" fill="${joue}" opacity=".55" stroke="none"/>${oeil(88, yeux, cils)}${oeil(112, yeux, cils)}${bouche}`;
const rose = (x, y, r, c, k) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" stroke-width="2.4"/><path d="M${x - r * .45} ${y}q${r * .45}-${r * .7} ${r * .8}-${r * .1}q-${r * .1} ${r * .6}-${r * .6} ${r * .35}" stroke="${k}" stroke-width="2"/>`;

const louise = svg(`
<path d="M70 508l-3 22q12 7 24 2l2-24zM107 508l2 24q12 5 24-2l-4-22z" fill="${M}"/>
<path d="M76 296q24 8 48 0q22 96 42 206q-66 26-132 0q20-110 42-206z" fill="#CDBCE0"/><path d="M88 304q-10 110-22 206M112 304q10 110 22 206M100 306v210" stroke="#9A85B8" stroke-width="2.6"/><path d="M38 480q62 25 124 0M35 494q65 26 130 0" stroke="#fff" stroke-width="4"/>
<path d="M65 182q-24 12-25 58q0 28 10 46l17-6q-5-20 2-46z" fill="#FFFDF6"/><path d="M135 182q24 12 25 58q0 28-10 46l-17-6q5-20-2-46z" fill="#FFFDF6"/>
<path d="M50 286l-1 30q5 14 14 8q5-4 4-14l0-30zM150 286l1 30q-5 14-14 8q-5-4-4-14l0-30z" fill="#FFFDF6"/>
<path d="M66 180q34-14 68 0q8 60-8 114q-26 9-52 0q-16-54-8-114z" fill="#FFFDF6"/><path d="M64 194q36 24 72 0" stroke-width="2.6"/><path d="M66 201q5 7 10 3q4 9 11 4q5 8 13 4q8 4 13-4q7 5 11-4q5 4 10-3" stroke-width="2.2"/><path d="M90 222v64M110 222v64M100 220v68" stroke="#D9CDB8" stroke-width="2.4"/>
<path d="M75 284q25 9 50 0l1 15q-26 9-52 0z" fill="#6B4E8E"/><rect x="92" y="284" width="16" height="17" rx="3" fill="#FFD166" stroke-width="2.6"/>
<path d="M66 118q-10-46 34-48q44 2 34 48q3 16-8 20l-4-34q-22 6-44 0l-4 34q-11-4-8-20z" fill="#9A5B2F"/>
<path d="M87 142l-3 38q16 9 32 0l-3-38z" fill="#FFFDF6"/><path d="M85 172q15 7 30 0M86 160q14 6 28 0" stroke="#D9CDB8" stroke-width="2.2"/>
${visage('#3E7FA8', 1, '<path d="M92 137q8 6 16 0q-8-3-16 0z" fill="#D9574A" stroke-width="1.8"/>')}
<path d="M80 105q7-6 14-2M106 103q7-4 14 2" stroke="#7A4522" stroke-width="2.8"/>
<path d="M72 112q-2-28 28-26q30-2 28 26q-8-18-28-18t-28 18z" fill="#9A5B2F"/>
<path d="M72 74q0-34 28-34t28 34z" fill="#F3DDA2"/><path d="M71 62q29 12 58 0l1 13q-30 11-60 0z" fill="#6B4E8E"/><path d="M38 80q62-22 124 0q-8 13-62 13T38 80z" fill="#F3DDA2"/><path d="M52 81q48-12 96 0" stroke="#C9A95F" stroke-width="2.2"/>
<path d="M62 72l-9-7M96 60l10-8" stroke="#1F7A5A" stroke-width="5"/>${rose(70, 66, 10, '#FF9FA8', '#C94F63')}${rose(88, 60, 11, '#FFD9DC', '#E07C8B')}${rose(105, 67, 8, '#FF9FA8', '#C94F63')}`, 'Louise');

const armand = svg(`
<path d="M66 516l-7 14q14 9 32 2l1-16zM108 516l1 16q18 7 32-2l-7-14z" fill="#7A4A2C"/>
<path d="M66 318h68l2 202h-30l-6-150-6 150H64z" fill="#EFE3CB"/><path d="M80 330l-1 186M120 330l1 186" stroke="#CDBB97" stroke-width="2.6"/>
<path d="M62 184q-22 8-24 48l-2 66 20 4 8-72z" fill="#EFE3CB"/><path d="M138 184q22 8 24 48l2 66-20 4-8-72z" fill="#EFE3CB"/><path d="M37 298l-1 24q6 12 15 6q5-4 5-14v-12zM163 298l1 24q-6 12-15 6q-5-4-5-14v-12z" fill="${P}"/><path d="M36 296l20 5M164 296l-20 5" stroke="#fff" stroke-width="5"/>
<path d="M62 182q38-14 76 0q7 80 2 158q-40 12-80 0q-5-78 2-158z" fill="#EFE3CB"/><path d="M84 176l16 74 16-74q-16-6-32 0z" fill="#fff"/><path d="M100 184l-6 9 3 9-5 34 8 15 8-15-5-34 3-9z" fill="#125F7A"/><path d="M83 177l-15 24 12 8-5 7 25 38M117 177l15 24-12 8 5 7-25 38M100 254v88" stroke-width="3"/><circle cx="106" cy="272" r="2.8" fill="${M}"/><circle cx="106" cy="294" r="2.8" fill="${M}"/><path d="M70 304h18M112 304h18M116 224h14" stroke-width="2.6"/><path d="M118 224l3-9 5 5 5-6 0 10z" fill="#FF7A62" stroke-width="2.2"/>
<path d="M86 142l-1 34 15 10 15-10-1-34z" fill="${PO}"/><path d="M84 164l16 15 16-15 1 14-17 11-17-11z" fill="#fff"/>
<path d="M70 104q0-26 30-26t30 26l-2 18-6-16q-22-6-44 0l-6 16z" fill="#3B2A20"/><path d="M71 112q-8-2-6 8q2 9 9 8M129 112q8-2 6 8q-2 9-9 8" fill="${P}"/>
${visage('#6B4A2B', 0, '<path d="M94 141q6 4 12 0" stroke-width="2.6"/>')}
<path d="M79 106q8-6 15-1M106 105q7-5 15 1" stroke="#3B2A20" stroke-width="4"/><path d="M100 131q-8-3-15 3q-5 4-9 1q5 9 14 6q6-2 10-6q4 4 10 6q9 3 14-6q-4 3-9-1q-7-6-15-3z" fill="#3B2A20" stroke-width="1.6"/><path d="M73 98v14M127 98v14" stroke="#3B2A20" stroke-width="5"/>
<path d="M72 80V54q28-9 56 0v26z" fill="#F3DDA2"/><path d="M71 64q29 9 58 0v14q-29 9-58 0z" fill="#0E3A4B"/><path d="M50 82q50-12 100 0q-4 11-50 11T50 82z" fill="#F3DDA2"/>`, 'Armand');

const auguste = svg(`
<path d="M66 516l-7 14q14 9 32 2l1-16zM108 516l1 16q18 7 32-2l-7-14z" fill="#16212B"/>
<path d="M68 380h64l1 140h-27l-6-90-6 90H67z" fill="#8C97A0"/><path d="M80 420v96M120 420v96" stroke="#5F6B75" stroke-width="2.6"/>
<path d="M60 184q-22 8-24 48l-2 70 21 4 9-74z" fill="#2F4553"/><path d="M140 184q22 8 24 48l2 70-21 4-9-74z" fill="#2F4553"/><path d="M35 302l0 22q6 12 15 6q5-4 5-14v-10z" fill="#FFFDF6"/><path d="M165 302l0 22q-6 12-15 6q-5-4-5-14v-10z" fill="#FFFDF6"/>
<path d="M152 322l10 206" stroke-width="6"/><circle cx="152" cy="318" r="7" fill="#FFD166"/>
<path d="M60 182q40-14 80 0q8 70 0 118l10 112q-24 9-46 4l-4-90-4 90q-22 5-46-4l10-112q-8-48 0-118z" fill="#2F4553"/><path d="M82 176l18 92 18-92q-18-6-36 0z" fill="#fff"/><path d="M86 214l14 58 14-58q-14 10-28 0z" fill="#B8893B"/><path d="M96 236h.1M100 248h.1M104 236h.1" stroke-width="4"/><path d="M84 188q16 14 32 0l-6 16q-10 6-20 0z" fill="#7A2A3C"/><circle cx="100" cy="199" r="3" fill="#FFD166" stroke-width="2"/><path d="M81 177l-13 28 13 6-4 8 23 54M119 177l13 28-13 6 4 8-23 54M100 274v50" stroke-width="3"/><path d="M106 262q14 10 22-2" stroke="#FFD166" stroke-width="2.8"/>
<path d="M86 142l-1 34 15 8 15-8-1-34z" fill="${PO}"/><path d="M83 160l17 14 17-14 1 18-18 10-18-10z" fill="#fff"/>
<path d="M71 112q-8-2-6 8q2 9 9 8M129 112q8-2 6 8q-2 9-9 8" fill="${P}"/>
${visage('#4C6B57', 0, '')}
<path d="M72 112q0 44 28 50q28-6 28-50q-4 20-13 20q-15-7-30 0q-9 0-13-20z" fill="#8A5A33"/><path d="M92 139q8 5 16 0q-8-3-16 0z" fill="#D9574A" stroke-width="1.8"/><path d="M100 131q-9-3-16 4q8 3 16 0q8 3 16 0q-7-7-16-4z" fill="#8A5A33" stroke-width="1.8"/>
<path d="M79 106q8-6 15-1M106 105q7-5 15 1" stroke="#6B4326" stroke-width="3.8"/><path d="M72 92q28-10 56 0l0 14q-4-8-10-8H82q-6 0-10 8z" fill="#8A5A33"/>
<path d="M70 84q4-34-3-62q33-10 66 0q-7 28-3 62z" fill="#16212B"/><path d="M69 66q31 9 62 0l1 14q-32 9-64 0z" fill="#7A2A3C"/><path d="M80 28q-2 18 0 32" stroke="#5F7686" stroke-width="4"/><path d="M50 84q8-7 20-4q30 8 60 0q12-3 20 4q-10 13-50 13T50 84z" fill="#16212B"/>`, 'Auguste');

const jeanne = svg(`
<path d="M70 470l-1 46-12 14q16 8 34 2l2-62zM107 470l2 62q18 6 34-2l-12-14-1-46z" fill="${P}"/><path d="M55 528q18 10 38 4l0 9q-20 5-40-3zM145 528q-18 10-38 4l0 9q20 5 40-3z" fill="#B8893B"/>
<path d="M68 300h64q12 60 6 146l-3 26h-29l-6-104-6 104H65l-3-26q-6-86 6-146z" fill="#D8483B"/><path d="M80 316q-6 80-3 150M120 316q6 80 3 150" stroke="#9E2A22" stroke-width="2.6"/>
<path d="M66 184q-20 8-24 44q0 20 6 30l18-6 4-26z" fill="#2B6C8C"/><path d="M134 184q20 8 24 44q0 20-6 30l-18-6-4-26z" fill="#2B6C8C"/><path d="M48 256q2 24 14 46q10 6 14-3q-6-22-10-48zM152 256q-2 24-14 46q-10 6-14-3q6-22 10-48z" fill="${P}"/>
<path d="M66 182q34-13 68 0q6 62 0 126q-34 11-68 0q-6-64 0-126z" fill="#2B6C8C"/><path d="M100 196v110" stroke-width="2.6"/><circle cx="106" cy="214" r="2.6" fill="#fff" stroke="none"/><circle cx="106" cy="236" r="2.6" fill="#fff" stroke="none"/><circle cx="106" cy="258" r="2.6" fill="#fff" stroke="none"/>
<path d="M56 296q44 12 88 0l-8 56q-36 10-72 0z" fill="#D9A55B"/><path d="M58 312q42 11 84 0M61 330q39 10 78 0M76 302l3 52M100 305v52M124 302l-3 52" stroke="#9C6D2C" stroke-width="2.6"/><path d="M66 296q4-12 14-8q6-9 14-2q8-8 15 1q9-7 13 2q9-3 12 7q-34 8-68 0z" fill="#B9C4C4"/><path d="M80 292q6-4 10 0M106 291q6-4 10 1" stroke-width="2.2"/>
<path d="M86 142l-2 36q16 10 32 0l-2-36z" fill="${PO}"/><path d="M78 178q22 22 44 0l5 9q-27 26-54 0z" fill="#FFD166"/>
<path d="M69 122q-4-42 31-42t31 42q0 10-5 14l-5-32q-21 5-42 0l-5 32q-5-4-5-14z" fill="#2E2320"/>
${visage('#5B3B22', 1, '<path d="M90 136q10 9 20 0q-10-2-20 0z" fill="#D9574A" stroke-width="1.8"/>')}
<path d="M79 106q8-6 15-2M106 104q7-4 15 2" stroke="#2E2320" stroke-width="3.2"/><path d="M73 108q2-20 27-20t27 20q-10-12-27-12t-27 12z" fill="#2E2320"/>
<path d="M58 170q-8-62 6-92q14-28 36-28t36 28q14 30 6 92q-10-8-13-22q5-34-6-48q-23-10-46 0q-11 14-6 48q-3 14-13 22z" fill="#FFFDF6"/><path d="M70 98q30-20 60 0" stroke-width="2.6"/><path d="M66 82q34-22 68 0M80 66q20-9 40 0" stroke="#D9CDB8" stroke-width="2.4"/>`, 'Jeanne');
export const PORTRAITS = { dame: louise, jeune: armand, gentilhomme: auguste, parqueuse: jeanne };

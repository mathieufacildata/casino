// Paysage sonore spatialisé du Casino Mauresque — module ES, dépend seulement de three (Web Audio natif).
//
//   import { createSoundscape } from './son/v2/audio3d.js?v=12301721';
//   const son = createSoundscape({ camera, scene });        // rien ne se charge, rien ne joue : COUPÉ par défaut
//   bouton.onclick = () => son.setEnabled(true);            // dans un geste de l'utilisateur
//   son.addSource(estrade, 'orchestre', { place: 'bal' });  // une source = un objet de la scène (ou une position)
//   son.addSource(bouquetDePins, 'pins');  son.addSource(merle, 'oiseau');  son.addSource(dame, 'pas', { surface: 'parquet', talons: true });
//   son.setPlace('bal');  son.setNight(true);  son.setWeather({ rain: 1.2, wind: 18 });
//   son.playAt(table.position, 'jeton_poser');
//   dans la boucle de rendu : son.update(dt);
//
// Chaque source réelle passe par un PannerNode (HRTF) : direction, atténuation par la distance, filtre d'éloignement,
// occlusion derrière un mur, envoi vers la réverbération du lieu. Le nombre de sources réellement jouées est plafonné
// (maxVoices) : les plus audibles gagnent, les autres continuent « en silence » et reprennent au bon endroit.
import { Vector3, Box3 } from 'three';

const ROLL = 0.25;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;

// ------------------------------------------------------------------------------------------------ lieux
// rt : durée de réverbération (s) ; wet : part de salle ; amorti : coupure des aigus de la salle (Hz) ;
// fond : brouhaha non localisé ; pluie : boucles de pluie [nom, gain] quand il pleut.
export const PLACES = {
  parc: { rt: 0.35, wet: 0.05, amorti: 6000, dehors: true, pluie: [['pluie_feuilles', 0.8], ['pluie_gravier', 0.55]] },
  rue: { rt: 0.5, wet: 0.09, amorti: 5000, dehors: true, pluie: [['pluie_gravier', 0.9]] },
  bal: { rt: 2.3, wet: 0.5, amorti: 3800, fond: ['brouhaha_bal', 0.5], pluie: [['pluie_toit', 0.5]] },
  cafe: { rt: 0.7, wet: 0.24, amorti: 2600, fond: ['brouhaha_cafe', 0.45], pluie: [['pluie_toit', 0.6]] },
  jeux: { rt: 0.45, wet: 0.16, amorti: 2000, fond: ['brouhaha_jeux', 0.5], pluie: [['pluie_toit', 0.6]] },
};

// ------------------------------------------------------------------------------------------------ types de sources
// genre : boucle | aleatoire | pistes | causeurs | mouvement | cloche
// ref : distance (m) où le son est à son niveau nominal ; max : au-delà, la source n'est jamais jouée ;
// prio : priorité dans le budget ; salle : part envoyée à la réverbération ; nuit/jour : n'existe qu'à ce moment-là.
export const TYPES = {
  orchestre: { genre: 'pistes', pistes: ['valse', 'polka'], pause: [7, 12], entre: 'applaudissements', ref: 5, max: 90, gain: 1.0, prio: 3, salle: 1 },
  piano: { genre: 'pistes', pistes: ['piano_brahms'], pause: [10, 20], ref: 2.5, max: 40, gain: 0.8, prio: 2.5, salle: 1 },
  causeurs: { genre: 'causeurs', ref: 1.3, max: 16, gain: 0.9, prio: 2, salle: 0.8, voix: true },
  verres: { genre: 'aleatoire', sons: ['verre', 'trinquer', 'verre', 'verre_servi', 'bouchon'], tous: [5, 14], ref: 1.5, max: 18, gain: 0.5, prio: 1 },
  couverts: { genre: 'aleatoire', sons: ['couverts', 'tasse', 'couverts', 'chaise', 'craquement'], tous: [4, 11], ref: 1.5, max: 16, gain: 0.45, prio: 1 },
  jetons: { genre: 'aleatoire', sons: ['jetons', 'jeton_poser', 'jetons', 'pieces'], tous: [3, 9], ref: 1.2, max: 14, gain: 0.5, prio: 1.2 },
  cartes: { genre: 'aleatoire', sons: ['carte_poser', 'carte_poser', 'cartes_battre'], tous: [4, 12], ref: 1.2, max: 12, gain: 0.5, prio: 1.2 },
  billard: { genre: 'aleatoire', sons: ['billard'], tous: [6, 16], ref: 2, max: 18, gain: 0.5, prio: 1.2 },
  petits_chevaux: { genre: 'aleatoire', sons: ['petits_chevaux', 'jetons'], tous: [14, 30], ref: 2, max: 18, gain: 0.55, prio: 1.4 },
  public: { genre: 'aleatoire', sons: ['rire', 'toux', 'craquement', 'froufrou'], tous: [8, 22], ref: 2, max: 18, gain: 0.4, prio: 0.8 },
  pas: { genre: 'mouvement', foulee: 0.72, ref: 1.2, max: 14, gain: 0.45, prio: 1 },
  froufrou: { genre: 'mouvement', foulee: 1.1, son: 'froufrou', ref: 1, max: 7, gain: 0.3, prio: 0.6 },
  pins: { genre: 'boucle', son: 'pins', vent: true, ref: 6, max: 70, gain: 0.8, prio: 1.2, salle: 0 },
  feuillus: { genre: 'boucle', son: 'feuillus', vent: true, ref: 5, max: 55, gain: 0.8, prio: 1.2, salle: 0 },
  buisson: { genre: 'aleatoire', sons: ['buisson'], tous: [9, 25], vent: true, ref: 2, max: 15, gain: 0.4, prio: 0.6 },
  oiseau: { genre: 'aleatoire', sons: ['oiseau'], tous: [5, 16], jour: true, farouche: 7, ref: 4, max: 60, gain: 0.7, prio: 1.1, salle: 0.3 },
  grillons: { genre: 'boucle', son: 'grillons', nuit: true, sec: true, ref: 4, max: 45, gain: 0.7, prio: 1 },
  mer: { genre: 'boucle', son: 'mer', ref: 60, max: 3000, attenuation: 0.35, gain: 0.8, prio: 1.5, salle: 0 },
  fontaine: { genre: 'boucle', son: 'fontaine', ref: 2, max: 30, gain: 0.8, prio: 1.3 },
  reverbere: { genre: 'boucle', son: 'reverbere', nuit: true, allumage: 'gaz_allumage', ref: 1, max: 7, gain: 0.7, prio: 0.5 },
  fiacre: { genre: 'boucle', son: 'fiacre', roulant: true, hasard: ['cheval', 40], ref: 5, max: 70, gain: 0.9, prio: 2 },
  cloche: { genre: 'cloche', son: 'cloche', ref: 40, max: 5000, attenuation: 0.3, gain: 0.3, prio: 2.5, salle: 0.2 },
};

const SURFACES = { gravillons: 'pas_gravillons', terre: 'pas_gravier', aiguilles: 'pas_sablon', carrelage: 'pas_carrelage', pierre: 'pas_pierre', bois: 'pas_bois', tapis: 'pas_tapis', trottoir: 'pas_pave', parquet: 'pas_parquet', gravier: 'pas_gravier', sable: 'pas_sable', pave: 'pas_pave', herbe: 'pas_herbe', talons: 'pas_talons' };
const VOIX_F = ['if_sara', 'ef_dora', 'pf_dora', 'bf_emma'], VOIX_H = ['im_nicola', 'em_alex', 'pm_alex', 'bm_george', 'bm_daniel'];
// Voix off : chapitres proposés selon le lieu (parc : avant puis après la visite d'une salle).
const CHAPITRES = { arrivee: 'parc', facade: 'parc', bal: 'bal', cafe: 'cafe', jeux: 'jeux', incendie: 'parc', conclusion: 'parc' };

export function createSoundscape(options = {}) {
  const camera = options.camera, scene = options.scene || null;
  const base = options.base || new URL('./', import.meta.url).href;
  const maxVoices = options.maxVoices || 16;
  const rand = options.random || Math.random;
  const clock = options.clock || (() => new Date());
  const places = { ...PLACES, ...(options.places || {}) };
  const types = { ...TYPES, ...(options.types || {}) };
  const onSpeech = options.onSpeech || (() => {});        // (texte | null, objet) : bribe entendue de près
  const onCaption = options.onCaption || (() => {});      // (texte | null, idChapitre) : sous-titres de la voix off
  const exclus = new Set(options.chapitresExclus || []);  // chapitres de voix off jamais déclenchés (ex. ['incendie'])
  const rnd = (a, b) => a + rand() * (b - a);
  // economie : les sources qui ne parlent que par moments (oiseau, verres, pas, bribes) ne réservent plus de voie entre deux sons.
  // cloison(depuis, vers) : { cut, gain } pour une porte ou un mur entre deux lieux ; null = rien entre eux. Lieu 'dehors' = tout lieu de plein air.
  // frequence : fréquence de décodage réduite (24000 sur téléphone : moitié moins de mémoire). limiteur : garde-fou contre la saturation.
  const eco = !!options.economie, cloison = options.cloison || null; let nTirs = 0;

  let ctx = options.context || null, enabled = false, volume = 0.9;
  let master, dryBus, bedBus, voiceBus, revIn, revA, revB, revAG, revBG, revCur = 'A';
  let manifest = options.manifest || null, manifestP = null;
  let place = options.place || 'parc', night = false, rain = 0, wind = 0.3;
  let lastRank = -1, pending = 0;
  const buffers = new Map(), sources = new Set(), temps = new Set(), occluders = [], beds = {};
  const L = new Vector3(), F = new Vector3(), U = new Vector3(), tmp = new Vector3(), tmp2 = new Vector3();
  let narration = false, visited = false, voice = null, narrNext = 0, narrIndex = null; const played = new Set();
  const loads = [];

  // ---------------------------------------------------------------- chargement
  const track = (p) => { pending++; loads.push(p); const done = () => { pending--; }; p.then(done, done); return p; };
  function loadManifest() {
    if (manifest) return Promise.resolve(manifest);
    if (!manifestP) manifestP = track(fetch(base + 'sons/sons.json').then((r) => r.json()).then((m) => (manifest = m)));
    return manifestP;
  }
  function decode(url) {
    return fetch(url).then((r) => { if (!r.ok) throw new Error(url + ' : ' + r.status); return r.arrayBuffer(); })
      .then((d) => new Promise((ok, ko) => {
        let dec = ctx; if (options.frequence) try { dec = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 1, options.frequence); } catch (e) { dec = ctx; }
        dec.decodeAudioData(d, ok, ko);
      }));
  }
  // nom : entrée de sons.json, ou adresse d'un fichier (réplique d'un personnage, par exemple)
  const usage = new Map();
  function load(name) {
    if (ctx) usage.set(name, ctx.currentTime);
    if (!buffers.has(name)) {
      const p = track(options.loader ? Promise.resolve(options.loader(name, ctx))
        : loadManifest().then((m) => decode(m.sons[name] ? base + 'sons/' + m.sons[name].fichier : new URL(name, base).href)));
      p.then((buf) => seal(name, buf), () => buffers.delete(name));
      buffers.set(name, p);
    }
    return buffers.get(name);
  }
  const info = (name) => (manifest && manifest.sons[name]) || null;
  // Raccord de boucle : fond les 20 dernières ms de la boucle vers l'amorce (voir la v1).
  function seal(name, buf) {
    const m = info(name);
    if (!m || m.genre !== 'boucle' || buf._sealed || !buf.getChannelData) return;
    buf._sealed = true;
    const sr = buf.sampleRate, ls = Math.round(ROLL * sr), le = Math.round((ROLL + m.duree) * sr), k = Math.min(ls, Math.round(0.02 * sr));
    if (le > buf.length) return;
    for (let c = 0; c < buf.numberOfChannels; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < k; i++) { const w = (i + 1) / k; d[le - k + i] = d[le - k + i] * (1 - w) + d[ls - k + i] * w; }
    }
  }

  // ---------------------------------------------------------------- graphe
  const gainNode = (v) => { const g = ctx.createGain(); g.gain.value = v; g.gain.setValueAtTime(v, ctx.currentTime); return g; };
  const to = (param, v, tc = 0.12) => param.setTargetAtTime(v, ctx.currentTime, tc);

  // Réponse de salle fabriquée par calcul : bruit décroissant, aigus amortis, quelques premières réflexions.
  function makeIR(p) {
    const sr = ctx.sampleRate, n = Math.max(1, Math.round(p.rt * 1.25 * sr)), buf = ctx.createBuffer(2, n, sr);
    let seed = 1234567 + Math.round(p.rt * 1000);
    const r = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296) * 2 - 1;
    const a = Math.exp(-2 * Math.PI * p.amorti / sr);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c); let lpS = 0, e = 0;
      for (let i = 0; i < n; i++) {
        const t = i / sr, x = r(); lpS = (1 - a) * x + a * lpS;
        d[i] = i < 0.004 * sr ? 0 : lpS * 2.2 * Math.exp(-6.91 * t / p.rt) + x * 0.4 * Math.exp(-6.91 * t / (p.rt * 0.5));
      }
      for (let k = 0; k < 6; k++) { const i = Math.round((0.008 + 0.011 * k + 0.003 * (r() + 1)) * sr); if (i < n) d[i] += (r() > 0 ? 1 : -1) * 5 * Math.pow(0.75, k); }
      let slow = 0; const hp = Math.exp(-2 * Math.PI * 90 / sr);                 // pas de grave sous 90 Hz dans la salle : sinon elle gronde
      for (let i = 0; i < n; i++) { slow = (1 - hp) * d[i] + hp * slow; d[i] -= slow; }
      for (let i = 0; i < n; i++) e += d[i] * d[i];
      const g = 1 / Math.sqrt(e || 1); for (let i = 0; i < n; i++) d[i] *= g;
    }
    return buf;
  }

  function init() {
    if (!ctx) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false; ctx = new AC({ latencyHint: 'interactive' }); }
    master = gainNode(0);
    const coupeBas = ctx.createBiquadFilter(); coupeBas.type = 'highpass'; coupeBas.frequency.value = 35; coupeBas.Q.value = 0.7;      // retire l'infra-grave inutile
    if (options.limiteur && ctx.createDynamicsCompressor) {          // le gain final compense la remontée automatique du compresseur
      const c = ctx.createDynamicsCompressor(); c.threshold.value = -9; c.knee.value = 6; c.ratio.value = 14; c.attack.value = 0.003; c.release.value = 0.18;
      const g = gainNode(1.1); master.connect(coupeBas); coupeBas.connect(c); c.connect(g); g.connect(ctx.destination);
    } else { master.connect(coupeBas); coupeBas.connect(ctx.destination); }
    dryBus = gainNode(1); bedBus = gainNode(1); voiceBus = gainNode(1); revIn = gainNode(1);
    revA = ctx.createConvolver(); revB = ctx.createConvolver(); revAG = gainNode(0); revBG = gainNode(0);
    revA.normalize = revB.normalize = false;
    revIn.connect(revA); revIn.connect(revB); revA.connect(revAG); revB.connect(revBG);
    for (const n of [dryBus, bedBus, voiceBus, revAG, revBG]) n.connect(master);
    return true;
  }
  function applyPlaceReverb(seconds = 1.5) {
    const p = places[place] || places.parc, next = revCur === 'A' ? 'B' : 'A';
    const conv = next === 'A' ? revA : revB, gIn = next === 'A' ? revAG : revBG, gOut = next === 'A' ? revBG : revAG;
    conv.buffer = makeIR(p);
    to(gIn.gain, p.wet, seconds / 3); to(gOut.gain, 0, seconds / 3); revCur = next;
  }

  // ---------------------------------------------------------------- voies spatialisées
  function channel(def, spatial = true) {
    const input = gainNode(0), filter = ctx.createBiquadFilter(), send = gainNode(0);
    filter.type = 'lowpass'; filter.frequency.value = 18000; filter.Q.value = 0.5;
    input.connect(filter); filter.connect(send); send.connect(revIn);
    let panner = null;
    if (spatial) {
      panner = ctx.createPanner();
      panner.panningModel = options.hrtf === false ? 'equalpower' : 'HRTF';
      panner.distanceModel = 'inverse'; panner.refDistance = def.ref || 1; panner.rolloffFactor = def.attenuation != null ? def.attenuation : 1;
      panner.maxDistance = 10000;
      filter.connect(panner); panner.connect(dryBus);
    } else filter.connect(dryBus);
    return { input, filter, send, panner };
  }
  function setPannerPos(p, v) {
    if (p.positionX) { const t = ctx.currentTime; p.positionX.setTargetAtTime(v.x, t, 0.03); p.positionY.setTargetAtTime(v.y, t, 0.03); p.positionZ.setTargetAtTime(v.z, t, 0.03); }
    else p.setPosition(v.x, v.y, v.z);
  }
  function freeChannel(ch, after = 0.4) {
    to(ch.input.gain, 0, 0.08);
    setTimeoutAudio(after, () => { for (const n of [ch.input, ch.filter, ch.send, ch.panner]) if (n) try { n.disconnect(); } catch (e) { /* déjà débranché */ } });
  }
  // minuterie sur l'horloge audio (marche aussi en rendu hors ligne, où setTimeout n'a pas de sens)
  const timers = [];
  function setTimeoutAudio(delay, fn) { timers.push({ at: ctx.currentTime + delay, fn }); }

  const attenuation = (def, d) => { const ref = def.ref || 1, k = def.attenuation != null ? def.attenuation : 1; return ref / (ref + k * Math.max(0, d - ref)); };

  function segmentHitsBox(a, b, box) {            // le segment a-b traverse-t-il la boîte ? (méthode des tranches)
    let t0 = 0, t1 = 1;
    for (const ax of ['x', 'y', 'z']) {
      const d = b[ax] - a[ax];
      if (Math.abs(d) < 1e-9) { if (a[ax] < box.min[ax] || a[ax] > box.max[ax]) return false; continue; }
      let u0 = (box.min[ax] - a[ax]) / d, u1 = (box.max[ax] - a[ax]) / d; if (u0 > u1) [u0, u1] = [u1, u0];
      t0 = Math.max(t0, u0); t1 = Math.min(t1, u1); if (t0 > t1) return false;
    }
    return true;
  }
  const DUR = { cut: 550, gain: 0.3 };
  function occluded(s) { const o = ecran(s); return o === true ? DUR : o || null; }          // null, ou { cut, gain } : ce que la paroi laisse passer
  function ecran(s) {
    if (s.place === 'dehors') { if (!(places[place] || {}).dehors) return cloison ? cloison('dehors', place) : true; }
    else if (cloison && s.place && s.place !== place && !s.def.partout) return cloison(s.place, place);
    else if (s.place && s.place !== place && !(s.def.partout)) return true;       // autre pièce : derrière un mur
    for (const box of occluders) if (!box.containsPoint(L) && !box.containsPoint(s.pos) && segmentHitsBox(L, s.pos, box)) return true;
    return false;
  }

  // facteur d'ambiance : jour/nuit, vent, pluie
  function envFactor(def) {
    let f = 1;
    if (def.nuit) f *= night ? 1 : 0;
    if (def.jour) f *= night ? 0 : 1;
    if (def.vent) f *= 0.2 + 0.8 * wind;
    if (def.sec) f *= 1 - rain;
    return f;
  }

  function play(ch, name, { gain = 1, rate = 1, when = 0, seg = null } = {}) {
    return load(name).then((buf) => {
      if (!enabled) return null;
      const m = info(name), n = ctx.createBufferSource(), g = gainNode(gain);
      n.buffer = buf; n.playbackRate.value = rate; n.connect(g); g.connect(ch.input); usage.set(name, ctx.currentTime);
      const segs = m && m.segments;
      if (segs && segs.length) { const sg = segs[seg != null ? seg % segs.length : Math.floor(rand() * segs.length)]; n.start(Math.max(ctx.currentTime, when), sg[0], sg[1]); n._dur = sg[1] / rate; n._seg = segs.indexOf(sg); }
      else { n.start(Math.max(ctx.currentTime, when)); n._dur = buf.duration / rate; }
      return n;
    }).catch(() => null);
  }

  // ---------------------------------------------------------------- vie d'une source
  function activate(s) {
    s.real = true; s.ch = channel(s.def, !s.soi);
    const now = ctx.currentTime, def = s.def;
    if (def.genre === 'boucle') {
      load(def.son).then((buf) => {
        if (!s.real || s.node) return;
        const m = info(def.son), dur = m ? m.duree : buf.duration - 2 * ROLL, n = ctx.createBufferSource();
        n.buffer = buf; n.loop = true; n.loopStart = ROLL; n.loopEnd = ROLL + dur; n.playbackRate.value = s.rate;
        n.connect(s.ch.input); n.start(0, ROLL + (((ctx.currentTime - s.t0) * s.rate) % dur + dur) % dur); s.node = n;
      }).catch(() => {});
    } else if (def.genre === 'pistes') startTrack(s, now);
  }
  function deactivate(s) {
    s.real = false; const ch = s.ch, node = s.node; s.ch = null; s.node = null;
    if (!ch) return;
    freeChannel(ch);
    if (node) setTimeoutAudio(0.35, () => { try { node.stop(); } catch (e) { /* déjà arrêtée */ } });
  }
  // Orchestre : le morceau avance sur l'horloge même quand la source n'est pas jouée ; on la rejoint en cours de route.
  function trackState(s, now) {
    let name = s.def.pistes[s.ti % s.def.pistes.length]; if (typeof name !== 'string') name = types[s.type].pistes[0];          // un appelant peut se tromper de champ : on joue le morceau par défaut plutôt que rien
    const m = info(name);
    return { name, dur: m ? m.duree : 90, t: now - s.t0 };
  }
  function startTrack(s, now) {
    const st = trackState(s, now);
    if (st.t < 0 || st.t >= st.dur - 0.5 || !s.real) return;
    const ti = s.ti;
    load(st.name).then((buf) => {
      if (!s.real || s.node || s.ti !== ti) return;
      const off = ctx.currentTime - s.t0; if (off >= buf.duration - 0.3) return;
      const n = ctx.createBufferSource(); n.buffer = buf; n.connect(s.ch.input); n.start(0, Math.max(0, off)); s.node = n;
      n.onended = () => { if (s.node === n) s.node = null; };
    }).catch(() => {});
  }

  // Un son bref : par la voie de la source si elle en a une, sinon par une voie passagère prise dans le budget.
  function tirer(s, name, o = {}) {
    if (s.ch) return play(s.ch, name, o);
    if (!eco || !s.audible) return null;
    const def = s.def, prio = s.opts.prio || def.prio;
    if (prio <= 1 && temps.size >= maxVoices * 0.4) return null;          // les bruits secondaires ne prennent jamais plus de 4 voies sur 10
    return ponctuel(s.obj.getWorldPosition ? s.obj : s.pos, name, { def, gain: levelOf(s, s.env) * (o.gain || 1), variante: o.seg, rate: o.rate, prio, place: s.place, vif: true });
  }
  function tickSource(s, now, dt) {
    const def = s.def, f = envFactor(def);
    if (def.genre === 'pistes') {
      if (!manifest) return;
      const st = trackState(s, now);
      if (st.t >= st.dur) {                       // fin du morceau : applaudissements, pause, morceau suivant
        if (s.real && def.entre && f > 0) play(s.ch, def.entre, { gain: 0.8 });
        s.ti++; s.t0 = now + rnd(def.pause[0], def.pause[1]); s.node = null;
      } else if (s.real && !s.node && st.t >= 0 && !s.starting) { s.starting = true; setTimeoutAudio(0.5, () => { s.starting = false; }); startTrack(s, now); }
    } else if (def.genre === 'aleatoire') {
      if (def.farouche && s.dist < def.farouche) s.mute = now + 10;      // l'oiseau se tait quand on approche
      if (now >= s.next) {
        const k = def.jour ? 1 + 2.5 * rain + wind : 1;
        s.next = now + rnd(def.tous[0], def.tous[1]) * k;
        if ((s.real || eco) && f > 0 && now >= (s.mute || 0)) tirer(s, def.sons[Math.floor(rand() * def.sons.length)], { gain: rnd(0.55, 1), rate: rnd(0.95, 1.06) });
      }
    } else if (def.genre === 'causeurs') {
      if (now >= s.next) {
        if (s.turns <= 0) { s.turns = 3 + Math.floor(rand() * 5); s.next = now + rnd(3, 9); return; }      // silence entre deux échanges
        s.turns--; s.who = (s.who + 1) % s.voices.length;
        const name = 'bribes_' + s.voices[s.who], m = info(name);
        const seg = m ? Math.floor(rand() * m.segments.length) : 0, d = m ? m.segments[seg][1] : 2.5;
        s.next = now + d + rnd(0.25, 1.1);
        if (s.real || eco) {
          tirer(s, name, { seg, gain: rnd(0.8, 1) });
          if (s.real && s.dist < 3 && m && m.textes) { onSpeech(m.textes[seg], s.obj); setTimeoutAudio(d, () => onSpeech(null, s.obj)); }
        }
      }
    } else if (def.genre === 'mouvement') {
      const moved = s.pos.distanceTo(s.prev); s.prev.copy(s.pos);
      if (moved < 5) s.acc += moved;                                    // au-delà : téléportation, pas une marche
      if (s.acc >= def.foulee) {
        s.acc = Math.min(s.acc - def.foulee, def.foulee * 0.5);
        if (s.real || eco) {
          const surf = typeof s.opts.surface === 'function' ? s.opts.surface(s.pos) : (s.opts.surface || 'gravier');
          const name = def.son || ((s.opts.talons && surf === 'parquet') ? SURFACES.talons : SURFACES[surf] || SURFACES.gravier);
          tirer(s, name, { gain: rnd(0.6, 1), rate: rnd(0.93, 1.08) });
        }
      }
    } else if (def.genre === 'boucle') {
      if (def.roulant) { const moved = s.pos.distanceTo(s.prev); s.prev.copy(s.pos); s.speed = lerp(s.speed || 0, dt > 0 ? moved / dt : 0, 0.2); }
      if (def.hasard && s.real && rand() < dt / def.hasard[1]) play(s.ch, def.hasard[0], { gain: 0.7 });
      if (def.allumage && s.wasNight === false && night && s.real) play(s.ch, def.allumage, { gain: 0.8 });
      s.wasNight = night;
    } else if (def.genre === 'cloche') {
      const d = clock(), key = d.getHours() * 60 + d.getMinutes();
      if (s.lastKey == null) s.lastKey = key;
      if (key !== s.lastKey) {
        s.lastKey = key;
        const n = d.getMinutes() === 0 ? (d.getHours() % 12 || 12) : d.getMinutes() === 30 ? 1 : 0;      // l'heure sonne ses coups, la demie un seul
        s.strikes = n; s.next = now + 0.2;
      }
      if (s.strikes > 0 && now >= s.next) { s.strikes--; s.next = now + 2.4; if (s.real || eco) tirer(s, def.son, { gain: 1 }); }
    }
  }

  function levelOf(s, f) {
    const def = s.def; let g = def.gain * (s.opts.gain != null ? s.opts.gain : 1) * f;
    if (def.roulant) g *= clamp((s.speed || 0) / 1.5, 0, 1);
    return g;
  }

  // Classement : qui a droit à une vraie voie ? Les plus audibles d'abord, avec un peu d'inertie pour éviter le clignotement.
  const estBref = (d) => d.genre !== 'boucle' && d.genre !== 'pistes';
  function rank() {
    const list = [];
    for (const s of sources) {
      if (s.obj.getWorldPosition) s.obj.getWorldPosition(s.pos); else s.pos.copy(s.obj.position || s.obj);
      s.dist = s.soi ? 0 : s.pos.distanceTo(L);
      s.occ = s.soi ? false : occluded(s);
      const f = envFactor(s.def);
      s.env = f;
      const timed = s.def.nuit || s.def.jour || s.def.sec;
      const audible = s.dist <= (s.opts.max || s.def.max) && (f > 0 || (!timed && s.def.genre !== 'boucle'));
      s.audible = audible; s.score = audible && !(eco && estBref(s.def)) ? (s.opts.prio || s.def.prio) * attenuation(s.def, s.dist) * Math.max(0.05, levelOf(s, Math.max(f, 0.2))) * (s.occ ? s.occ.gain * 1.17 : 1) * (s.real ? 1.3 : 1) : 0;
      if (s.score > 0.0015) list.push(s);
    }
    list.sort((a, b) => b.score - a.score);
    const budget = Math.max(0, maxVoices - temps.size), keep = new Set(list.slice(0, budget));
    for (const s of sources) { if (s.real && !keep.has(s)) deactivate(s); }
    for (const s of keep) { if (!s.real) activate(s); }
  }

  function applySpatial(s) {
    const ch = s.ch, def = s.def; if (!ch) return;
    const d = s.dist;
    let cut = 20000 / (1 + d / 45);                                       // l'air mange les aigus avec la distance
    if (def.voix) cut = Math.min(cut, Math.exp(lerp(Math.log(9000), Math.log(650), clamp((d - 2) / 11, 0, 1))));     // de près des mots, de loin un rythme
    if (s.occ) cut = Math.min(cut, s.occ.cut);
    to(ch.filter.frequency, cut, 0.15);
    to(ch.input.gain, levelOf(s, s.env) * (s.occ ? s.occ.gain : 1), 0.2);
    const p = places[place] || places.parc;
    to(ch.send.gain, (def.salle != null ? def.salle : 0.6) * Math.sqrt(attenuation(def, d)) * (p.dehors ? 0.6 : 1), 0.2);
    if (ch.panner) setPannerPos(ch.panner, s.pos);
    if (s.node && s.node.playbackRate && def.vent) to(s.node.playbackRate, s.rate * (0.92 + 0.2 * wind), 0.5);
  }

  // ---------------------------------------------------------------- fonds non localisés (brouhaha, pluie)
  function bed(name, target) {
    let b = beds[name];
    if (!b) { if (target <= 0) return; b = beds[name] = { gain: gainNode(0), node: null }; b.gain.connect(bedBus); }
    to(b.gain.gain, target, 0.5);
    if (target > 0 && !b.node && !b.loading) {
      b.loading = true;
      load(name).then((buf) => {
        b.loading = false; if (b.node || !enabled) return;
        const m = info(name), dur = m ? m.duree : buf.duration - 2 * ROLL, n = ctx.createBufferSource();
        n.buffer = buf; n.loop = true; n.loopStart = ROLL; n.loopEnd = ROLL + dur; n.connect(b.gain); n.start(0, ROLL + rand() * dur * 0.9); b.node = n;
      }).catch(() => { b.loading = false; });
    }
    if (target <= 0 && b.node) { const n = b.node; b.node = null; setTimeoutAudio(2.5, () => { try { n.stop(); } catch (e) { /* déjà arrêtée */ } }); }
  }
  function applyBeds() {
    if (!ctx || !enabled) return;
    const p = places[place] || places.parc, want = {};
    if (p.fond) want[p.fond[0]] = p.fond[1];
    if (rain > 0.02) for (const [n, g] of p.pluie || []) want[n] = g * (0.25 + 0.75 * rain);
    for (const n of new Set([...Object.keys(beds), ...Object.keys(want)])) bed(n, want[n] || 0);
  }

  // ---------------------------------------------------------------- voix off (un chapitre à la fois, une fois par visite)
  function narrData() {
    if (!narrIndex) narrIndex = track(fetch(base + 'voix/narration.json').then((r) => r.json()).then((d) => Object.fromEntries(d.chapitres.map((c) => [c.id, c]))));
    return narrIndex;
  }
  function duck(on) { to(dryBus.gain, on ? 0.4 : 1, 0.4); to(bedBus.gain, on ? 0.4 : 1, 0.4); to(revIn.gain, on ? 0.4 : 1, 0.4); }
  function stopVoice(reason = 'coupe') {
    if (!voice) return; const v = voice; voice = null;
    if ((ctx.currentTime - v.t0) / v.dur < 0.6 && !v.manual) played.delete(v.id);
    v.node.onended = null; to(v.gain.gain, 0, 0.1); setTimeoutAudio(0.4, () => { try { v.node.stop(); } catch (e) { /* déjà arrêtée */ } });
    duck(false); onCaption(null, v.id);
  }
  let token = 0;
  function playChapter(id, manual) {
    if (!CHAPITRES[id] || exclus.has(id) || !enabled) return Promise.resolve(false);
    stopVoice(); played.add(id); const my = ++token;
    return Promise.all([narrData(), load('voix/' + 'voix_' + id + '.mp3')]).then(([index, buf]) => {
      if (my !== token || !enabled || voice) return false;
      const n = ctx.createBufferSource(), g = gainNode(1); n.buffer = buf; n.connect(g); g.connect(voiceBus);
      voice = { id, node: n, gain: g, t0: ctx.currentTime + 0.4, dur: buf.duration, cues: (index[id] && index[id].sous_titres) || [], manual, shown: null };
      duck(true); n.start(voice.t0);
      n.onended = () => { if (!voice || voice.node !== n) return; voice = null; duck(false); onCaption(null, id); narrNext = ctx.currentTime + 2.5; };
      return true;
    }).catch(() => { played.delete(id); return false; });
  }
  function tickNarration(now) {
    if (voice) {
      const t = now - voice.t0, c = voice.cues.find((q) => t >= q.t0 && t <= q.t1 + 0.25), text = c ? c.texte : null;
      if (text !== voice.shown) { voice.shown = text; onCaption(text, voice.id); }
      return;
    }
    if (!narration || now < narrNext) return;
    const q = (place === 'parc' ? (visited ? ['incendie', 'conclusion'] : ['arrivee', 'facade']) : [place]).filter((id) => CHAPITRES[id] && !exclus.has(id));
    const next = q.find((id) => !played.has(id));
    narrNext = now + 1.5;
    if (next) playChapter(next, false);
  }

  // ---------------------------------------------------------------- sons ponctuels et sons du visiteur
  function ponctuel(position, name, o = {}) {
    if (!enabled) return Promise.resolve(false);
    const def = o.def ? { ...o.def, gain: o.gain } : { ref: o.ref || 1.5, attenuation: 1, salle: o.salle != null ? o.salle : 0.6, voix: !!o.voix, gain: o.gain != null ? o.gain : 0.7 };
    const mobile = position && position.getWorldPosition ? position : null, pos = mobile ? mobile.getWorldPosition(new Vector3()) : position && position.isVector3 ? position.clone() : new Vector3().copy(position.position || position);
    const d = pos.distanceTo(L), score = (o.prio || 2) * attenuation(def, d) * def.gain;
    if (temps.size + [...sources].filter((s) => s.real).length >= maxVoices) {          // budget plein : on cède la voie la plus faible, si elle est plus faible
      const weakest = [...sources].filter((s) => s.real).sort((a, b) => a.score - b.score)[0];
      if (!weakest || weakest.score > score) return Promise.resolve(false);
      deactivate(weakest);
    }
    const ch = channel(def, !o.soi), t = { ch, pos, def, place: o.place || null, mobile };
    temps.add(t); nTirs++;
    const occ = !o.soi && occluded({ pos, place: t.place, def });
    ch.input.gain.setValueAtTime(def.gain * (occ ? occ.gain : 1), ctx.currentTime);
    ch.filter.frequency.setValueAtTime(Math.min(occ ? occ.cut : 20000, 20000 / (1 + d / 45), def.voix && o.vif ? Math.exp(lerp(Math.log(9000), Math.log(650), clamp((d - 2) / 11, 0, 1))) : 20000), ctx.currentTime);
    ch.send.gain.setValueAtTime((def.salle != null ? def.salle : 0.6) * Math.sqrt(attenuation(def, d)) * (occ ? occ.gain : 1), ctx.currentTime);
    if (ch.panner) { if (ch.panner.positionX) { ch.panner.positionX.value = pos.x; ch.panner.positionY.value = pos.y; ch.panner.positionZ.value = pos.z; } else ch.panner.setPosition(pos.x, pos.y, pos.z); }
    return play(ch, name, { seg: o.variante, rate: o.rate || 1 }).then((n) => {
      setTimeoutAudio((n ? n._dur : 0) + 0.3, () => { temps.delete(t); freeChannel(ch, 0.2); });
      if (n && o.texte) { onSpeech(o.texte, position); setTimeoutAudio(n._dur, () => onSpeech(null, position)); }
      return !!n;
    });
  }
  // Sons du visiteur lui-même (pas, bicyclette, phonographe) : sans panoramique, hors budget (coût négligeable).
  let nSoi = 0;
  function deSoi(name, { gain = 1, rate = 1, salle = 0.5 } = {}) {
    if (!enabled) return; const ch = channel({ ref: 1 }, false); ch.input.gain.setValueAtTime(gain, ctx.currentTime); ch.send.gain.setValueAtTime(salle, ctx.currentTime); nSoi++;
    play(ch, name, { rate }).then((n) => setTimeoutAudio((n ? n._dur : 0) + 0.6, () => { nSoi--; freeChannel(ch, 0.1); }));
  }
  const continus = new Set();
  function boucleDeSoi(name) {          // boucle tenue : gain et vitesse réglés à chaque image ; chargée au premier gain non nul, arrêtée après 3 s de silence
    const b = { g: null, n: null, vide: 0, attente: false, regler(v, rate = 1) {
      if (!enabled || (v <= 0.0005 && !b.n)) return;
      if (!b.g) { b.g = gainNode(0); b.g.connect(dryBus); }
      to(b.g.gain, v, 0.07);
      if (b.n) { to(b.n.playbackRate, rate, 0.1); b.vide = v <= 0.0005 ? b.vide || ctx.currentTime : 0; if (b.vide && ctx.currentTime - b.vide > 3) b.stop(); return; }
      if (b.attente) return; b.attente = true;
      load(name).then((buf) => { b.attente = false; if (!enabled || b.n || !b.g) return; const m = info(name), n = ctx.createBufferSource(); n.buffer = buf; n.loop = true; n.loopStart = ROLL; n.loopEnd = ROLL + m.duree; n.playbackRate.value = rate; n.connect(b.g); n.start(0, ROLL + rand() * m.duree * 0.9); b.n = n; b.vide = 0; }).catch(() => { b.attente = false; });
    }, stop() { if (b.n) { try { b.n.stop(); } catch (e) { /* déjà arrêtée */ } b.n = null; } b.vide = 0; if (b.g) { b.g.disconnect(); b.g = null; } } };
    continus.add(b); return b;
  }

  // ---------------------------------------------------------------- API
  function addSource(obj, type, opts = {}) {
    const def = { ...(types[type] || types.public), ...(opts.def || {}) };
    if (opts.pistes) def.pistes = opts.pistes;
    const voices = opts.voix || [VOIX_F[Math.floor(rand() * VOIX_F.length)], VOIX_H[Math.floor(rand() * VOIX_H.length)]];
    const s = { obj, type, def, opts, place: opts.place || null, soi: !!opts.soi, pos: new Vector3(), prev: new Vector3(), real: false, ch: null, node: null,
      dist: 1e9, score: 0, acc: 0, t0: -rand() * 60, rate: rnd(0.94, 1.06), ti: 0, next: rnd(0.5, def.tous ? def.tous[1] : 3), turns: 3, who: 0, voices };
    if (def.genre === 'pistes') s.t0 = (ctx ? ctx.currentTime : 0) + (opts.depart != null ? opts.depart : 1.5);
    if (obj.getWorldPosition) obj.getWorldPosition(s.pos); else s.pos.copy(obj.position || obj);
    s.prev.copy(s.pos);
    sources.add(s); lastRank = -1;
    return { remove() { if (s.real) deactivate(s); sources.delete(s); }, source: s,
      /** Position de lecture d'un orchestre : { piste, t, mesure } (mesure : numéro à partir de 1 quand le morceau a ses temps repérés). */
      position() {
        if (def.genre !== 'pistes' || !ctx) return null;
        const st = trackState(s, ctx.currentTime), m = info(st.name);
        if (st.t < 0 || st.t >= st.dur) return { piste: null, t: 0, mesure: 0 };
        let mesure = 0; if (m && m.mesures) { while (mesure < m.mesures.length && m.mesures[mesure] <= st.t) mesure++; }
        return { piste: st.name, t: st.t, mesure };
      } };
  }

  const api = {
    addSource, deSoi, boucleDeSoi, load, info, get bus() { return dryBus; }, get entreeSalle() { return revIn; },
    /** Parcourt la scène : tout objet portant userData.son = { type, ...options } devient une source. */
    scan(root = scene) { const out = []; if (root) root.traverse((o) => { const d = o.userData && o.userData.son; if (d && !o.userData._sonHandle) { o.userData._sonHandle = addSource(o, d.type, d); out.push(o); } }); return out; },
    /** Mur ou bâtiment qui étouffe les sons : une Box3 en coordonnées monde. */
    addOccluder(box) { occluders.push(box instanceof Box3 ? box : new Box3().setFromObject(box)); },
    /** Lieu où se trouve l'auditeur : 'parc' | 'rue' | 'bal' | 'cafe' | 'jeux' (ou une clé de l'option places). */
    setPlace(name) {
      if (!places[name] || name === place) return; place = name; if (name !== 'parc' && name !== 'rue') visited = true;
      if (voice && CHAPITRES[voice.id] !== name && !voice.manual) stopVoice();
      if (ctx && enabled) { applyPlaceReverb(); applyBeds(); lastRank = -1; narrNext = ctx.currentTime + 1.2; }
    },
    /** Météo : accepte l'objet de live.js ({ rain en mm/h, wind en km/h }) ou des niveaux directs { pluie: 0..1, vent: 0..1 }. */
    setWeather(w = {}) {
      if (w.pluie != null) rain = clamp(w.pluie, 0, 1); else if (w.rain != null) rain = clamp(w.rain / 5, 0, 1);
      if (w.vent != null) wind = clamp(w.vent, 0, 1); else if (w.wind != null) wind = clamp((w.wind - 2) / 38, 0.05, 1);
      applyBeds();
    },
    setNight(on) { night = !!on; lastRank = -1; },
    setVolume(v) { volume = clamp(+v || 0, 0, 1); if (ctx && enabled) to(master.gain, volume, 0.05); },
    /** Coupé par défaut. Le premier setEnabled(true) doit venir d'un geste (clic, toucher). */
    setEnabled(on) {
      on = !!on; if (on === enabled) return;
      if (on) {
        if (!master && !init()) return;
        enabled = true; if (ctx.resume && ctx.state === 'suspended' && !options.context) ctx.resume().catch(() => {});
        loadManifest().catch(() => {});
        to(master.gain, volume, 0.15); applyPlaceReverb(0.3); applyBeds(); lastRank = -1; narrNext = ctx.currentTime + 1.5;
      } else {
        stopVoice(); for (const b of continus) b.stop(); for (const s of sources) if (s.real) deactivate(s);
        for (const n of Object.keys(beds)) bed(n, 0);
        to(master.gain, 0, 0.08); enabled = false;
        for (const t of timers.splice(0)) t.fn();          // rien ne reste en suspens : arrêts et débranchements immédiats
        if (!options.context) setTimeout(() => { if (!enabled && ctx) ctx.suspend().catch(() => {}); }, 600);
      }
    },
    /** Son ponctuel à un endroit (interaction, réplique) : nom de sons.json ou adresse d'un fichier. */
    playAt(position, name, o = {}) { return ponctuel(position, name, o); },
    /** Voix off : activée, elle raconte un chapitre par lieu. `chapitresExclus` (option) ou exclude() retire des chapitres, par exemple 'incendie' en mode quête. */
    setNarration(on) { narration = !!on; if (!narration) stopVoice(); else if (ctx) narrNext = ctx.currentTime + 0.5; },
    playChapter(id) { return playChapter(id, true); },
    stopNarration() { stopVoice(); },
    exclude(ids = []) { exclus.clear(); for (const id of ids) exclus.add(id); if (voice && exclus.has(voice.id)) stopVoice(); },
    /** À appeler à chaque image. dt en secondes. */
    update(dt = 0.016) {
      if (!enabled || !ctx) return;
      const now = ctx.currentTime;
      if (camera) {
        camera.updateMatrixWorld && camera.updateMatrixWorld();
        const e = camera.matrixWorld.elements; L.set(e[12], e[13], e[14]); F.set(-e[8], -e[9], -e[10]).normalize(); U.set(e[4], e[5], e[6]).normalize();
        const l = ctx.listener;
        if (l.positionX) { for (const [p, v] of [[l.positionX, L.x], [l.positionY, L.y], [l.positionZ, L.z], [l.forwardX, F.x], [l.forwardY, F.y], [l.forwardZ, F.z], [l.upX, U.x], [l.upY, U.y], [l.upZ, U.z]]) p.setTargetAtTime(v, now, 0.03); }
        else { l.setPosition(L.x, L.y, L.z); l.setOrientation(F.x, F.y, F.z, U.x, U.y, U.z); }
      }
      for (let i = timers.length - 1; i >= 0; i--) if (timers[i].at <= now) { const t = timers.splice(i, 1)[0]; t.fn(); }
      if (now - lastRank >= 0.1 || lastRank < 0) { lastRank = now; rank(); }
      else for (const s of sources) { if (s.obj.getWorldPosition) s.obj.getWorldPosition(s.pos); else s.pos.copy(s.obj.position || s.obj); s.dist = s.soi ? 0 : s.pos.distanceTo(L); }
      for (const t of temps) if (t.mobile && t.ch.panner) { t.mobile.getWorldPosition(t.pos); setPannerPos(t.ch.panner, t.pos); }
      if (options.frequence && now - (usage.t || 0) > 5) {          // téléphone : les morceaux de musique pèsent le plus, on rend leur mémoire quand on s'éloigne
        usage.t = now; const pris = new Set(); for (const s of sources) if (s.real && s.def.pistes) for (const n of s.def.pistes) pris.add(n);
        for (const [n, q] of usage) { const m = info(n); if (m && m.genre === 'piste' && now - q > 40 && !pris.has(n)) { buffers.delete(n); usage.delete(n); } }
      }
      for (const s of sources) { tickSource(s, now, dt); if (s.real) applySpatial(s); }
      tickNarration(now);
    },
    /** Attend la fin des chargements en cours (utile pour un rendu hors ligne ou un écran d'attente). */
    async ready() { while (pending > 0) await Promise.allSettled(loads.splice(0)); },
    stats() { let real = 0; for (const s of sources) if (s.real) real++; return { sources: sources.size, reelles: real, ponctuelles: temps.size, soi: nSoi, tirs: nTirs, max: maxVoices, tampons: buffers.size, lieu: place, nuit: night, pluie: rain, vent: wind, chapitre: voice ? voice.id : null }; },
    get context() { return ctx; },
  };
  return api;
}

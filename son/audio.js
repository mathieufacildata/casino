// Ambiance sonore du Casino Mauresque — module ES sans dépendance (Web Audio).
//
//   import { createAmbience } from '../son/audio.js';
//   const son = createAmbience();                 // rien n'est chargé, rien ne joue : le son est COUPÉ par défaut
//   bouton.onclick = () => son.setEnabled(true);  // à appeler DANS un geste de l'utilisateur (règle des mobiles)
//   son.setPlace('bal');                          // 'parc' | 'bal' | 'cafe' | 'jeux' — fondu croisé de 1,5 s
//   son.setNight(true);                           // parc : grillons la nuit, oiseaux le jour
//   son.setVolume(0.8);                           // 0..1
//   son.setNarration(true);                       // voix off : un chapitre par lieu, une seule fois par visite
//   son.playChapter('incendie');                  // chapitre à la demande (rejoue même s'il a déjà été entendu)
//
// Les fichiers sont cherchés à côté de ce module (option `base` pour un autre dossier) et ne sont
// téléchargés qu'au moment où un lieu en a besoin.

const FADE = 1.5;          // fondu croisé entre lieux, en secondes
const ROLL = 0.25;         // amorce au début de chaque boucle : la boucle utile va de ROLL à ROLL + durée

// Boucles : durée utile exacte (s). Chaque fichier contient en plus 0,25 s d'amorce avant et après, copies
// de la fin et du début : la boucle reste sans couture même si le décodeur décale le son de quelques ms.
const LOOPS = {
  bal_musique: 99.60363, cafe_piano: 54.67104, bal_foule: 26, cafe_ambiance: 26, jeux_ambiance: 26,
  parc_vent_mer: 24, parc_oiseaux: 18, parc_grillons: 9,
};

// Couches : un fichier, éventuellement filtré. La valse du bal sert trois fois : en direct dans la salle,
// étouffée par les murs dans la salle de jeux, très lointaine dans le parc. Elle ne s'interrompt donc pas
// quand on passe d'un lieu à l'autre.
const LAYERS = {
  musique: { file: 'bal_musique', bus: 'music' },
  musique_voisine: { file: 'bal_musique', bus: 'music', lowpass: 420, late: true },
  musique_loin: { file: 'bal_musique', bus: 'music', lowpass: 1100, highpass: 220, late: true },
  bal_foule: { file: 'bal_foule' },
  cafe_piano: { file: 'cafe_piano', bus: 'music' },
  cafe_ambiance: { file: 'cafe_ambiance' },
  jeux_ambiance: { file: 'jeux_ambiance' },
  parc_vent_mer: { file: 'parc_vent_mer' },
  parc_oiseaux: { file: 'parc_oiseaux' },
  parc_grillons: { file: 'parc_grillons' },
};

// Mélange par lieu (gains linéaires) et sons ponctuels tirés au hasard : [fichier, gain, poids].
const PLACES = {
  parc: {
    mix: (night) => ({ parc_vent_mer: 1, musique_loin: 0.12, ...(night ? { parc_grillons: 0.8 } : { parc_oiseaux: 0.9 }) }),
    shots: [], every: [0, 0],
  },
  bal: {
    mix: () => ({ musique: 1, bal_foule: 0.8 }),
    shots: [['rire_dame', 0.5, 3], ['rire_monsieur', 0.45, 3], ['pas', 0.5, 3], ['verre', 0.3, 2], ['applaudissements', 0.5, 1]],
    every: [4, 11],
  },
  cafe: {
    mix: () => ({ cafe_piano: 0.8, cafe_ambiance: 1 }),
    shots: [['verre', 0.5, 3], ['tasse', 0.5, 4], ['couverts', 0.45, 4], ['chaise', 0.4, 2], ['bouchon', 0.5, 1],
      ['rire_dame', 0.3, 1], ['rire_monsieur', 0.3, 1], ['pas', 0.3, 1]],
    every: [3, 8],
  },
  jeux: {
    mix: () => ({ musique_voisine: 0.35, jeux_ambiance: 1 }),
    shots: [['jeton', 0.5, 4], ['jetons_pile', 0.5, 3], ['cartes_battues', 0.5, 3], ['cartes_donnees', 0.5, 3],
      ['billard', 0.5, 3], ['petits_chevaux', 0.5, 1], ['annonce', 0.4, 1]],
    every: [3, 9],
  },
};

// Voix off : chapitres proposés automatiquement selon le lieu (le parc a deux séries : avant et après la visite).
const CHAPTERS = {
  arrivee: 'parc', facade: 'parc', bal: 'bal', cafe: 'cafe', jeux: 'jeux', incendie: 'parc', conclusion: 'parc',
};
const DUCK_MUSIC = 0.3, DUCK_AMB = 0.55;   // niveaux de la musique et des ambiances pendant la voix

export function createAmbience(options = {}) {
  const base = options.base || new URL('./', import.meta.url).href;
  const onCaption = options.onCaption || (() => {});     // (texte | null, idChapitre)
  const onChapter = options.onChapter || (() => {});     // (idChapitre, 'debut' | 'fin' | 'coupe')
  const rnd = (a, b) => a + Math.random() * (b - a);

  let ctx = null, master = null, musicBus = null, ambBus = null, voiceBus = null;
  let enabled = false, place = PLACES[options.place] ? options.place : 'parc', night = false, volume = 0.8;
  let narration = false, visitedRoom = false, narrationIndex = null;
  const buffers = new Map();     // fichier -> Promise<AudioBuffer>
  const layers = {};             // id -> { gain, input, target }
  const sources = {};            // fichier -> { node, out }
  const played = new Set();      // chapitres déjà entendus pendant cette visite
  let shotTimer = 0, lastShot = '', stopTimer = 0, narrTimer = 0, captionTimer = 0, unlockBound = false;
  let voice = null;              // { id, node, gain, t0, cues, dur }
  let applySeq = 0;

  // ---------------------------------------------------------------- chargement différé
  function load(file) {
    if (!buffers.has(file)) {
      const p = fetch(base + file + '.mp3')
        .then((r) => { if (!r.ok) throw new Error(file + ' : ' + r.status); return r.arrayBuffer(); })
        .then((data) => new Promise((res, rej) => ctx.decodeAudioData(data, res, rej)));
      p.catch(() => buffers.delete(file));
      buffers.set(file, p);
    }
    return buffers.get(file);
  }

  function ramp(param, value, seconds) {
    const now = ctx.currentTime;
    if (param.cancelAndHoldAtTime) param.cancelAndHoldAtTime(now);
    else { param.cancelScheduledValues(now); param.setValueAtTime(param.value, now); }
    param.linearRampToValueAtTime(value, now + seconds);
  }

  // ---------------------------------------------------------------- graphe audio
  function mkGain(v) {          // gain avec un point de départ explicite, pour que les fondus partent toujours de la bonne valeur
    const g = ctx.createGain(); g.gain.value = v; g.gain.setValueAtTime(v, ctx.currentTime); return g;
  }

  function init() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC({ latencyHint: 'playback' });
    master = mkGain(0); master.connect(ctx.destination);
    musicBus = mkGain(1); ambBus = mkGain(1); voiceBus = mkGain(1);
    musicBus.connect(master); ambBus.connect(master); voiceBus.connect(master);
    return true;
  }

  function sourceOut(file) {
    if (!sources[file]) { const out = ctx.createGain(); sources[file] = { node: null, out, wanted: false }; }
    return sources[file];
  }

  function layer(id) {
    if (layers[id]) return layers[id];
    const def = LAYERS[id], gain = mkGain(0);
    let head = sourceOut(def.file).out;
    for (const [type, f] of [['lowpass', def.lowpass], ['highpass', def.highpass]]) {
      if (!f) continue;
      const q = ctx.createBiquadFilter(); q.type = type; q.frequency.value = f; q.Q.value = 0.707;
      head.connect(q); head = q;
    }
    head.connect(gain); gain.connect(def.bus === 'music' ? musicBus : ambBus);
    return (layers[id] = { gain, target: 0 });
  }

  // Raccord de boucle : les 20 dernières millisecondes de la boucle sont fondues vers l'amorce (même musique,
  // une période plus tôt). L'échantillon qui précède le saut devient ainsi le voisin exact de celui qui le suit :
  // pas de clic, même avec le petit bruit de compression du MP3.
  function seal(buf, dur) {
    if (buf._sealed) return; buf._sealed = true;
    const sr = buf.sampleRate, ls = Math.round(ROLL * sr), le = Math.round((ROLL + dur) * sr), k = Math.min(ls, Math.round(0.02 * sr));
    if (le > buf.length) return;
    for (let c = 0; c < buf.numberOfChannels; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < k; i++) { const w = (i + 1) / k; d[le - k + i] = d[le - k + i] * (1 - w) + d[ls - k + i] * w; }
    }
  }

  function startSource(file) {
    const s = sourceOut(file);
    s.wanted = true;
    if (s.node || s.loading) return;
    s.loading = true;
    load(file).then((buf) => {
      s.loading = false;
      if (!s.wanted || s.node || !enabled) return;
      const n = ctx.createBufferSource(), dur = Math.min(LOOPS[file], buf.duration - 2 * ROLL + 0.2);
      seal(buf, dur);
      n.buffer = buf; n.loop = true; n.loopStart = ROLL; n.loopEnd = ROLL + dur;
      n.connect(s.out);
      // la musique part du début ; les ambiances d'un point au hasard, pour ne pas toujours commencer pareil
      n.start(0, ROLL + (file === 'bal_musique' || file === 'cafe_piano' ? 0 : Math.random() * dur * 0.9));
      s.node = n;
    }).catch(() => { s.loading = false; });
  }

  function stopUnused() {
    for (const file of Object.keys(sources)) {
      const s = sources[file];
      const used = Object.keys(layers).some((id) => LAYERS[id].file === file && layers[id].target > 0);
      if (used && enabled) continue;
      s.wanted = false;
      if (s.node) { try { s.node.stop(); } catch (e) { /* déjà arrêtée */ } s.node.disconnect(); s.node = null; }
      // libère la mémoire des boucles d'un lieu quitté (le fichier reste dans le cache HTTP du navigateur)
      if (file !== 'bal_musique') buffers.delete(file);
    }
  }

  // Applique le mélange du lieu courant : fondu croisé de toutes les couches.
  function apply(seconds = FADE) {
    if (!ctx) return;
    const seq = ++applySeq;
    const mix = enabled ? PLACES[place].mix(night) : {};
    const ids = new Set([...Object.keys(layers), ...Object.keys(mix)]);
    for (const id of ids) {
      const target = mix[id] || 0, l = layer(id);
      l.target = target;
      if (target > 0) {
        // les couches « tardives » (musique lointaine : 1,2 Mo pour un son très discret) attendent que l'essentiel soit chargé
        if (LAYERS[id].late && !sources[LAYERS[id].file].node) setTimeout(() => { if (seq === applySeq && enabled) startSource(LAYERS[id].file); }, 2500);
        else startSource(LAYERS[id].file);
      }
      ramp(l.gain.gain, target, seconds);
    }
    clearTimeout(stopTimer);
    stopTimer = setTimeout(stopUnused, (seconds + 0.3) * 1000);
    scheduleShot();
  }

  // ---------------------------------------------------------------- sons ponctuels
  function scheduleShot() {
    clearTimeout(shotTimer);
    const p = PLACES[place];
    if (!enabled || !p.shots.length) return;
    shotTimer = setTimeout(() => { fireShot(); scheduleShot(); }, rnd(p.every[0], p.every[1]) * 1000);
  }

  function fireShot() {
    if (!enabled || document.hidden || !ctx || ctx.state !== 'running') return;
    const here = place, list = PLACES[here].shots.filter((s) => s[0] !== lastShot);
    let r = Math.random() * list.reduce((a, s) => a + s[2], 0), pick = list[0];
    for (const s of list) { r -= s[2]; if (r <= 0) { pick = s; break; } }
    lastShot = pick[0];
    load(pick[0]).then((buf) => {
      if (!enabled || place !== here) return;
      const n = ctx.createBufferSource(), g = ctx.createGain();
      n.buffer = buf; n.playbackRate.value = rnd(0.94, 1.07);
      g.gain.value = pick[1] * rnd(0.45, 1);
      n.connect(g);
      if (ctx.createStereoPanner) { const pan = ctx.createStereoPanner(); pan.pan.value = rnd(-0.8, 0.8); g.connect(pan); pan.connect(ambBus); }
      else g.connect(ambBus);
      n.start();
    }).catch(() => {});
  }

  // ---------------------------------------------------------------- voix off
  function narrationData() {
    if (!narrationIndex) {
      narrationIndex = fetch(base + 'narration.json').then((r) => r.json())
        .then((d) => Object.fromEntries(d.chapitres.map((c) => [c.id, c])));
      narrationIndex.catch(() => { narrationIndex = null; });
    }
    return narrationIndex;
  }

  function duck(on) {
    if (!ctx) return;
    ramp(musicBus.gain, on ? DUCK_MUSIC : 1, on ? 0.6 : 1.2);
    ramp(ambBus.gain, on ? DUCK_AMB : 1, on ? 0.6 : 1.2);
  }

  function stopVoice(reason = 'coupe') {
    clearTimeout(narrTimer); clearInterval(captionTimer);
    if (!voice) return;
    const v = voice; voice = null;
    const heard = (ctx.currentTime - v.t0) / v.dur;
    if (heard < 0.6 && reason === 'coupe' && !v.forced) played.delete(v.id);   // trop peu entendu : il sera reproposé
    v.node.onended = null;
    ramp(v.gain.gain, 0, 0.3);
    setTimeout(() => { try { v.node.stop(); } catch (e) { /* déjà arrêtée */ } }, 350);
    duck(false); onCaption(null, v.id); onChapter(v.id, reason);
  }

  // Joue un chapitre. Jamais deux à la fois : celui qui parlait est coupé d'abord.
  function playChapter(id, opts = {}) {
    if (!CHAPTERS[id]) return Promise.resolve(false);
    if (!enabled || !ctx) return Promise.resolve(false);
    stopVoice('coupe');
    played.add(id);
    const token = (playChapter.token = (playChapter.token || 0) + 1);
    return Promise.all([narrationData(), load('voix_' + id)]).then(([index, buf]) => {
      if (token !== playChapter.token || !enabled || voice) return false;
      const n = ctx.createBufferSource(), g = mkGain(1);
      n.buffer = buf; n.connect(g); g.connect(voiceBus);
      const cues = (index[id] && index[id].sous_titres) || [];
      voice = { id, node: n, gain: g, t0: ctx.currentTime + 0.5, cues, dur: buf.duration, forced: !!opts.manual };
      duck(true); onChapter(id, 'debut');
      n.start(voice.t0);
      let shown = null;
      captionTimer = setInterval(() => {
        if (!voice || voice.id !== id) return;
        const t = ctx.currentTime - voice.t0, c = cues.find((q) => t >= q.t0 && t <= q.t1 + 0.25);
        const text = c ? c.texte : null;
        if (text !== shown) { shown = text; onCaption(text, id); }
      }, 100);
      n.onended = () => {
        if (!voice || voice.node !== n) return;
        clearInterval(captionTimer); voice = null; buffers.delete('voix_' + id);
        duck(false); onCaption(null, id); onChapter(id, 'fin');
        narrTimer = setTimeout(autoNarrate, 2500);          // enchaîne sur le chapitre suivant du même lieu, s'il y en a un
      };
      return true;
    }).catch(() => { played.delete(id); return false; });
  }

  // Chapitre proposé automatiquement : le premier pas encore entendu pour le lieu courant.
  function autoNarrate() {
    clearTimeout(narrTimer);
    if (!narration || !enabled || voice) return;
    const queue = place === 'parc' ? (visitedRoom ? ['incendie', 'conclusion'] : ['arrivee', 'facade']) : [place];
    const next = queue.find((id) => !played.has(id));
    if (next) narrTimer = setTimeout(() => { if (narration && enabled && !voice && CHAPTERS[next] === place) playChapter(next); }, 1200);
  }

  // ---------------------------------------------------------------- déverrouillage (navigateurs mobiles)
  function resume() {
    if (!ctx || !enabled) return;
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
    try { const s = ctx.createBufferSource(); s.buffer = ctx.createBuffer(1, 1, 22050); s.connect(ctx.destination); s.start(0); } catch (e) { /* sans effet */ }
  }
  function bindUnlock() {
    if (unlockBound) return; unlockBound = true;
    // si setEnabled(true) n'a pas été appelé dans un geste, le premier toucher suivant débloque le son
    for (const ev of ['pointerdown', 'keydown', 'touchend']) window.addEventListener(ev, resume, { passive: true });
    document.addEventListener('visibilitychange', () => {
      if (!ctx) return;
      if (document.hidden) ctx.suspend().catch(() => {}); else if (enabled) ctx.resume().catch(() => {});
    });
  }

  // ---------------------------------------------------------------- API publique
  return {
    /** Lieu courant : 'parc' | 'bal' | 'cafe' | 'jeux'. Fondu croisé de 1,5 s. */
    setPlace(name) {
      if (!PLACES[name] || name === place) return;
      if (name !== 'parc') visitedRoom = true;
      place = name;
      if (voice && CHAPTERS[voice.id] !== name && !voice.forced) stopVoice('coupe');
      apply(); autoNarrate();
    },
    /** Son actif ou coupé. Coupé par défaut ; le premier setEnabled(true) doit venir d'un geste (clic, toucher). */
    setEnabled(on) {
      on = !!on;
      if (on === enabled) return;
      if (on && !ctx && !init()) return;
      enabled = on;
      if (on) {
        bindUnlock(); resume();
        ramp(master.gain, volume, 0.4); apply(0.8); autoNarrate();
      } else {
        clearTimeout(shotTimer); stopVoice('coupe');
        ramp(master.gain, 0, 0.3); apply(0.3);
        setTimeout(() => { if (!enabled && ctx) ctx.suspend().catch(() => {}); }, 700);
      }
    },
    /** Parc : grillons la nuit, oiseaux le jour. */
    setNight(on) { on = !!on; if (on === night) return; night = on; if (place === 'parc') apply(3); },
    /** Volume général, de 0 à 1. */
    setVolume(v) { volume = Math.min(1, Math.max(0, +v || 0)); if (ctx && enabled) ramp(master.gain, volume, 0.15); },
    /** Voix off activée ou non. Activée, elle raconte un chapitre par lieu, une seule fois par visite. */
    setNarration(on) { narration = !!on; if (narration) autoNarrate(); else stopVoice('coupe'); },
    /** Joue un chapitre à la demande : 'arrivee' | 'facade' | 'bal' | 'cafe' | 'jeux' | 'incendie' | 'conclusion'. */
    playChapter(id) { return playChapter(id, { manual: true }); },
    /** Coupe la voix en cours sans désactiver la narration. */
    stopNarration() { stopVoice('coupe'); },
    get state() { return { enabled, place, night, volume, narration, chapter: voice ? voice.id : null, played: [...played] }; },
  };
}

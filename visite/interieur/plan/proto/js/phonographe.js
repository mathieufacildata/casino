// Phonographe à pavillon (vers 1905 ; la radio grand public n'existait pas). Les œuvres du domaine public déjà rendues passent, en direct, par un filtre de cylindre de cire :
// bande étroite (320 à 3 000 Hz), résonances du pavillon, légère saturation, pleurage d'un tour à l'autre (160 tours par minute), souffle et craquements.
export function creerPhonographe(S, o = {}) {
  const ordre = o.ordre || ['valse', 'polka', 'piano_brahms'], pos = o.position || null; let actif = false, G = null, n = null, bruit = null, i = 0, t = 0, etape = 'arret', demande = 0, montee = 0;
  function graphe() {
    const c = S.context, f = (type, hz, q = 0.7, db = 0) => { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = hz; b.Q.value = q; b.gain.value = db; return b; }, g = (v) => { const x = c.createGain(); x.gain.value = v; return x; };
    const entree = g(1.5), chaine = [entree, f('highpass', 320), f('highpass', 300, 0.9), f('peaking', 1050, 1.3, 7), f('peaking', 2200, 2.2, 5)], sat = c.createWaveShaper(), K = new Float32Array(1025); for (let k = 0; k < 1025; k++) { const x = k / 512 - 1; K[k] = Math.tanh(1.7 * x + 0.12) - Math.tanh(0.12); } sat.curve = K;
    chaine.push(sat, f('lowpass', 3000, 0.8), f('lowpass', 3300, 0.6)); for (let k = 1; k < chaine.length; k++) chaine[k - 1].connect(chaine[k]);
    const souffle = g(0), sortie = g(0), mur = f('lowpass', 16000, 0.5), salle = g(pos ? 0.45 : 0.12); chaine[chaine.length - 1].connect(sortie); souffle.connect(f('lowpass', 5200)).connect(sortie); sortie.connect(mur); mur.connect(salle); salle.connect(S.entreeSalle);
    let p = null; if (pos) { p = c.createPanner(); p.panningModel = o.hrtf === false ? 'equalpower' : 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = 2; p.rolloffFactor = 1; if (p.positionX) { p.positionX.value = pos.x; p.positionY.value = pos.y; p.positionZ.value = pos.z; } else p.setPosition(pos.x, pos.y, pos.z); mur.connect(p); p.connect(S.bus); } else mur.connect(S.bus);
    const lfo = [[160 / 60, 2.6], [0.43, 2.2]].map(([hz, cents]) => { const a = c.createOscillator(), b = g(cents); a.frequency.value = hz; a.connect(b); a.start(); return [a, b]; });
    return { entree, souffle, sortie, mur, salle, p, lfo };
  }
  const vers = (p, v, tc) => p.setTargetAtTime(v, S.context.currentTime, tc);
  function couper() { demande++; if (n) { try { n.stop(); } catch (e) { /* finie */ } n = null; } if (bruit) { try { bruit.stop(); } catch (e) { /* finie */ } bruit = null; } if (G) { const g = G; G = null; g.lfo.forEach(([a]) => { try { a.stop(); } catch (e) { /* finie */ } }); g.sortie.disconnect(); g.mur.disconnect(); g.salle.disconnect(); if (g.p) g.p.disconnect(); } etape = 'arret'; }
  async function poser() { // remonter à la manivelle, poser la pointe, puis la musique
    etape = 'charge'; const moi = ++demande, nom = ordre[i++ % ordre.length]; let buf, bs; try { [buf, bs] = await Promise.all([S.load(nom), S.load('phono_souffle')]); } catch (e) { etape = 'pause'; t = 5; return; } if (moi !== demande || !G) return; const c = S.context, m = S.info('phono_souffle');
    if (o.depart && !pos) { S.deSoi('phono_depart', { gain: 0.28, salle: 0.1 }); montee = c.currentTime + 2.1; } else montee = c.currentTime + 0.3;
    if (!bruit) { bruit = c.createBufferSource(); bruit.buffer = bs; bruit.loop = true; bruit.loopStart = 0.25; bruit.loopEnd = 0.25 + m.duree; bruit.connect(G.souffle); bruit.start(montee, 0.25); } G.souffle.gain.setTargetAtTime(1.1, montee, 0.05);
    n = c.createBufferSource(); n.buffer = buf; n.playbackRate.value = 0.985; if (n.detune) G.lfo.forEach(([, b]) => b.connect(n.detune)); n.connect(G.entree); n.start(montee + 1.3); etape = 'joue'; const moiN = n; t = 1.3 + (montee - c.currentTime) + buf.duration / 0.985 + 0.8; void moiN;
  }
  const api = { position: pos, get actif() { return actif; }, get etape() { return etape; }, basculer() { actif = !actif; if (!actif) couper(); }, arreter() { actif = false; couper(); },
    maj(dt, e) { if (e) { if (e.proche && !actif) { actif = true; } else if (!e.proche && actif) { api.loin = (api.loin || 0) + dt; if (G) vers(G.sortie.gain, 0, 0.3); if (api.loin > 1.5) { actif = false; couper(); } return; } else if (!e.proche) return; api.loin = 0; }
      if (!actif || !S.context) return; if (!G) { G = graphe(); etape = 'pause'; t = 0; }
      vers(G.sortie.gain, (o.gain || 0.5) * (e && e.ecran ? e.ecran.gain : 1), 0.2); if (e) vers(G.mur.frequency, e.ecran ? e.ecran.cut : 16000, 0.2);
      if (etape === 'charge') return; if ((t -= dt) > 0) return; if (etape === 'joue') { etape = 'pause'; t = o.pause || 5; n = null; vers(G.souffle.gain, 0, 0.2); } else poser(); } };
  return api;
}

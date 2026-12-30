// micro.js — parler au micro. Coupé par défaut ; on l'allume à la main, après un avertissement ; il ne reste jamais allumé d'une visite à l'autre.
// Rien n'est enregistré par la visite. La reconnaissance vocale est celle du navigateur : selon l'appareil, la voix peut partir chez Google ou Apple.
export function creerMicro({ entendu, dire }) { // entendu(texte) ; dire(message) affiche une ligne d'état
  const Reco = globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition; if (!Reco) return null; const S = { accord: false, ecoute: null };
  const couper = () => { const r = S.ecoute; S.ecoute = null; if (r) { r.onresult = r.onerror = r.onend = null; try { r.abort(); } catch { /* rien */ } } };
  function ecouter() { couper(); const r = S.ecoute = new Reco(); r.lang = 'fr-FR'; r.interimResults = false; r.maxAlternatives = 1; let recu = false; const rate = (m) => { recu = true; S.ecoute = null; dire(m); };
    r.onresult = (e) => { recu = true; S.ecoute = null; const t = e.results[0][0].transcript.trim(); if (t) entendu(t); }; r.onerror = (e) => { if (/not-allowed|service/.test(e.error)) { S.accord = false; rate('Le micro est refusé par l’appareil. Vous pouvez écrire.'); } else rate('Je n’ai rien entendu. Touchez le micro et parlez.'); }; r.onend = () => { if (!recu) rate('Je n’ai rien entendu. Touchez le micro et parlez.'); };
    dire('Je vous écoute…'); try { r.start(); } catch { rate('Le micro ne répond pas. Vous pouvez écrire.'); } }
  document.addEventListener('visibilitychange', () => { if (document.hidden && S.ecoute) { couper(); dire('Micro coupé.'); } });
  return { etat: S, couper, ecouter, accepter() { S.accord = true; ecouter(); }, avis: 'Allumer le micro ? Votre voix sert seulement à comprendre la question. La visite ne l’enregistre pas, mais votre navigateur peut l’envoyer à Google ou à Apple pour la transcrire. Enfants : demandez d’abord à un adulte.' };
}

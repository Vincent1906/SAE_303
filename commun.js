const API = 'https://web-mmi2.iutbeziers.fr/~damien.marill/jardin-api';
// le seul truc en dur, tout le reste vient de l'API
const MON_TRACKER = 't02-sud-centre-ouest';
const PACK = 'jardin';

async function lireApi(chemin) {
  const reponse = await fetch(API + chemin);
  if (!reponse.ok) throw new Error(chemin + ' a répondu ' + reponse.status);
  const json = await reponse.json();
  return json.data;
}

function lirePlants(plants) {
  return Promise.all(plants.map((plant) => lireApi('/plants/' + plant.code)));
}

function creer(balise, classe, texte) {
  const element = document.createElement(balise);
  if (classe) element.className = classe;
  if (texte !== undefined) element.textContent = texte;
  return element;
}

function mesure(plant, capteur) {
  return (plant.latest || []).find((m) => m.sensor === capteur);
}

function nombreFr(valeur, decimales = 1) {
  // tiret si la sonde a rien envoyé, pas de "null" à l'écran
  if (valeur === null || valeur === undefined || Number.isNaN(valeur)) return '—';
  return Number(valeur).toLocaleString('fr-FR', { minimumFractionDigits: decimales, maximumFractionDigits: decimales });
}

function nombreCourt(valeur) {
  if (valeur === null || valeur === undefined) return '—';
  return Number(valeur).toLocaleString('fr-FR', { maximumFractionDigits: 1 });
}

function decimalesPour(unite) {
  return unite === 'mS/cm' ? 2 : 1;
}

function valeurEtUnite(m) {
  if (!m || m.v === null) return '—';
  return nombreFr(m.v, decimalesPour(m.unit)) + (m.unit ? ' ' + m.unit : '');
}

const ETATS = {
  ok: 'Sol correct',
  dry: 'Sol trop sec',
  wet: 'Sol trop humide',
  unknown: 'Pas de mesure',
};

function cleEtat(statut) {
  return statut && ETATS[statut.state] ? statut.state : 'unknown';
}

function creerPastille(statut) {
  const cle = cleEtat(statut);
  const pastille = creer('span', 'pastille', ETATS[cle]);
  pastille.dataset.etat = cle;
  return pastille;
}

function zoneIdeale(plant) {
  const statut = plant.soil_status;
  return statut && statut.min != null && statut.max != null ? [statut.min, statut.max] : null;
}

// un peu de marge au-dessus de la zone idéale pour que la jauge respire
function echelleHumidite(zone) {
  return zone ? Math.ceil((zone[1] * 1.6) / 10) * 10 : 100;
}

// l'API donne l'heure en UTC, on affiche celle de Paris
const PARIS = 'Europe/Paris';
const formatHeure = new Intl.DateTimeFormat('fr-FR', { hour: 'numeric', minute: '2-digit', hourCycle: 'h23', timeZone: PARIS });
const formatJour = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', timeZone: PARIS });

function heureParis(date) {
  const parties = formatHeure.formatToParts(new Date(date));
  const heure = parties.find((p) => p.type === 'hour').value;
  const minute = parties.find((p) => p.type === 'minute').value;
  return Number(heure) + ' h ' + minute;
}

function jourParis(date) {
  return formatJour.format(new Date(date));
}

function momentParis(date) {
  const heure = 'à ' + heureParis(date);
  return jourParis(date) === jourParis(Date.now()) ? heure : 'le ' + jourParis(date) + ' ' + heure;
}

// la sonde envoie chaque minute, au bout de 30 min sans rien on dit qu'elle a lâché
const SILENCE_SONDE = 30 * 60 * 1000;

function derniereMesure(plants) {
  const dates = plants.flatMap((p) => (p.latest || []).map((m) => m.t)).filter(Boolean).sort();
  return dates.length ? dates[dates.length - 1] : null;
}

function sondeMuette(date) {
  return Date.now() - new Date(date).getTime() > SILENCE_SONDE;
}

function nomZone(nom) {
  const [code, zone] = nom.split(' · ');
  return zone ? code + ', ' + zone.charAt(0).toLowerCase() + zone.slice(1) : nom;
}

function codeTracker(nom) {
  return nom.split(' · ')[0];
}

const scene = document.querySelector('a-scene');
const statut = document.querySelector('#statut');
const statutTitre = document.querySelector('#statut-titre');
const statutAide = document.querySelector('#statut-aide');
const viseur = document.querySelector('#viseur');
const panneau = document.querySelector('#panneau');
const erreurCamera = document.querySelector('#erreur-camera');

const MESURES_AR = [
  ['soil_moisture', 'Humidité'],
  ['soil_temperature', 'Température'],
  ['soil_EC', 'Conductivité'],
];
const AIDE = 'Approchez-vous à 40 ou 50 cm et cadrez le tracker en entier.';
const AIDE_INSISTANTE = 'Toujours rien ? Évitez les reflets et le contre-jour, et gardez le téléphone immobile quelques secondes.';

let consigne = 'Visez un tracker du jardin';
let visible = null;
let cameraLancee = false;
let attenteAide;
let panneauOuvert = false;
let especes = {};
// mesures déjà lues, partagées entre les trackers pour pas redemander les mêmes
const fiches = {};
const ancres = {};

const scenePrete = new Promise((ok) => {
  if (scene.hasLoaded) ok();
  else scene.addEventListener('loaded', ok, { once: true });
});

function montrerStatut(titre, aide) {
  statutTitre.textContent = titre;
  statutAide.textContent = aide || '';
  statut.hidden = false;
}

async function demarrerAR() {
  let pack;
  try {
    [pack, especes] = await Promise.all([lireApi('/ar/packs/' + PACK), lireEspeces()]);
  } catch (erreur) {
    // l'API sature souvent en cours, on retente toutes les 5 s
    montrerStatut('Chargement des trackers…', "L'API du jardin est saturée. Nouvel essai dans 5 secondes.");
    setTimeout(demarrerAR, 5 * 1000);
    return;
  }
  await scenePrete;

  // une ancre par tracker du pack, donc ça marche pour les 10 groupes
  for (const cible of pack.targets) {
    scene.append(creerAncre(cible));
  }
  consigne = 'Visez un des ' + pack.targets.length + ' trackers du jardin';

  const systeme = scene.systems['mindar-image-system'];
  systeme.imageTargetSrc = pack.mind.file_url;
  systeme.start();
  montrerStatut('Ouverture de la caméra…', 'Le chargement des trackers peut prendre quelques secondes.');
}

async function lireEspeces() {
  try {
    const liste = await lireApi('/species');
    return Object.fromEntries(liste.map((espece) => [espece.slug, espece]));
  } catch (erreur) {
    return {};
  }
}

function creerAncre(cible) {
  const notre = cible.tracker.slug === MON_TRACKER;

  const ancre = document.createElement('a-entity');
  ancre.setAttribute('mindar-image-target', 'targetIndex: ' + cible.target_index);
  creerPlaque(ancre, notre ? cible.tracker.name : cible.tracker.group, notre ? '#2d6a3e' : '#0e1a12');

  ancres[cible.tracker.slug] = ancre;
  ancre.addEventListener('targetFound', () => trackerTrouve(cible));
  ancre.addEventListener('targetLost', () => trackerPerdu(cible));
  return ancre;
}

function attendreTracker() {
  viseur.hidden = false;
  montrerStatut(consigne, AIDE);
  clearTimeout(attenteAide);
  attenteAide = setTimeout(() => montrerStatut(consigne, AIDE_INSISTANTE), 10 * 1000);
}

async function trackerTrouve(cible) {
  visible = cible;
  clearTimeout(attenteAide);
  statut.hidden = true;
  viseur.hidden = true;
  const ancre = ancres[cible.tracker.slug];
  faireApparaitre(ancre, cible.plants, especes);
  const connus = plantsConnus(cible);
  if (connus) mettreAJourDecor(ancre, connus);
  else panneau.replaceChildren(creerTetePanneau(cible, null));
  panneau.hidden = false;
  await remplirPanneau(cible);
}

function trackerPerdu(cible) {
  if (visible !== cible) return;
  visible = null;
  panneau.hidden = true;
  attendreTracker();
}

// même espèce + même sonde = mêmes mesures, une seule requête suffit
function cleFiche(plant) {
  return (plant.species ? plant.species.slug : plant.code) + '|' + (plant.device ? plant.device.device_id : plant.code);
}

function plantsConnus(cible) {
  if (!cible.plants.every((plant) => fiches[cleFiche(plant)])) return null;
  return cible.plants.map((plant) => {
    const fiche = fiches[cleFiche(plant)];
    return { ...plant, latest: fiche.latest, soil_status: fiche.soil_status };
  });
}

async function lireFiches(cible) {
  const aLire = {};
  for (const plant of cible.plants) {
    const fiche = fiches[cleFiche(plant)];
    // on relit seulement ce qui manque ou qui a plus de 50 s
    if (!fiche || Date.now() - fiche.quand > 50 * 1000) aLire[cleFiche(plant)] = plant.code;
  }
  await Promise.all(Object.entries(aLire).map(async ([cle, code]) => {
    const fiche = await lireApi('/plants/' + code);
    fiches[cle] = { latest: fiche.latest, soil_status: fiche.soil_status, quand: Date.now() };
  }));
  return plantsConnus(cible);
}

async function remplirPanneau(cible) {
  try {
    const plants = await lireFiches(cible);
    mettreAJourDecor(ancres[cible.tracker.slug], plants);
    if (visible !== cible) return;
    const liste = creer('div', 'panneau__plantes');
    liste.append(...plants.map(creerCarteAR));
    panneau.replaceChildren(creerTetePanneau(cible, plants), liste);
    if (cible.tracker.slug === MON_TRACKER) panneau.append(creerLienTableau());
    panneau.dataset.ouvert = panneauOuvert;
  } catch (erreur) {
    if (visible !== cible) return;
    const message = creer('p', 'alerte', "Mesures indisponibles : l'API du jardin est saturée. Nouvel essai dans 5 secondes.");
    panneau.querySelector('.alerte')?.remove();
    if (plantsConnus(cible)) panneau.prepend(message);
    else panneau.replaceChildren(creerTetePanneau(cible, null), message);
    setTimeout(() => {
      if (visible === cible) remplirPanneau(cible);
    }, 5 * 1000);
  }
}

function creerTetePanneau(cible, plants) {
  const notre = cible.tracker.slug === MON_TRACKER;
  const titre = creer('div', 'panneau__titre');
  titre.append(creer('h2', null, nomZone(cible.tracker.name)), creer('span', 'panneau__groupe', notre ? 'Notre tracker' : 'Autre groupe'));

  let detail = 'Lecture des mesures…';
  if (plants) {
    const derniere = derniereMesure(plants);
    const nombre = plants.length + (plants.length > 1 ? ' plants suivis' : ' plant suivi');
    if (!derniere) detail = nombre + ', aucune mesure reçue';
    else if (sondeMuette(derniere)) detail = nombre + ', la sonde ne répond plus depuis la mesure reçue ' + momentParis(derniere);
    else detail = nombre + ', dernière mesure ' + momentParis(derniere);
  }
  const tete = creer('div', 'panneau__tete');
  tete.append(titre, creer('p', 'sous-titre', detail));
  if (plants) tete.append(creerBascule());
  return tete;
}

function creerBascule() {
  const bouton = creer('button', 'panneau__bascule', panneauOuvert ? 'Masquer les mesures' : 'Voir les mesures');
  bouton.type = 'button';
  bouton.setAttribute('aria-expanded', String(panneauOuvert));
  bouton.addEventListener('click', () => {
    panneauOuvert = !panneauOuvert;
    panneau.dataset.ouvert = panneauOuvert;
    bouton.textContent = panneauOuvert ? 'Masquer les mesures' : 'Voir les mesures';
    bouton.setAttribute('aria-expanded', String(panneauOuvert));
  });
  return bouton;
}

function creerCarteAR(plant) {
  const tete = creer('div', 'carte__tete');
  tete.append(creer('h3', null, plant.name), creerPastille(plant.soil_status));

  const mesures = creer('dl', 'carte-ar__mesures');
  for (const [capteur, nom] of MESURES_AR) {
    const bloc = creer('div');
    bloc.append(creer('dt', null, nom), creer('dd', null, valeurEtUnite(mesure(plant, capteur))));
    mesures.append(bloc);
  }

  const carte = creer('article', 'carte-ar');
  carte.append(tete);
  if (plant.species) carte.append(creer('p', 'carte-ar__espece', plant.species.common_name));
  carte.append(mesures);
  return carte;
}

function creerLienTableau() {
  const lien = creer('a', 'bouton bouton--secondaire panneau__lien', 'Voir tout le tableau de bord');
  lien.href = 'index.html';
  return lien;
}

function arreterCamera() {
  if (!cameraLancee) return;
  cameraLancee = false;
  scene.systems['mindar-image-system'].stop();
}

scene.addEventListener('arReady', () => {
  cameraLancee = true;
  attendreTracker();
});

scene.addEventListener('arError', () => {
  clearTimeout(attenteAide);
  statut.hidden = true;
  viseur.hidden = true;
  erreurCamera.hidden = false;
});

document.querySelector('#reessayer').addEventListener('click', () => location.reload());

setInterval(() => {
  if (visible) remplirPanneau(visible);
}, 60 * 1000);

// on coupe la caméra quand on quitte la page
window.addEventListener('pagehide', arreterCamera);
// retour arrière du navigateur : on relance proprement
window.addEventListener('pageshow', (evenement) => {
  if (evenement.persisted) location.reload();
});

demarrerAR();

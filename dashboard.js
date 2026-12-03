const PERIODES = {
  '24h': { depuis: '-24h', intervalle: '1h', nombre: 24, unite: 'h' },
  '7j': { depuis: '-7d', intervalle: '1d', nombre: 7, unite: 'j' },
  '30j': { depuis: '-30d', intervalle: '1d', nombre: 30, unite: 'j' },
};
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

const formatInitiale = new Intl.DateTimeFormat('fr-FR', { weekday: 'narrow', timeZone: PARIS });
const formatJourSemaine = new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric', timeZone: PARIS });
const formatNumeroJour = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', timeZone: PARIS });
const formatHeureSeule = new Intl.DateTimeFormat('fr-FR', { hour: 'numeric', hourCycle: 'h23', timeZone: PARIS });
const formatMois = new Intl.DateTimeFormat('fr-FR', { month: 'numeric', timeZone: PARIS });

// tout ce que la page a en mémoire entre deux rafraîchissements
const etat = { tracker: null, plants: [], choisie: 0, especes: {}, series: {}, periode: '7j', historique: null };

function $(selecteur) {
  return document.querySelector(selecteur);
}

function majuscule(texte) {
  return texte.charAt(0).toUpperCase() + texte.slice(1);
}

function plantChoisi() {
  return etat.plants[etat.choisie];
}

async function demarrer() {
  try {
    await lireDonnees();
    await afficherTout();
    // on relit l'API toutes les minutes, sans recharger la page
    setInterval(actualiser, 60 * 1000);
  } catch (erreur) {
    montrerErreur("Impossible de joindre l'API du jardin. Nouvel essai dans une minute.");
    setTimeout(demarrer, 60 * 1000);
  }
}

async function lireDonnees() {
  etat.tracker = await lireApi('/ar/trackers/' + MON_TRACKER);
  etat.plants = await lirePlants(etat.tracker.plants);
}

async function actualiser() {
  try {
    await lireDonnees();
    await afficherTout();
    $('#alerte').hidden = true;
  } catch (erreur) {
    // on garde les anciennes valeurs à l'écran plutôt qu'une page vide
    montrerErreur('Les dernières mesures ne sont pas arrivées. Les valeurs affichées sont celles de la dernière lecture réussie.');
  }
}

function montrerErreur(texte) {
  $('#alerte').textContent = texte;
  $('#alerte').hidden = false;
}

async function afficherTout() {
  afficherEntete();
  afficherPlantes();
  await afficherPlante();
}

async function afficherPlante() {
  const plant = plantChoisi();
  $('#titre-moment').textContent = plant.name + ' en ce moment';
  afficherEtatSonde(plant);
  afficherHumidite(plant);
  await Promise.all([afficherMesures(plant), chargerHistorique(), afficherEspece(plant)]);
}

function afficherEntete() {
  const { tracker, plants } = etat;
  const code = codeTracker(tracker.name);
  document.title = 'Jardin connecté, tracker ' + code;

  const sondes = [...new Set(plants.map((p) => p.device && p.device.name).filter(Boolean))];
  const suivi = sondes.length === 1 ? 'la ' + sondes[0].toLowerCase() : 'leurs sondes';
  $('#texte-plantes').textContent = `Les ${plants.length} plants du tracker ${code}, suivis en direct par ${suivi}. Choisissez-en un pour afficher ses mesures.`;
}

function afficherPlantes() {
  $('#plantes').replaceChildren(...etat.plants.map(creerCartePlante));
}

function creerCartePlante(plant, index) {
  const bouton = creer('button', 'carte-plante');
  bouton.type = 'button';
  bouton.setAttribute('aria-pressed', String(index === etat.choisie));
  const icone = creer('span', 'carte-plante__icone');
  icone.innerHTML = '<svg viewBox="0 0 40 40" aria-hidden="true"><use href="#fleur"/></svg>';
  const nom = creer('span', 'carte-plante__nom');
  nom.append(creer('span', 'titre-plante', plant.name), creer('span', 'carte-plante__espece', plant.species.common_name));
  const textes = creer('span', 'carte-plante__textes');
  textes.append(nom, creerPastille(plant.soil_status));
  bouton.append(icone, textes);
  bouton.addEventListener('click', () => choisirPlante(index));
  return bouton;
}

async function choisirPlante(index) {
  etat.choisie = index;
  afficherPlantes();
  $('#plantes').children[index].focus({ preventScroll: true });
  $('#en-ce-moment').scrollIntoView({ behavior: 'smooth' });
  try {
    await afficherPlante();
  } catch (erreur) {
    montrerErreur('Les mesures de cette plante ne sont pas arrivées. Nouvel essai dans une minute.');
  }
}

function afficherEtatSonde(plant) {
  const derniere = derniereMesure([plant]);
  const sonde = plant.device ? 'La ' + plant.device.name.toLowerCase() : '';
  let texte = '';
  if (!plant.device) texte = `Aucune sonde n'est reliée à ${plant.name} pour le moment.`;
  else if (!derniere) texte = `${sonde} n'a encore rien envoyé pour ${plant.name}.`;
  else if (sondeMuette(derniere)) texte = `${sonde} ne répond plus : sa dernière mesure a été reçue ${momentParis(derniere)}. Les valeurs affichées datent de ce moment-là.`;
  $('#alerte-sonde').textContent = texte;
  $('#alerte-sonde').hidden = !texte;
}

function afficherHumidite(plant) {
  const humidite = mesure(plant, 'soil_moisture');
  const valeur = humidite ? humidite.v : null;
  const unite = humidite && humidite.unit ? humidite.unit : '%';
  const zone = zoneIdeale(plant);

  $('#titre-humidite').textContent = humidite ? humidite.label : 'Humidité du sol';
  $('#pastille-humidite').replaceWith(Object.assign(creerPastille(plant.soil_status), { id: 'pastille-humidite' }));
  $('#valeur-humidite').textContent = nombreFr(valeur, 1);
  $('#unite-humidite').textContent = valeur === null ? '' : unite;
  $('#zone-humidite').textContent = zone ? `Zone idéale : ${nombreCourt(zone[0])} à ${nombreCourt(zone[1])} ${unite}` : '';
  dessinerJauge($('#jauge'), valeur, zone, echelleHumidite(zone), unite);

  const legende = zone ? [
    ['var(--sec)', `Trop sec, moins de ${nombreCourt(zone[0])} ${unite}`],
    ['var(--ok)', `Idéal, de ${nombreCourt(zone[0])} à ${nombreCourt(zone[1])} ${unite}`],
    ['var(--humide)', `Trop humide, plus de ${nombreCourt(zone[1])} ${unite}`],
  ] : [];
  $('#legende-zones').replaceChildren(...legende.map(([couleur, texte]) => creerPointLegende(couleur, texte)));

  const sonde = plant.device ? plant.device.name : 'Sonde';
  $('#source-humidite').textContent = humidite && humidite.t ? sonde + ', mesure reçue ' + momentParis(humidite.t) : sonde + ', aucune mesure reçue';
}

function creerPointLegende(couleur, texte) {
  const element = creer('li', null, texte);
  element.style.setProperty('--point', couleur);
  return element;
}

async function lireSerie(plant, capteur, periode) {
  if (!plant.device) return { label: '', unit: '', points: [] };
  const chemin = `/devices/${plant.device.device_id}/measurements?metric=${capteur}&from=${periode.depuis}&interval=${periode.intervalle}`;
  // l'API limite à 120 requêtes/min pour tout l'IUT, donc on garde les séries 50 s
  const deja = etat.series[chemin];
  if (deja && Date.now() - deja.quand < 50 * 1000) return deja.serie;
  const reponse = await lireApi(chemin);
  const serie = { ...reponse, points: reponse.points.slice(-periode.nombre) };
  etat.series[chemin] = { serie, quand: Date.now() };
  return serie;
}

async function afficherMesures(plant) {
  const autres = (plant.latest || []).filter((m) => m.sensor !== 'soil_moisture');
  const series = await Promise.all(autres.map((m) => lireSerie(plant, m.sensor, PERIODES['7j']).catch(() => ({ points: [] }))));
  $('#mesures').replaceChildren(...autres.map((m, i) => creerCarteMesure(m, series[i].points)));
}

function creerCarteMesure(m, points) {
  const carte = creer('article', 'carte carte-mesure');
  const valeur = creer('p', 'carte-mesure__valeur', nombreFr(m.v, decimalesPour(m.unit)));
  if (m.unit && m.v !== null) valeur.append(creer('span', 'carte-mesure__unite', m.unit));

  const graphe = creer('div', 'mini-graphe');
  graphe.setAttribute('role', 'img');
  graphe.setAttribute('aria-label', points.length
    ? 'Moyennes des 7 derniers jours : ' + points.map((p) => formatJourSemaine.format(new Date(p.t)) + ' ' + nombreFr(p.v, decimalesPour(m.unit))).join(', ')
    : 'Historique indisponible pour le moment');
  dessinerMiniBarres(graphe, points, (t) => formatInitiale.format(new Date(t)));

  const bas = creer('div', 'carte-mesure__bas');
  bas.append(valeur, graphe);
  carte.append(creer('h3', null, m.label), bas);
  return carte;
}

async function chargerHistorique() {
  const plant = plantChoisi();
  const choix = etat.periode;
  try {
    const [humidite, temperature] = await Promise.all([
      lireSerie(plant, 'soil_moisture', PERIODES[choix]),
      lireSerie(plant, 'soil_temperature', PERIODES[choix]),
    ]);
    // si on a changé de plante ou de période entre temps, la réponse sert plus à rien
    if (choix !== etat.periode || plant !== plantChoisi()) return;
    etat.historique = { plant, periode: PERIODES[choix], humidite, temperature };
    dessinerHistorique();
  } catch (erreur) {
    if (choix !== etat.periode) return;
    etat.historique = null;
    for (const element of document.querySelectorAll('[data-periode-texte]')) element.textContent = '';
    for (const id of ['#graphe-humidite', '#graphe-temperature', '#graphe-anneau']) messageVide($(id), 'Historique indisponible pour le moment. Nouvel essai dans une minute.');
    $('#legende-anneau').replaceChildren();
  }
}

function dessinerHistorique() {
  if (!etat.historique) return;
  const { plant, periode, humidite, temperature } = etat.historique;
  const zone = zoneIdeale(plant);
  const texte = textePeriode(periode, humidite.points);
  for (const element of document.querySelectorAll('[data-periode-texte]')) element.textContent = texte;
  $('#titre-graphe-humidite').textContent = `${humidite.label} (${humidite.unit})`;
  $('#titre-graphe-temperature').textContent = `${temperature.label} (${temperature.unit})`;

  dessinerBarres($('#graphe-humidite'), humidite.points, {
    echelle: echelleHumidite(zone),
    zone,
    etiquettes: (points, largeurCase) => etiquettes(periode, points, largeurCase),
    description: decrire(humidite, texte),
  });
  dessinerCourbe($('#graphe-temperature'), temperature.points, {
    etiquettes: (points, largeurCase) => etiquettes(periode, points, largeurCase),
    description: decrire(temperature, texte),
  });
  afficherZoneIdeale(humidite, zone, periode);
}

function decrire(serie, texte) {
  const valeurs = serie.points.map((p) => p.v).filter((v) => v !== null);
  if (!valeurs.length) return serie.label + ' : aucune mesure sur la période.';
  return `${serie.label}, ${texte.toLowerCase()} : de ${nombreFr(Math.min(...valeurs), 1)} à ${nombreFr(Math.max(...valeurs), 1)} ${serie.unit}, ${nombreFr(valeurs[valeurs.length - 1], 1)} ${serie.unit} en dernier.`;
}

function textePeriode(periode, points) {
  if (!points.length) return '';
  if (periode === PERIODES['24h']) return 'Par heure, sur les dernières 24 h';
  return `Par jour, du ${jourParis(points[0].t)} au ${jourParis(points[points.length - 1].t)}`;
}

function heureNombre(date) {
  return Number(formatHeureSeule.formatToParts(new Date(date)).find((p) => p.type === 'hour').value);
}

// on saute des étiquettes quand les cases sont trop étroites pour tout écrire
function etiquettes(periode, points, largeurCase) {
  const liste = [];
  if (periode === PERIODES['24h']) {
    const pas = [1, 2, 3, 6, 12].find((k) => k * largeurCase >= 48) || 12;
    points.forEach((p, i) => {
      if (heureNombre(p.t) % pas === 0) liste.push([i, heureNombre(p.t) + ' h']);
    });
    return liste;
  }
  const pas = [1, 2, 7, 14].find((k) => k * largeurCase >= 56) || 14;
  points.forEach((p, i) => {
    if ((points.length - 1 - i) % pas !== 0) return;
    const date = new Date(p.t);
    if (pas === 1 && largeurCase >= 64) liste.push([i, formatJourSemaine.format(date)]);
    else if (pas < 7) liste.push([i, formatNumeroJour.format(date)]);
    else liste.push([i, jourParis(date)]);
  });
  return liste;
}

function afficherZoneIdeale(humidite, zone, periode) {
  const valeurs = humidite.points.map((p) => p.v).filter((v) => v !== null);
  if (!zone || !valeurs.length) {
    $('#texte-zone').textContent = '';
    messageVide($('#graphe-anneau'), 'Pas de mesure sur cette période.');
    $('#legende-anneau').replaceChildren();
    return;
  }
  const parts = [
    { nom: 'Idéal', couleur: 'var(--ok)', nombre: valeurs.filter((v) => v >= zone[0] && v <= zone[1]).length },
    { nom: 'Trop sec', couleur: 'var(--sec)', nombre: valeurs.filter((v) => v < zone[0]).length },
    { nom: 'Trop humide', couleur: 'var(--humide)', nombre: valeurs.filter((v) => v > zone[1]).length },
  ];
  $('#texte-zone').textContent = `Temps passé entre ${nombreCourt(zone[0])} et ${nombreCourt(zone[1])} ${humidite.unit}`;
  dessinerAnneau($('#graphe-anneau'), parts);
  $('#legende-anneau').replaceChildren(...parts.map((p) => creerPointLegende(p.couleur, `${p.nom} : ${p.nombre} ${periode.unite}`)));
}

async function afficherEspece(plant) {
  const slug = plant.species.slug;
  if (!etat.especes[slug]) etat.especes[slug] = await lireApi('/species/' + slug);
  const espece = etat.especes[slug];
  const soins = espece.care || {};

  $('#espece-nom').textContent = espece.common_name;
  $('#espece-latin').replaceChildren(creer('em', null, espece.scientific_name), ', famille des ' + espece.family);
  $('#espece-resume').textContent = espece.summary || '';

  const plage = (p, unite) => p && `${nombreCourt(p.min)} à ${nombreCourt(p.max)} ${unite}`;
  const reperes = [
    ['Besoin en eau', soins.water_needs && majuscule(soins.water_needs)],
    ['Humidité idéale', plage(soins.soil_moisture_pct, '%')],
    ['Sol toléré', plage(soins.soil_temperature_c, '°C')],
    ['Résiste au froid', soins.hardiness_min_c != null && `Jusqu'à ${nombreCourt(soins.hardiness_min_c)} °C`],
  ].filter(([, valeur]) => valeur);
  $('#reperes').replaceChildren(...reperes.map(([titre, valeur]) => {
    const bloc = creer('div');
    bloc.append(creer('dt', null, titre), creer('dd', null, valeur));
    return bloc;
  }));
  afficherFloraison(espece.flowering);
}

function afficherFloraison(floraison) {
  const maintenant = Number(formatMois.format(new Date()));
  // la floraison peut passer d'une année à l'autre (ex. novembre à février)
  const enFleur = (mois) => floraison && (floraison.start_month <= floraison.end_month
    ? mois >= floraison.start_month && mois <= floraison.end_month
    : mois >= floraison.start_month || mois <= floraison.end_month);
  $('#mois').replaceChildren(...MOIS.map((nom, i) => {
    const caseMois = creer('span', null, nom.charAt(0).toUpperCase());
    caseMois.title = majuscule(nom);
    if (enFleur(i + 1)) caseMois.dataset.fleur = '';
    if (i + 1 === maintenant) caseMois.dataset.maintenant = '';
    return caseMois;
  }));
  $('#mois-legende').textContent = floraison
    ? `En fleur de ${MOIS[floraison.start_month - 1]} à ${MOIS[floraison.end_month - 1]}. Le contour marque le mois en cours.`
    : 'Période de floraison inconnue.';
}

$('#periodes').addEventListener('click', (evenement) => {
  const bouton = evenement.target.closest('button[data-periode]');
  if (!bouton) return;
  etat.periode = bouton.dataset.periode;
  for (const autre of document.querySelectorAll('#periodes button')) autre.setAttribute('aria-checked', String(autre === bouton));
  if (etat.plants.length) chargerHistorique();
});

// les graphes dépendent de la largeur, on les redessine quand la fenêtre bouge
let attenteRedimension;
window.addEventListener('resize', () => {
  clearTimeout(attenteRedimension);
  attenteRedimension = setTimeout(dessinerHistorique, 200);
});

demarrer();

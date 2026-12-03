const COULEURS_ETAT = { ok: '#2e8b47', dry: '#c9711e', wet: '#2f74c9', unknown: '#7c877f' };
const RAYON_JAUGE = 0.76;
// les noms composés d'abord, sinon "rose vif" serait pris pour "rose"
const TEINTES = [
  ['rouge écarlate', '#d9302b'],
  ['rouge corail', '#ef6a5a'],
  ['rose vif', '#e8559a'],
  ['rose violacé', '#c46fb8'],
  ['bleu lavande', '#9d97e3'],
  ['bleu-violet', '#7469d6'],
  ['jaune soufre', '#e9e35c'],
  ['jaune doré', '#e7b42c'],
  ['jaune-vert', '#c6d44c'],
  ['lavande', '#a99de6'],
  ['lilas', '#c3a3dd'],
  ['mauve', '#c08ad8'],
  ['violet', '#8b5cc7'],
  ['pourpre', '#8e2b6b'],
  ['rouge', '#d8403a'],
  ['rose', '#ee8fb8'],
  ['orange', '#ef8a3a'],
  ['jaune', '#f0cf3a'],
  ['bleu', '#4f7fd8'],
  ['blanc', '#f4f2ec'],
  ['vert', '#8fbf5a'],
];

// la police 3D d'A-Frame connaît pas les accents ni le tiret long
function sansAccents(texte) {
  return texte.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[–—·]/g, '-');
}

function entite(parent, attributs, balise = 'a-entity') {
  const element = document.createElement(balise);
  for (const [nom, valeur] of Object.entries(attributs)) element.setAttribute(nom, valeur);
  parent.append(element);
  return element;
}

function forme(parent, geometrie, couleur, attributs) {
  return entite(parent, { geometry: geometrie, material: `color: ${couleur}; flatShading: true`, ...attributs });
}

function animer(element, nom, animation) {
  element.removeAttribute(nom);
  element.setAttribute(nom, animation);
}

function pousse(de, a, duree, retard, courbe) {
  return `property: scale; from: ${de}; to: ${a}; dur: ${duree}; delay: ${retard}; easing: ${courbe}`;
}

function teinte(texte) {
  const trouvee = TEINTES.find(([nom]) => texte.includes(nom));
  return trouvee ? trouvee[1] : null;
}

// on lit les couleurs dans le texte flower_colors de l'espèce
function couleursFleur(espece) {
  const texte = ((espece && espece.flower_colors) || '').toLowerCase();
  const parties = texte.split(/[;(]/)[0].split(',').filter((partie) => !/centre|barbe|glandes/.test(partie));
  const petales = parties.map(teinte).filter(Boolean);
  const coeur = texte.match(/(?:centre|barbe|nectarifères) ([a-zâéè-]+)/);
  return { petales: petales.length ? petales : ['#a3a0e6'], coeur: (coeur && teinte(coeur[1])) || '#f6edb8' };
}

function creerPlaque(ancre, titre, couleur) {
  const plaque = entite(ancre, { position: '0 -0.97 0.02' });
  entite(plaque, { geometry: 'primitive: plane; width: 1.1; height: 0.54', material: `color: ${couleur}; shader: flat` });
  entite(plaque, { value: sansAccents(titre), align: 'center', width: 1.05, 'wrap-count': 26, color: '#ffffff', position: '0 0.19 0.01' }, 'a-text');
  entite(plaque, { class: 'plaque-valeur', value: '...', align: 'center', width: 1, 'wrap-count': 9, font: 'exo2bold', color: '#ffffff', position: '0 0.02 0.01' }, 'a-text');
  entite(plaque, { class: 'plaque-legende', value: 'Lecture des mesures', align: 'center', width: 1.05, 'wrap-count': 30, color: '#c5e0b8', position: '0 -0.18 0.01' }, 'a-text');
}

function construireDecor(ancre, plants, especes) {
  const decor = entite(ancre, { class: 'decor' });
  creerJauge(decor);
  plants.forEach((plant, k) => creerPlante(decor, plant, k, plants.length, especes));
  return decor;
}

function arcJauge(parent, classe, rayons, couleur, z) {
  return entite(parent, {
    class: classe,
    position: `0 0 ${z}`,
    geometry: `primitive: ring; radiusInner: ${rayons[0]}; radiusOuter: ${rayons[1]}; thetaStart: -45; thetaLength: 270; segmentsTheta: 64`,
    material: `color: ${couleur}; shader: flat; side: double`,
  });
}

function creerJauge(decor) {
  const jauge = entite(decor, { position: '0 0 0.01', scale: '-1 1 1' });
  arcJauge(jauge, 'jauge-piste', [0.72, 0.8], '#c5e0b8', 0);
  arcJauge(jauge, 'jauge-valeur', [0.72, 0.8], '#2d6a3e', 0.004).setAttribute('visible', false);
  for (const cle of ['dry', 'ok', 'wet']) {
    arcJauge(jauge, 'jauge-' + cle, [0.84, 0.87], COULEURS_ETAT[cle], 0).setAttribute('visible', false);
  }
}

// les plantes se répartissent sur l'arc de la jauge, 150° max
function placePlante(k, nombre) {
  const ecart = nombre > 1 ? Math.min(150, 34 * (nombre - 1)) : 0;
  const angle = 90 + ecart / 2 - (nombre > 1 ? (k * ecart) / (nombre - 1) : 0);
  const radians = (angle * Math.PI) / 180;
  return { x: RAYON_JAUGE * Math.cos(radians), y: RAYON_JAUGE * Math.sin(radians), penche: (angle - 90) * 0.4 };
}

function creerPlante(decor, plant, k, nombre, especes) {
  const espece = especes[plant.species && plant.species.slug];
  const { x, y, penche } = placePlante(k, nombre);
  const echelle = nombre <= 3 ? 1 : nombre <= 5 ? 0.82 : 0.7;
  const plante = entite(decor, {
    class: 'plante',
    'data-code': plant.code,
    position: `${x.toFixed(3)} ${y.toFixed(3)} 0.08`,
    rotation: `0 0 ${penche.toFixed(1)}`,
    scale: `${echelle} ${echelle} ${echelle}`,
  });

  const couleurs = couleursFleur(espece);
  const numero = parseInt(plant.code.split('-')[1], 10) || k;
  const couleur = couleurs.petales[numero % couleurs.petales.length];
  const retard = k * 150;
  // une seule fonction pour toutes les plantes, seule la forme change
  const sommet = espece && espece.plant_type === 'succulente'
    ? creerSucculente(plante, couleur, retard)
    : creerFleur(plante, couleur, couleurs.coeur, retard, k);
  creerEtiquette(plante, plant.name, sommet + (nombre > 4 && k % 2 ? 0.12 : 0), retard);
}

function creerHalo(parent, rayon) {
  entite(parent, {
    class: 'halo',
    position: '0 0 -0.01',
    geometry: `primitive: ring; radiusInner: ${rayon}; radiusOuter: ${rayon + 0.025}; segmentsTheta: 32`,
    material: `color: ${COULEURS_ETAT.unknown}; shader: flat`,
  });
}

function creerFleur(plante, couleur, coeur, retard, k) {
  const hauteur = 0.3 + 0.05 * (k % 3);
  const tige = entite(plante, { scale: '1 0.001 1', 'data-pousse': pousse('1 0.001 1', '1 1 1', 900, retard, 'easeOutCubic') });
  forme(tige, `primitive: cylinder; radius: 0.014; height: ${hauteur}; segmentsRadial: 6`, '#5b8c52', { position: `0 ${hauteur / 2} 0` });
  for (const cote of [-1, 1]) {
    forme(tige, 'primitive: sphere; radius: 1; segmentsWidth: 8; segmentsHeight: 4', '#8fb38a', {
      scale: '0.09 0.03 0.02',
      position: `${cote * 0.05} ${(hauteur * 0.3).toFixed(3)} 0`,
      rotation: `0 0 ${cote * 25}`,
    });
  }

  const tete = entite(plante, {
    position: `0 ${hauteur} 0`,
    scale: '0.001 0.001 0.001',
    'data-pousse': pousse('0.001 0.001 0.001', '1 1 1', 700, retard + 600, 'easeOutBack'),
  });
  creerHalo(tete, 0.125);
  for (let i = 0; i < 12; i++) {
    const angle = i * 30;
    const radians = (angle * Math.PI) / 180;
    forme(tete, 'primitive: sphere; radius: 1; segmentsWidth: 6; segmentsHeight: 4', couleur, {
      scale: '0.065 0.026 0.015',
      rotation: `0 0 ${angle}`,
      position: `${(Math.cos(radians) * 0.07).toFixed(3)} ${(Math.sin(radians) * 0.07).toFixed(3)} 0`,
    });
  }
  forme(tete, 'primitive: sphere; radius: 0.045; segmentsWidth: 8; segmentsHeight: 6', coeur, { scale: '1 1 0.7', position: '0 0 0.012' });
  return hauteur + 0.22;
}

function creerSucculente(plante, couleur, retard) {
  const rosette = entite(plante, {
    position: '0 0.04 0',
    scale: '0.001 0.001 0.001',
    'data-pousse': pousse('0.001 0.001 0.001', '1 1 1', 800, retard, 'easeOutBack'),
  });
  creerHalo(rosette, 0.19);
  for (const [nombre, longueur, ouverture, z, vert] of [[7, 0.17, 150, 0, '#6f9e86'], [5, 0.12, 100, 0.03, '#8dbca1']]) {
    for (let i = 0; i < nombre; i++) {
      const angle = -ouverture / 2 + (i * ouverture) / (nombre - 1);
      const radians = (angle * Math.PI) / 180;
      forme(rosette, `primitive: cone; radiusBottom: 0.035; radiusTop: 0; height: ${longueur}; segmentsRadial: 5`, vert, {
        rotation: `0 0 ${angle}`,
        position: `${((-Math.sin(radians) * longueur) / 2).toFixed(3)} ${((Math.cos(radians) * longueur) / 2).toFixed(3)} ${z}`,
      });
    }
  }

  const hampe = entite(plante, {
    position: '0 0.08 0.05',
    scale: '1 0.001 1',
    'data-pousse': pousse('1 0.001 1', '1 1 1', 900, retard + 500, 'easeOutCubic'),
  });
  forme(hampe, 'primitive: cylinder; radius: 0.009; height: 0.3; segmentsRadial: 6', '#7d8a4f', { position: '0 0.15 0' });
  for (let i = 0; i < 6; i++) {
    forme(hampe, 'primitive: cone; radiusBottom: 0.02; radiusTop: 0.008; height: 0.05; segmentsRadial: 6', couleur, {
      position: `${i % 2 ? 0.024 : -0.024} ${(0.16 + i * 0.026).toFixed(3)} 0`,
      rotation: `0 0 ${i % 2 ? 145 : -145}`,
    });
  }
  return 0.5;
}

function creerEtiquette(plante, nom, hauteur, retard) {
  const texte = sansAccents(nom);
  const etiquette = entite(plante, {
    position: `0 ${hauteur.toFixed(3)} 0.02`,
    scale: '0.001 0.001 0.001',
    'data-pousse': pousse('0.001 0.001 0.001', '1 1 1', 500, retard + 900, 'easeOutBack'),
  });
  entite(etiquette, {
    geometry: `primitive: plane; width: ${(0.038 * texte.length + 0.07).toFixed(3)}; height: 0.085`,
    material: 'color: #0e1a12; shader: flat',
  });
  entite(etiquette, { value: texte, align: 'center', width: 1.2, 'wrap-count': 28, color: '#ffffff', position: '0 0 0.005' }, 'a-text');
}

function faireApparaitre(ancre, plants, especes) {
  const decor = ancre.querySelector('.decor') || construireDecor(ancre, plants, especes);
  for (const element of decor.querySelectorAll('[data-pousse]')) {
    animer(element, 'animation__pousse', element.dataset.pousse);
  }
}

function humiditeDeZone(plants) {
  // une valeur par sonde, sinon une zone avec 3 plantes sur la même sonde compterait 3 fois
  const parSonde = {};
  let unite = '%';
  for (const plant of plants) {
    const m = mesure(plant, 'soil_moisture');
    if (!m || m.v === null) continue;
    parSonde[plant.device ? plant.device.device_id : plant.code] = m.v;
    if (m.unit) unite = m.unit;
  }
  const valeurs = Object.values(parSonde);
  const valeur = valeurs.length ? valeurs.reduce((somme, v) => somme + v, 0) / valeurs.length : null;
  return { valeur, unite };
}

function etatZone(plants) {
  const etats = plants.map((plant) => cleEtat(plant.soil_status));
  return ['dry', 'wet', 'ok'].find((cle) => etats.includes(cle)) || 'unknown';
}

function angleJauge(valeur, echelle) {
  return 270 * Math.max(0, Math.min(1, valeur / echelle));
}

function mettreAJourJauge(decor, valeur, plants, cle) {
  const zones = plants.map(zoneIdeale).filter(Boolean);
  const commune = zones.length && zones.every((z) => z[0] === zones[0][0] && z[1] === zones[0][1]) ? zones[0] : null;
  const echelle = echelleHumidite(zones.length ? [0, Math.max(...zones.map((z) => z[1]))] : null);

  const arc = decor.querySelector('.jauge-valeur');
  const angle = valeur === null ? 0 : Math.max(1, angleJauge(valeur, echelle));
  arc.setAttribute('material', 'color', cle === 'ok' ? '#2d6a3e' : COULEURS_ETAT[cle]);
  arc.setAttribute('visible', angle > 0);
  arc.dataset.pousse = `property: geometry.thetaLength; from: 1; to: ${angle}; dur: 1400; easing: easeOutCubic`;
  if (angle > 0 && arc.dataset.angle !== String(angle)) animer(arc, 'animation__pousse', arc.dataset.pousse);
  arc.dataset.angle = angle;

  // les bandes de couleur n'ont de sens que si toutes les plantes ont la même zone idéale
  for (const nom of ['dry', 'ok', 'wet']) decor.querySelector('.jauge-' + nom).setAttribute('visible', Boolean(commune));
  if (!commune) return;
  const bornes = { dry: [0, commune[0]], ok: [commune[0], commune[1]], wet: [commune[1], echelle] };
  for (const [nom, [min, max]] of Object.entries(bornes)) {
    const debut = angleJauge(min, echelle) + 1;
    const fin = angleJauge(max, echelle) - 1;
    decor.querySelector('.jauge-' + nom).setAttribute('geometry', { thetaStart: -45 + debut, thetaLength: Math.max(0.5, fin - debut) });
  }
}

function mettreAJourDecor(ancre, plants) {
  const humidite = humiditeDeZone(plants);
  const cle = etatZone(plants);
  const texte = humidite.valeur === null ? '-' : nombreFr(humidite.valeur, 1) + ' ' + humidite.unite;
  ancre.querySelector('.plaque-valeur').setAttribute('value', texte);
  ancre.querySelector('.plaque-legende').setAttribute('value', sansAccents('Humidité du sol · ' + ETATS[cle].toLowerCase()));

  const decor = ancre.querySelector('.decor');
  if (!decor) return;
  mettreAJourJauge(decor, humidite.valeur, plants, cle);
  for (const plant of plants) {
    const halo = decor.querySelector(`.plante[data-code="${plant.code}"] .halo`);
    if (halo) halo.setAttribute('material', 'color', COULEURS_ETAT[cleEtat(plant.soil_status)]);
  }
}

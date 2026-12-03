const SVG_NS = 'http://www.w3.org/2000/svg';

function creerSvg(nom, attributs, parent) {
  const element = document.createElementNS(SVG_NS, nom);
  for (const [cle, valeur] of Object.entries(attributs)) element.setAttribute(cle, valeur);
  if (parent) parent.append(element);
  return element;
}

function texteSvg(parent, texte, x, y, ancre, classe) {
  const t = creerSvg('text', { x, y, 'text-anchor': ancre }, parent);
  if (classe) t.setAttribute('class', classe);
  t.textContent = texte;
  return t;
}

function arc(cx, cy, rayon, debut, fin) {
  const point = (angle) => [cx + rayon * Math.cos(angle * Math.PI / 180), cy + rayon * Math.sin(angle * Math.PI / 180)];
  const [x0, y0] = point(debut);
  const [x1, y1] = point(fin);
  const grand = fin - debut > 180 ? 1 : 0;
  return `M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${rayon} ${rayon} 0 ${grand} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
}

function trait(svg, chemin, couleur, epaisseur) {
  return creerSvg('path', { d: chemin, fill: 'none', stroke: couleur, 'stroke-width': epaisseur }, svg);
}

function dessinerJauge(conteneur, valeur, zone, echelle, unite) {
  const svg = creerSvg('svg', { viewBox: '0 0 264 264', 'aria-hidden': 'true' });
  // jauge de 270°, on part de 135° pour que l'ouverture soit en bas
  const angle = (v) => 135 + Math.max(0, Math.min(1, v / echelle)) * 270;
  if (zone) {
    trait(svg, arc(132, 132, 129, angle(0), angle(zone[0]) - 1), 'var(--sec)', 6);
    trait(svg, arc(132, 132, 129, angle(zone[0]) + 1, angle(zone[1]) - 1), 'var(--ok)', 6);
    trait(svg, arc(132, 132, 129, angle(zone[1]) + 1, angle(echelle)), 'var(--humide)', 6);
  }
  trait(svg, arc(132, 132, 105, angle(0), angle(echelle)), 'var(--carte-forte)', 22);
  if (valeur !== null && valeur > 0) trait(svg, arc(132, 132, 105, angle(0), angle(valeur)), 'var(--primaire)', 22);
  texteSvg(svg, '0 ' + unite, 47, 244, 'middle');
  texteSvg(svg, nombreFr(echelle, 0) + ' ' + unite, 217, 244, 'middle');
  conteneur.querySelector('svg')?.remove();
  conteneur.prepend(svg);
}

function dessinerMiniBarres(conteneur, points, initiale) {
  const valeurs = points.map((p) => p.v).filter((v) => v !== null);
  // +25 % pour que la plus grande barre colle pas au plafond
  const max = Math.max(0, ...valeurs) * 1.25 || 1;
  const barres = creer('div', 'mini-barres');
  const jours = creer('div', 'mini-jours');
  for (const p of points) {
    const barre = creer('span');
    barre.style.height = p.v === null ? '0' : (p.v / max) * 100 + '%';
    barres.append(barre);
    jours.append(creer('span', null, initiale(p.t)));
  }
  conteneur.replaceChildren(barres, jours);
}

// des pas ronds (1, 2, 2,5, 5…) pour que l'axe se lise facilement
function graduations(min, max) {
  if (min === max) { min -= 1; max += 1; }
  const brut = (max - min) / 3;
  const puissance = Math.pow(10, Math.floor(Math.log10(brut)));
  const pas = [1, 2, 2.5, 5, 10].map((k) => k * puissance).find((k) => k >= brut);
  const liste = [];
  for (let v = Math.floor(min / pas) * pas; v <= Math.ceil(max / pas) * pas + pas / 2; v += pas) liste.push(+v.toFixed(6));
  return liste;
}

function messageVide(conteneur, texte) {
  conteneur.replaceChildren(creer('p', 'graphe__vide', texte));
}

function dessinerBarres(conteneur, points, options) {
  const L = conteneur.clientWidth, H = conteneur.clientHeight;
  const g = 32, haut = 8, bas = 24, largeur = L - g, hauteur = H - haut - bas;
  const Y = (v) => haut + hauteur * (1 - Math.min(v, options.echelle) / options.echelle);
  const svg = creerSvg('svg', { width: L, height: H, viewBox: `0 0 ${L} ${H}`, role: 'img', 'aria-label': options.description });

  if (options.zone) {
    creerSvg('rect', { x: g, y: Y(options.zone[1]), width: largeur, height: Y(options.zone[0]) - Y(options.zone[1]), fill: 'var(--ok)', opacity: 0.16 }, svg);
    texteSvg(svg, 'Zone idéale', L - 4, Y(options.zone[1]) + 16, 'end', 'zone-texte');
  }
  for (let v = 0; v <= options.echelle; v += options.echelle / 4) {
    creerSvg('rect', { x: g, y: Y(v), width: largeur, height: 1, fill: 'var(--bordure)' }, svg);
    texteSvg(svg, nombreFr(v, 0), g - 8, Y(v) + 4, 'end');
  }

  const case_ = largeur / points.length;
  const epaisseur = Math.min(32, Math.max(4, Math.round(case_ * 0.6)));
  points.forEach((p, i) => {
    if (p.v === null) return;
    const derniere = i === points.length - 1;
    creerSvg('rect', {
      x: g + case_ * i + (case_ - epaisseur) / 2, y: Y(p.v), width: epaisseur, height: Y(0) - Y(p.v),
      rx: Math.min(4, epaisseur / 2), fill: derniere ? 'var(--primaire)' : 'var(--vert-moyen)',
    }, svg);
    if (derniere) texteSvg(svg, nombreFr(p.v, 1), Math.min(g + case_ * (i + 0.5), L - 12), Y(p.v) - 8, 'middle', 'valeur-fin');
  });
  for (const [i, texte] of options.etiquettes(points, case_)) texteSvg(svg, texte, g + case_ * (i + 0.5), H - 4, 'middle');
  conteneur.replaceChildren(svg);
}

function dessinerCourbe(conteneur, points, options) {
  const valides = points.filter((p) => p.v !== null);
  if (valides.length < 2) return messageVide(conteneur, 'Pas encore assez de mesures sur cette période.');
  const L = conteneur.clientWidth, H = conteneur.clientHeight;
  const g = 32, d = 16, haut = 24, bas = 24, largeur = L - g - d, hauteur = H - haut - bas;
  const ticks = graduations(Math.min(...valides.map((p) => p.v)), Math.max(...valides.map((p) => p.v)));
  const mini = ticks[0], maxi = ticks[ticks.length - 1];
  const X = (i) => g + (largeur * i) / (points.length - 1);
  const Y = (v) => haut + hauteur * (1 - (v - mini) / (maxi - mini));
  const svg = creerSvg('svg', { width: L, height: H, viewBox: `0 0 ${L} ${H}`, role: 'img', 'aria-label': options.description });

  for (const v of ticks) {
    creerSvg('rect', { x: g, y: Y(v), width: largeur, height: 1, fill: 'var(--bordure)' }, svg);
    texteSvg(svg, nombreFr(v, Number.isInteger(v) ? 0 : 1), g - 8, Y(v) + 4, 'end');
  }
  const coords = points.map((p, i) => (p.v === null ? null : [X(i).toFixed(1), Y(p.v).toFixed(1)])).filter(Boolean);
  const ligne = 'M ' + coords.map((c) => c.join(' ')).join(' L ');
  const premier = coords[0], dernier = coords[coords.length - 1];
  creerSvg('path', { d: `${ligne} L ${dernier[0]} ${Y(mini)} L ${premier[0]} ${Y(mini)} Z`, fill: 'var(--temperature)', opacity: 0.16 }, svg);
  creerSvg('path', { d: ligne, fill: 'none', stroke: 'var(--temperature)', 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, svg);
  creerSvg('circle', { cx: dernier[0], cy: dernier[1], r: 5, fill: 'var(--temperature)', stroke: 'var(--fond)', 'stroke-width': 2 }, svg);
  texteSvg(svg, nombreFr(valides[valides.length - 1].v, 1), +dernier[0] - 8, +dernier[1] - 12, 'end', 'valeur-fin valeur-fin--temperature');

  const case_ = largeur / (points.length - 1);
  for (const [i, texte] of options.etiquettes(points, case_)) {
    const ancre = i === 0 ? 'start' : i === points.length - 1 ? 'end' : 'middle';
    texteSvg(svg, texte, X(i), H - 4, ancre);
  }
  conteneur.replaceChildren(svg);
}

function dessinerAnneau(conteneur, parts) {
  const total = parts.reduce((somme, p) => somme + p.nombre, 0);
  const svg = creerSvg('svg', { viewBox: '0 0 120 120', width: 120, height: 120, 'aria-hidden': 'true' });
  const rayon = 51, tour = 2 * Math.PI * rayon;
  creerSvg('circle', { cx: 60, cy: 60, r: rayon, fill: 'none', stroke: 'var(--carte-forte)', 'stroke-width': 18 }, svg);
  let deja = 0;
  for (const p of parts) {
    if (!total || !p.nombre) continue;
    // chaque part = un bout de cercle, décalé de ce qu'on a déjà dessiné
    const longueur = (p.nombre / total) * tour;
    creerSvg('circle', {
      cx: 60, cy: 60, r: rayon, fill: 'none', stroke: p.couleur, 'stroke-width': 18,
      'stroke-dasharray': `${longueur} ${tour - longueur}`, 'stroke-dashoffset': -deja, transform: 'rotate(-90 60 60)',
    }, svg);
    deja += longueur;
  }
  const ideal = total ? Math.round((parts[0].nombre / total) * 100) + ' %' : '—';
  texteSvg(svg, ideal, 60, 66, 'middle');
  conteneur.replaceChildren(svg);
}

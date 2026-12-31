const $ = id => document.getElementById(id);

/* ---------- bewaren op het apparaat ---------- */
const lees = (sleutel, anders) => {
  try { return JSON.parse(localStorage.getItem('boodschappen.' + sleutel)) ?? anders; }
  catch { return anders; }
};
const zet = (sleutel, waarde) => localStorage.setItem('boodschappen.' + sleutel, JSON.stringify(waarde));

let lijst = lees('lijst', { items: [], fotos: {} });
let inlog = lees('inlog', { gebruiker: '', token: '' });
let wachtend = new Set(lees('wachtend', []));   // foto's die nog naar GitHub moeten
let gehaald = lees('gehaald', {});              // welke versie van elke foto dit apparaat heeft

/* ---------- foto's ---------- */
const FOTOKAST = 'boodschappen-fotos';
const fotoAdres = slug => new URL('foto/' + slug, location.href).href;
const urls = new Map();                         // slug -> blob:-adres voor op het scherm

async function bewaarFoto(slug, blob) {
  await (await caches.open(FOTOKAST)).put(fotoAdres(slug), new Response(blob, { headers: { 'Content-Type': 'image/webp' } }));
  if (urls.has(slug)) URL.revokeObjectURL(urls.get(slug));
  urls.set(slug, URL.createObjectURL(blob));
}
const fotoBlob = async slug => {
  const r = await (await caches.open(FOTOKAST)).match(fotoAdres(slug));
  return r ? r.blob() : null;
};
async function laadFotos() {
  for (const slug of Object.keys(lijst.fotos)) {
    if (urls.has(slug)) continue;
    const blob = await fotoBlob(slug);
    if (blob) urls.set(slug, URL.createObjectURL(blob));
  }
}

// Vierkant uit het midden, 256 x 256.
async function verklein(bestand) {
  const bron = await createImageBitmap(bestand);
  const zijde = Math.min(bron.width, bron.height);
  const doek = document.createElement('canvas');
  doek.width = doek.height = 256;
  doek.getContext('2d').drawImage(bron, (bron.width - zijde) / 2, (bron.height - zijde) / 2, zijde, zijde, 0, 0, 256, 256);
  return new Promise(klaar => doek.toBlob(klaar, 'image/webp', 0.82));
}

/* ---------- wijzigen ---------- */
// Een wijziging is altijd later dan de vorige, ook als de klok van een ander apparaat voorloopt.
const later = oud => Math.max(Date.now(), (oud || 0) + 1);

function bewaar() {
  zet('lijst', lijst);
  teken();
  clearTimeout(bewaar.klok);
  bewaar.klok = setTimeout(sync, 600);
}
function wijzig(id, verandering) {
  const item = lijst.items.find(i => i.id === id);
  if (!item) return;
  Object.assign(item, verandering, { updatedAt: later(item.updatedAt) });
  bewaar();
}
function voegToe(naam) {
  naam = naam.trim().replace(/\s+/g, ' ');
  if (!naam) return;
  const slug = Samenvoegen.slug(naam);
  const al = lijst.items.find(i => !i.verwijderd && Samenvoegen.slug(i.naam) === slug);
  if (al) { if (al.klaar) Vaak.noteer(al.naam); wijzig(al.id, { aantal: al.klaar ? 1 : al.aantal + 1, klaar: false }); return al; }
  const nu = Date.now();
  const id = nu.toString(36) + '-' + Math.random().toString(36).slice(2, 8);
  // Stond dit product er al eens op, dan komen prijs, winkel en plaatje mee.
  const eerder = lijst.items.filter(i => Samenvoegen.slug(i.naam) === slug).sort((a, b) => b.updatedAt - a.updatedAt)[0];
  const { winkel = '', emoji = '', afdeling = '' } = eerder || {};
  const prijs = eerder ? Winkels.prijs(eerder) : null;
  const item = { id, naam, aantal: 1, klaar: false, verwijderd: false, toegevoegd: nu, updatedAt: nu, prijs, winkel, emoji, afdeling };
  lijst.items.push(item);
  Vaak.noteer(naam, nu);
  bewaar();
  Aanbiedingen.haal();
  return item;
}

/* ---------- scherm ---------- */
function maak(soort, klasse, tekst) {
  const el = document.createElement(soort);
  if (klasse) el.className = klasse;
  if (tekst !== undefined) el.textContent = tekst;
  return el;
}
function knop(klasse, tekst, label, doen) {
  const k = maak('button', klasse, tekst);
  k.type = 'button';
  k.setAttribute('aria-label', label);
  k.onclick = doen;
  return k;
}
function plaatje(naam, eigen) {
  const slug = Samenvoegen.slug(naam);
  const foto = lijst.fotos[slug];
  if (!eigen && foto && !foto.weg && urls.has(slug)) {
    const img = maak('img', 'plaatje');
    img.src = urls.get(slug);
    img.alt = '';
    return img;
  }
  const emoji = eigen || Emoji.zoek(naam);
  const vak = maak('span', emoji ? 'plaatje' : 'plaatje letter', emoji || [...naam][0]);
  vak.setAttribute('aria-hidden', 'true');
  return vak;
}
function tegel(item) {
  const li = maak('li', 'tegel');
  const vink = knop('vink', undefined, item.naam + (item.klaar ? ' terugzetten' : ' afvinken'), () => wijzig(item.id, { klaar: !item.klaar }));
  vink.append(plaatje(item.naam, item.emoji), maak('span', 'naam', item.naam));
  const bedrag = Winkels.prijs(item);
  const prijs = knop('prijs', bedrag == null ? '+ prijs' : Winkels.euro(bedrag), 'Prijs van ' + item.naam, () => openProduct(item, 'product-prijs'));
  prijs.classList.toggle('onbekend', bedrag == null);
  const aantal = maak('div', 'aantal');
  aantal.append(
    knop('min', '−', 'Minder', () => item.aantal > 1 && wijzig(item.id, { aantal: item.aantal - 1 })),
    maak('output', '', item.aantal + '×'),
    knop('plus', '+', 'Meer', () => wijzig(item.id, { aantal: item.aantal + 1 })));
  li.append(vink, prijs);
  const reclame = item.klaar ? [] : Aanbiedingen.bijProduct(item.naam);
  if (reclame.length) {
    const nu = reclame.some(a => !a.van || a.van <= Winkels.vandaag());
    const k = knop('actie-knop', nu ? '🏷️ In reclame' : '🏷️ Binnenkort', 'Reclame voor ' + item.naam, () => Aanbiedingen.toonBij(item.naam));
    const rij = maak('span', 'winkelrij');
    rij.append(...[...new Set(reclame.map(a => a.winkel))].map(Winkels.embleem));
    k.append(rij);
    li.append(k);
  }
  li.append(aantal, knop('meer', '✏️', 'Aanpassen: ' + item.naam, () => openProduct(item)));
  if (item.winkel) li.append(Winkels.embleem(item.winkel));
  return li;
}
function tekenTotaal(open, klaar) {
  const alles = [...open, ...klaar];
  $('totaal').hidden = !alles.length;
  const nog = Winkels.totaal(open);
  $('totaal-bedrag').textContent = Winkels.euro(nog.centen);
  const regels = [];
  const winkels = [...new Set(open.map(i => i.winkel || ''))];
  if (winkels.some(w => w)) {
    for (const w of winkels) {
      const regel = maak('li');
      regel.append(w ? Winkels.embleem(w) : maak('span', '', 'Geen winkel'),
        maak('span', 'bedrag', Winkels.euro(Winkels.totaal(open.filter(i => (i.winkel || '') === w)).centen)));
      regels.push(regel);
    }
  }
  $('per-winkel').replaceChildren(...regels);
  const bij = [];
  if (klaar.length) bij.push('In de kar: ' + Winkels.euro(Winkels.totaal(klaar).centen));
  if (nog.zonder) bij.push(nog.zonder + (nog.zonder === 1 ? ' product' : ' producten') + ' nog zonder prijs');
  $('totaal-bij').textContent = bij.join(' · ');
}
function teken() {
  const items = lijst.items.filter(i => !i.verwijderd);
  const open = items.filter(i => !i.klaar);
  const klaar = items.filter(i => i.klaar);
  // Steeds een winkel tegelijk, want elke winkel is anders ingedeeld. '' is: nog geen winkel.
  // Eerst de winkels waar iets van op de lijst staat, daarna de rest.
  const gebruikt = [...new Set(items.map(i => i.winkel || ''))].sort((x, y) => (x === '') - (y === ''));
  const winkels = [...new Set([...gebruikt, '', ...Object.keys(Winkels.LIJST)])];
  if (!winkels.includes(filter)) filter = gebruikt[0] ?? '';
  $('filter').replaceChildren(...winkels.map(w => {
    const k = knop('keuze', w ? undefined : 'Geen winkel', w ? Winkels.naam(w) : 'Geen winkel', () => toonWinkel(w));
    if (w) k.append(Winkels.embleem(w));
    k.setAttribute('aria-pressed', String(w === filter));
    return k;
  }));
  const zichtbaar = i => (i.winkel || '') === filter;
  // Te kopen staat op volgorde van de route, met een kopje per zone.
  const tegels = [];
  const route = Afdelingen.route(lijst.routes, filter);
  const opRoute = open.filter(zichtbaar).map(item => {
    const nr = route.indexOf(Afdelingen.van(item));
    return { item, nr, plek: Afdelingen.eigenPlek(lijst.plekken, filter, item.naam) || Afdelingen.vanzelf(nr, route.length) };
  }).sort((a, b) => a.plek - b.plek || a.nr - b.nr);
  let vorige = 0;
  for (const { item, plek } of opRoute) {
    if (plek !== vorige) tegels.push(maak('li', 'zone', `${plek} van 8 · ${Afdelingen.PLEKKEN[plek - 1]}`));
    tegels.push(tegel(item));
    vorige = plek;
  }
  $('te-kopen').replaceChildren(...tegels);
  $('route-knop').hidden = !open.length;
  $('klaar').replaceChildren(...klaar.filter(zichtbaar).map(tegel));
  $('klaar-vak').hidden = !klaar.filter(zichtbaar).length;
  // Wat al eens op de lijst stond, komt als suggestie bij het typen.
  const op = new Set(open.map(i => Samenvoegen.slug(i.naam)));
  const eerder = new Map(lijst.items.filter(i => !op.has(Samenvoegen.slug(i.naam))).map(i => [Samenvoegen.slug(i.naam), i.naam]));
  $('eerder').replaceChildren(...[...eerder.values()].map(n => new Option(n)));
  $('leeg').hidden = !!items.length;
  tekenTotaal(open, klaar);
  Prijzen.teken();
}
let filter = lees('winkel', '');
function toonWinkel(w) {
  filter = w;
  zet('winkel', w);
  teken();
}

/* ---------- tabbladen en tegelgrootte ---------- */
function toonTab(naam) {
  for (const [tab, blad] of [['lijst', 'lijst-blad'], ['aanbiedingen', 'aanbod-blad'], ['prijzen', 'prijs-blad']]) {
    $(blad).hidden = naam !== tab;
    $('tab-' + tab).setAttribute('aria-selected', String(naam === tab));
  }
  $('toevoegen').hidden = naam !== 'lijst';
  scrollTo(0, 0);
}

function zetAanbodmaat(maat) {
  zet('aanbodmaat', maat);
  $('aanbod').className = 'maat-' + maat;
  $('aanbodmaat').value = maat;
}

// Het wit zit in de foto's zelf; dimmen is de enige manier die elk product zichtbaar houdt.
function zetFotolicht(licht) {
  zet('fotolicht', licht);
  document.body.dataset.fotolicht = licht;
  $('fotolicht').value = licht;
}

/* ---------- route door de winkel ---------- */
function tekenRoute() {
  const winkel = $('route-winkel').value;
  const volgorde = Afdelingen.route(lijst.routes, winkel);
  const schuif = (nr, stap) => {
    [volgorde[nr], volgorde[nr + stap]] = [volgorde[nr + stap], volgorde[nr]];
    lijst.routes = { ...lijst.routes, [winkel]: { volgorde, updatedAt: later(lijst.routes?.[winkel]?.updatedAt) } };
    bewaar();
    tekenRoute();
  };
  $('route-lijst').replaceChildren(...volgorde.map((code, nr) => {
    const li = maak('li');
    const omhoog = knop('', '↑', Afdelingen.naam(code) + ' eerder', () => schuif(nr, -1));
    const omlaag = knop('', '↓', Afdelingen.naam(code) + ' later', () => schuif(nr, 1));
    omhoog.disabled = !nr;
    omlaag.disabled = nr === volgorde.length - 1;
    li.append(maak('span', '', `${nr + 1}. ${Afdelingen.naam(code)}`), omhoog, omlaag);
    return li;
  }));
}
function openRoute() {
  // Ook zelf ingevulde winkels krijgen een eigen route.
  const eigen = [...new Set(lijst.items.filter(i => !i.verwijderd && i.winkel && !Winkels.bekend(i.winkel)).map(i => i.winkel))];
  const keuzes = [...Object.keys(Winkels.LIJST), ...eigen];
  $('route-winkel').replaceChildren(...keuzes.map(w => new Option(Winkels.naam(w), w)));
  const opLijst = lijst.items.find(i => !i.verwijderd && !i.klaar && i.winkel)?.winkel;
  $('route-winkel').value = [filter, opLijst, 'ah'].find(w => keuzes.includes(w));
  tekenRoute();
  $('route').showModal();
}
function zetTegels(maat) {
  zet('tegels', maat);
  document.body.classList.toggle('klein-tegels', maat === 'klein');
  $('tegelmaat').value = maat;
}

/* ---------- product aanpassen ---------- */
let gekozen = null;                             // het product zoals het was bij het openen
let gekozenEmoji = '';
let prijsGetypt = false;                        // ook dezelfde prijs opnieuw invullen telt
let plekGekozen = false;
function toonPlaatje() {
  const naam = $('product-naam').value.trim() || gekozen.naam;
  $('product-plaatje').replaceChildren(plaatje(naam, gekozenEmoji));
  const foto = lijst.fotos[Samenvoegen.slug(gekozen.naam)];
  $('foto-weg').hidden = !gekozenEmoji && (!foto || foto.weg);
}
// De plek hoort bij een product in een bepaalde winkel.
const dialoogWinkel = () => ($('product-winkel').value === 'anders' ? $('andere-winkel').value.trim() : $('product-winkel').value);
function toonPlek() {
  const winkel = dialoogWinkel();
  const route = Afdelingen.route(lijst.routes, winkel);
  const auto = Afdelingen.vanzelf(route.indexOf($('product-afdeling').value), route.length);
  if (!plekGekozen) $('product-plek').value = Afdelingen.eigenPlek(lijst.plekken, winkel, gekozen.naam);
  $('product-plek').options[0].text = `Vanzelf (nu ${auto}: ${Afdelingen.PLEKKEN[auto - 1]})`;
}
function toonAndereWinkel() {
  $('andere-vak').hidden = $('product-winkel').value !== 'anders';
}
$('product-winkel').replaceChildren(new Option('Geen winkel', ''),
  ...Object.entries(Winkels.LIJST).map(([code, naam]) => new Option(naam, code)), new Option('Andere winkel…', 'anders'));
function openProduct(item, veld) {
  gekozen = { ...item };
  gekozenEmoji = item.emoji || '';
  const winkel = item.winkel || '';
  const anders = winkel && !Winkels.bekend(winkel);
  $('product-naam').value = item.naam;
  gekozen.prijs = Winkels.prijs(item);
  $('product-prijs').value = gekozen.prijs == null ? '' : Winkels.getal(gekozen.prijs);
  $('product-winkel').value = anders ? 'anders' : winkel;
  $('andere-winkel').value = anders ? winkel : '';
  $('product-melding').textContent = '';
  $('product-afdeling').value = Afdelingen.van(item);
  plekGekozen = false;
  gekozen.afdeling = item.afdeling || '';
  prijsGetypt = false;
  $('emoji-vak').hidden = true;
  toonAndereWinkel();
  toonPlek();
  toonPlaatje();
  $('product').showModal();
  if (veld) $(veld).select();
}

async function zetFoto(slug, blob) {
  await bewaarFoto(slug, blob);
  const updatedAt = later(lijst.fotos[slug]?.updatedAt);
  lijst.fotos[slug] = { updatedAt, weg: false };
  gehaald[slug] = updatedAt;
  wachtend.add(slug);
  zet('gehaald', gehaald);
  zet('wachtend', [...wachtend]);
}
function wisFoto(slug) {
  if (!lijst.fotos[slug] || lijst.fotos[slug].weg) return;
  lijst.fotos[slug] = { updatedAt: later(lijst.fotos[slug].updatedAt), weg: true };
  wachtend.delete(slug);
  zet('wachtend', [...wachtend]);
}

// Schrijft alleen wat hier veranderd is, zodat een wijziging van het andere apparaat blijft staan.
async function bewaarProduct() {
  const naam = $('product-naam').value.trim().replace(/\s+/g, ' ');
  const prijs = Winkels.leesPrijs($('product-prijs').value);
  if (!naam) { $('product-melding').textContent = 'Vul een naam in.'; return false; }
  if (Number.isNaN(prijs)) { $('product-melding').textContent = 'Vul de prijs in als 1,29.'; return false; }
  const keuze = $('product-winkel').value;
  const winkel = keuze === 'anders' ? $('andere-winkel').value.trim() : keuze;
  // Afdeling alleen vastleggen als die zelf gekozen is.
  const keus = $('product-afdeling').value;
  const afdeling = keus === Afdelingen.van({ naam, emoji: gekozenEmoji }) && !gekozen.afdeling ? '' : keus;
  const nieuw = { naam, prijs, winkel, emoji: gekozenEmoji, afdeling };
  const veranderd = Object.fromEntries(Object.entries(nieuw).filter(([k, v]) => v !== (gekozen[k] ?? (k === 'prijs' ? null : ''))));

  // Een eigen foto hoort bij de naam en verhuist dus mee.
  const oud = Samenvoegen.slug(gekozen.naam);
  const slug = Samenvoegen.slug(naam);
  if (slug !== oud && lijst.fotos[oud] && !lijst.fotos[oud].weg && (!lijst.fotos[slug] || lijst.fotos[slug].weg)) {
    const blob = await fotoBlob(oud);
    if (blob) await zetFoto(slug, blob);
  }
  if ('prijs' in veranderd) veranderd.actieTot = '';   // zelf ingevuld: geen actieprijs meer
  if (slug !== oud) Prijzen.hernoem(gekozen.naam, naam);
  const zetPlek = (w, plek) => {
    const k = Afdelingen.sleutel(w, naam);
    lijst.plekken = { ...lijst.plekken, [k]: { plek, updatedAt: later(lijst.plekken?.[k]?.updatedAt) } };
  };
  const plek = Number($('product-plek').value);
  if (plekGekozen) zetPlek(winkel, plek);
  else if (slug !== oud) {
    const oude = Afdelingen.eigenPlek(lijst.plekken, winkel, gekozen.naam);
    if (oude) zetPlek(winkel, oude);
  }
  plekGekozen = false;
  // In de prijsgeschiedenis komt alleen wat zelf is ingevuld, geen actieprijs.
  const zelf = prijsGetypt || 'prijs' in veranderd || ('winkel' in veranderd && !gekozen.actieTot);
  if (prijs != null && zelf) Prijzen.noteer(naam, prijs, winkel);
  prijsGetypt = false;
  Object.assign(gekozen, veranderd);
  if (Object.keys(veranderd).length) wijzig(gekozen.id, veranderd);
  else bewaar();
  return true;
}

/* ---------- synchroniseren ---------- */
function toonStatus(tekst, fout) {
  $('status').textContent = tekst;
  $('status').classList.toggle('fout', !!fout);
}
const foutTekst = e => {
  if (!e.status) return 'Offline: wordt later verstuurd';
  if (e.status === 401) return 'Token werkt niet (verlopen?)';
  if (e.status === 403 || e.status === 404) return 'Geen toegang tot ' + CONFIG.repo;
  return 'Synchroniseren mislukt (' + e.status + ')';
};

async function ronde(wie) {
  for (const slug of [...wachtend]) {
    const blob = await fotoBlob(slug);
    if (blob) await GitHub.schrijfFoto(wie, slug, blob);
    wachtend.delete(slug);
    zet('wachtend', [...wachtend]);
  }
  // Is de lijst intussen door een ander apparaat veranderd (verouderde sha), dan opnieuw.
  for (let poging = 1; ; poging++) {
    const { sha, data } = await GitHub.leesLijst(wie);
    lijst = Samenvoegen.voegSamen(lijst, data);
    zet('lijst', lijst);
    teken();
    if (JSON.stringify(lijst) === JSON.stringify(Samenvoegen.voegSamen(data, {}))) break;
    try {
      await GitHub.schrijfLijst(wie, lijst, sha);
      break;
    } catch (e) {
      if ((e.status !== 409 && e.status !== 422) || poging >= 6) throw e;
      await new Promise(r => setTimeout(r, poging * 250));
    }
  }
  for (const [slug, foto] of Object.entries(lijst.fotos)) {
    if (foto.weg || wachtend.has(slug) || (gehaald[slug] === foto.updatedAt && urls.has(slug))) continue;
    try {
      await bewaarFoto(slug, await GitHub.leesFoto(wie, slug));
      gehaald[slug] = foto.updatedAt;
      zet('gehaald', gehaald);
      teken();
    } catch (e) { if (e.status !== 404) throw e; }
  }
}

let bezig = null;
let nogEens = false;
function sync() {
  if (!inlog.token || !inlog.gebruiker) {
    toonStatus('Alleen op dit apparaat (tik om GitHub in te stellen)');
    return Promise.resolve(false);
  }
  if (bezig) { nogEens = true; return bezig; }
  bezig = (async () => {
    let gelukt = false;
    try {
      do { nogEens = false; await ronde(inlog); } while (nogEens);
      const tijd = new Date().toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' });
      toonStatus('Gesynchroniseerd om ' + tijd);
      gelukt = true;
    } catch (e) {
      toonStatus(foutTekst(e), !!e.status);
    } finally {
      bezig = null;
    }
    return gelukt;
  })();
  return bezig;
}

/* ---------- nieuwe versie ---------- */
let uitgesteldTot = 0;
function zoekUpdate() {
  fetch('versie.json?' + Date.now(), { cache: 'no-store' }).then(r => r.json())
    .then(v => {
      const oud = v.versie !== CONFIG.versie;
      $('nieuwe-versie').hidden = !oud;
      const melding = $('update-melding');
      if (oud && Date.now() >= uitgesteldTot && !document.querySelector('dialog[open]')) melding.showModal();
    })
    .catch(() => { /* geen internet */ });
}
// Haalde de telefoon bij het openen ongemerkt een nieuwe versie op, dan wordt dat ook gemeld.
function meldBijgewerkt() {
  const vorige = lees('versie', null);
  zet('versie', CONFIG.versie);
  if (!vorige || vorige === CONFIG.versie) return;
  $('bijgewerkt-versie').textContent = `Nu versie ${CONFIG.versie}, ${CONFIG.bijgewerkt}. Loek K.`;
  $('bijgewerkt-nieuw').replaceChildren(...(CONFIG.nieuw || []).map(t => maak('li', '', t)));
  $('bijgewerkt-melding').showModal();
}

/* ---------- knoppen ---------- */
$('toevoegen').onsubmit = e => {
  e.preventDefault();
  // Wat je toevoegt hoort bij de winkel die openstaat; had het al een andere, dan gaat die open.
  const item = voegToe($('naam').value);
  if (item && !item.winkel && filter) wijzig(item.id, { winkel: filter });
  else if (item) toonWinkel(item.winkel || '');
  $('naam').value = '';
  $('naam').focus();
};
$('opruimen').onclick = () => {
  for (const i of lijst.items) if (i.klaar && !i.verwijderd) Object.assign(i, { verwijderd: true, updatedAt: later(i.updatedAt) });
  bewaar();
};
$('product-form').onsubmit = async e => {
  e.preventDefault();
  if (await bewaarProduct()) $('product').close();
};
$('verwijder').onclick = () => { wijzig(gekozen.id, { verwijderd: true }); $('product').close(); };
$('product-dicht').onclick = () => $('product').close();
$('product-winkel').onchange = () => { toonAndereWinkel(); toonPlek(); };
$('andere-winkel').onchange = toonPlek;
$('product-afdeling').onchange = toonPlek;
$('product-plek').onchange = () => { plekGekozen = true; };
$('product-plek').replaceChildren(new Option('Vanzelf', 0), ...Afdelingen.PLEKKEN.map((t, i) => new Option(`${i + 1}: ${t}`, i + 1)));
$('foto-kies').onchange = async () => {
  const bestand = $('foto-kies').files[0];
  $('foto-kies').value = '';
  if (!bestand) return;
  let blob;
  try { blob = await verklein(bestand); }
  catch { $('product-melding').textContent = 'Dit plaatje kan ik niet lezen.'; return; }
  gekozenEmoji = '';
  if (!await bewaarProduct()) return;
  await zetFoto(Samenvoegen.slug(gekozen.naam), blob);
  bewaar();
  toonPlaatje();
};
$('emoji-knop').onclick = () => { $('emoji-vak').hidden = !$('emoji-vak').hidden; };
$('emoji-vak').replaceChildren(...Emoji.alle.map(teken => knop('', teken, 'Plaatje ' + teken, () => {
  gekozenEmoji = teken;
  $('emoji-vak').hidden = true;
  toonPlaatje();
})));
// Haalt het gekozen plaatje weg: daarna staat het vaste plaatje van de naam er weer.
$('foto-weg').onclick = async () => {
  gekozenEmoji = '';
  if (!await bewaarProduct()) return;
  wisFoto(Samenvoegen.slug(gekozen.naam));
  bewaar();
  toonPlaatje();
};

function openInstellingen() {
  // Op GitHub Pages staat de gebruikersnaam al in het adres.
  $('gebruiker').value = inlog.gebruiker || (location.hostname.endsWith('.github.io') ? location.hostname.split('.')[0] : '');
  $('token').value = inlog.token;
  $('instel-melding').textContent = '';
  $('geavanceerd').open = false;
  $('instellingen').showModal();
}
$('instellingen-knop').onclick = openInstellingen;
$('tab-lijst').onclick = () => toonTab('lijst');
$('tab-aanbiedingen').onclick = () => Aanbiedingen.open();
$('tab-prijzen').onclick = () => { toonTab('prijzen'); Prijzen.teken(); };
$('route-knop').onclick = openRoute;
$('route-winkel').onchange = tekenRoute;
$('route-dicht').onclick = () => $('route').close();
$('product-prijs').oninput = () => { prijsGetypt = true; };
$('product-afdeling').replaceChildren(...Object.keys(Afdelingen.LIJST).map(c => new Option(Afdelingen.naam(c), c)));
$('tegelmaat').onchange = () => zetTegels($('tegelmaat').value);
$('aanbodmaat').onchange = () => zetAanbodmaat($('aanbodmaat').value);
$('fotolicht').onchange = () => zetFotolicht($('fotolicht').value);
$('status').onclick = () => { if (inlog.token) return sync(); openInstellingen(); $('geavanceerd').open = true; };
$('instellingen-dicht').onclick = () => $('instellingen').close();
$('instellingen-form').onsubmit = async e => {
  e.preventDefault();
  inlog = { gebruiker: $('gebruiker').value.trim(), token: $('token').value.trim() };
  zet('inlog', inlog);
  if (!inlog.token || !inlog.gebruiker) { $('instel-melding').textContent = 'Vul beide velden in.'; return; }
  $('instel-melding').textContent = 'Even proberen…';
  if (bezig) await bezig;
  const gelukt = await sync();
  $('instel-melding').textContent = gelukt ? 'Gelukt, de lijst is gesynchroniseerd.' : $('status').textContent;
  if (navigator.storage?.persist) navigator.storage.persist();
};
$('token-wis').onclick = () => {
  if (!confirm('Token wissen? Dit apparaat synchroniseert dan niet meer.')) return;
  inlog = { ...inlog, token: '' };
  zet('inlog', inlog);
  $('token').value = '';
  $('instel-melding').textContent = 'Token gewist van dit apparaat.';
  sync();
};

const vernieuw = () => location.reload();
$('nieuwe-versie').onclick = vernieuw;
$('update-nu').onclick = vernieuw;
$('update-later').onclick = () => { uitgesteldTot = Date.now() + 300000; $('update-melding').close(); };
$('bijgewerkt-ok').onclick = () => $('bijgewerkt-melding').close();

/* ---------- start ---------- */
// Bij openen, bij terugkeren en elke 30 seconden.
const ververs = () => { if (!document.hidden) { sync(); zoekUpdate(); Aanbiedingen.haal(); } };
document.addEventListener('visibilitychange', ververs);
addEventListener('online', ververs);
setInterval(ververs, 30000);
// Een tweede venster op hetzelfde apparaat werkt met dezelfde lijst.
addEventListener('storage', e => {
  if (e.key !== 'boodschappen.lijst') return;
  lijst = Samenvoegen.voegSamen(lijst, lees('lijst', lijst));
  teken();
});

$('voet').textContent = `versie ${CONFIG.versie} · ${CONFIG.bijgewerkt} · Loek K.`;
zetTegels(lees('tegels', 'groot'));
zetAanbodmaat(lees('aanbodmaat', 'groot'));
zetFotolicht(lees('fotolicht', 'wit'));
// aanbiedingen.js komt na dit bestand: pas tekenen als alles geladen is.
addEventListener('DOMContentLoaded', () => {
const nieuwePrijzen = Prijzen.begin();
if (Vaak.begin() || nieuwePrijzen) bewaar();
teken();
meldBijgewerkt();
laadFotos().then(() => { teken(); ververs(); });
});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');

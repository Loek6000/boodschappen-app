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
  if (al) return wijzig(al.id, { aantal: al.klaar ? 1 : al.aantal + 1, klaar: false });
  const nu = Date.now();
  const id = nu.toString(36) + '-' + Math.random().toString(36).slice(2, 8);
  lijst.items.push({ id, naam, aantal: 1, klaar: false, verwijderd: false, toegevoegd: nu, updatedAt: nu });
  bewaar();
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
function plaatje(naam) {
  const slug = Samenvoegen.slug(naam);
  const foto = lijst.fotos[slug];
  if (foto && !foto.weg && urls.has(slug)) {
    const img = maak('img', 'plaatje');
    img.src = urls.get(slug);
    img.alt = '';
    return img;
  }
  const emoji = Emoji.zoek(naam);
  const vak = maak('span', emoji ? 'plaatje' : 'plaatje letter', emoji || [...naam][0]);
  vak.setAttribute('aria-hidden', 'true');
  return vak;
}
function tegel(item) {
  const li = maak('li', 'tegel');
  const vink = knop('vink', undefined, item.naam + (item.klaar ? ' terugzetten' : ' afvinken'), () => wijzig(item.id, { klaar: !item.klaar }));
  vink.append(plaatje(item.naam), maak('span', 'naam', item.naam));
  const aantal = maak('div', 'aantal');
  aantal.append(
    knop('min', '−', 'Minder', () => item.aantal > 1 && wijzig(item.id, { aantal: item.aantal - 1 })),
    maak('output', '', item.aantal + '×'),
    knop('plus', '+', 'Meer', () => wijzig(item.id, { aantal: item.aantal + 1 })));
  li.append(vink, aantal, knop('meer', '⋯', 'Foto of verwijderen: ' + item.naam, () => openProduct(item)));
  return li;
}
function teken() {
  const items = lijst.items.filter(i => !i.verwijderd);
  const open = items.filter(i => !i.klaar);
  const klaar = items.filter(i => i.klaar);
  $('te-kopen').replaceChildren(...open.map(tegel));
  $('klaar').replaceChildren(...klaar.map(tegel));
  $('klaar-vak').hidden = !klaar.length;
  $('leeg').hidden = !!items.length;
}

let gekozen = null;
function openProduct(item) {
  gekozen = item;
  const foto = lijst.fotos[Samenvoegen.slug(item.naam)];
  $('product-naam').textContent = item.naam;
  $('foto-weg').hidden = !foto || foto.weg;
  $('product').showModal();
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
  $('bijgewerkt-melding').showModal();
}

/* ---------- knoppen ---------- */
$('toevoegen').onsubmit = e => {
  e.preventDefault();
  voegToe($('naam').value);
  $('naam').value = '';
  $('naam').focus();
};
$('opruimen').onclick = () => {
  for (const i of lijst.items) if (i.klaar && !i.verwijderd) Object.assign(i, { verwijderd: true, updatedAt: later(i.updatedAt) });
  bewaar();
};
$('verwijder').onclick = () => { wijzig(gekozen.id, { verwijderd: true }); $('product').close(); };
$('product-dicht').onclick = () => $('product').close();
$('foto-kies').onchange = async () => {
  const bestand = $('foto-kies').files[0];
  $('foto-kies').value = '';
  if (!bestand) return;
  const slug = Samenvoegen.slug(gekozen.naam);
  $('product').close();
  let blob;
  try { blob = await verklein(bestand); }
  catch { return toonStatus('Dit plaatje kan ik niet lezen', true); }
  await bewaarFoto(slug, blob);
  const updatedAt = later(lijst.fotos[slug]?.updatedAt);
  lijst.fotos[slug] = { updatedAt, weg: false };
  gehaald[slug] = updatedAt;
  wachtend.add(slug);
  zet('gehaald', gehaald);
  zet('wachtend', [...wachtend]);
  bewaar();
};
$('foto-weg').onclick = () => {
  const slug = Samenvoegen.slug(gekozen.naam);
  lijst.fotos[slug] = { updatedAt: later(lijst.fotos[slug]?.updatedAt), weg: true };
  wachtend.delete(slug);
  zet('wachtend', [...wachtend]);
  $('product').close();
  bewaar();
};

function openInstellingen() {
  // Op GitHub Pages staat de gebruikersnaam al in het adres.
  $('gebruiker').value = inlog.gebruiker || (location.hostname.endsWith('.github.io') ? location.hostname.split('.')[0] : '');
  $('token').value = inlog.token;
  $('instel-melding').textContent = '';
  $('instellingen').showModal();
}
$('instellingen-knop').onclick = openInstellingen;
$('status').onclick = () => (inlog.token ? sync() : openInstellingen());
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
const ververs = () => { if (!document.hidden) { sync(); zoekUpdate(); } };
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
teken();
meldBijgewerkt();
laadFotos().then(() => { teken(); ververs(); });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');

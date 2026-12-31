// Het verloop van de prijzen die zelf zijn ingevuld. Actieprijzen tellen niet mee.
// lijst.prijzen: { slug: { naam, punten: { "2026-12-31|ah": { datum, prijs, winkel, updatedAt, weg } } } }
const Prijzen = (() => {
  let open_ = '';                                  // het uitgeklapte product

  const datum = d => new Date(d + 'T12:00').toLocaleDateString('nl-NL', { day: 'numeric', month: 'short', year: 'numeric' });
  const dag = t => new Date(t).toLocaleDateString('sv-SE');
  const punten = slug => Object.values(lijst.prijzen?.[slug]?.punten || {}).filter(p => !p.weg)
    .sort((a, b) => a.datum.localeCompare(b.datum) || a.updatedAt - b.updatedAt);

  function zetPunt(naam, punt) {
    const slug = Samenvoegen.slug(naam);
    const alle = lijst.prijzen || (lijst.prijzen = {});
    const product = alle[slug] || (alle[slug] = { naam, punten: {} });
    product.naam = naam;
    const sleutel = punt.datum + '|' + punt.winkel;
    product.punten[sleutel] = { weg: false, ...punt, updatedAt: punt.updatedAt || later(product.punten[sleutel]?.updatedAt) };
  }
  const noteer = (naam, prijs, winkel) => zetPunt(naam, { datum: dag(Date.now()), prijs, winkel: winkel || '' });

  // Prijzen die al op de lijst stonden, worden het eerste punt.
  function begin() {
    let nieuw = false;
    for (const i of [...lijst.items].sort((a, b) => a.updatedAt - b.updatedAt)) {
      if (i.prijs == null || i.actieTot || punten(Samenvoegen.slug(i.naam)).length) continue;
      zetPunt(i.naam, { datum: dag(i.updatedAt), prijs: i.prijs, winkel: i.winkel || '', updatedAt: i.updatedAt });
      nieuw = true;
    }
    return nieuw;
  }
  // Bij een nieuwe naam gaat de geschiedenis mee.
  function hernoem(oud, naam) {
    for (const p of punten(Samenvoegen.slug(oud))) zetPunt(naam, { ...p, updatedAt: 0 });
  }

  const SVG = 'http://www.w3.org/2000/svg';
  function vorm(soort, eigenschappen, tekst) {
    const el = document.createElementNS(SVG, soort);
    for (const [k, v] of Object.entries(eigenschappen)) el.setAttribute(k, v);
    if (tekst !== undefined) el.textContent = tekst;
    return el;
  }
  function grafiek(rij) {
    // Een prijs geldt tot de volgende; de lijn loopt door tot vandaag.
    const tijd = d => new Date(d + 'T12:00').getTime();
    const van = tijd(rij[0].datum);
    const tot = Math.max(tijd(dag(Date.now())), tijd(rij.at(-1).datum));
    const laag = Math.min(...rij.map(p => p.prijs));
    const hoog = Math.max(...rij.map(p => p.prijs));
    const x = t => (tot === van ? 160 : 14 + 292 * (t - van) / (tot - van));
    const y = c => (hoog === laag ? 70 : 118 - 96 * (c - laag) / (hoog - laag));
    const svg = vorm('svg', { viewBox: '0 0 320 150', class: 'grafiek', role: 'img', 'aria-label': 'Prijsverloop' });
    const lijn = rij.map(p => `${x(tijd(p.datum))},${y(p.prijs)}`);
    lijn.push(`${x(tot)},${y(rij.at(-1).prijs)}`);
    svg.append(vorm('polyline', { points: lijn.join(' '), class: 'lijn' }));
    for (const p of rij) svg.append(vorm('circle', { cx: x(tijd(p.datum)), cy: y(p.prijs), r: 4.5, class: p.prijs === laag ? 'punt laag' : 'punt' }));
    svg.append(vorm('text', { x: 14, y: 14 }, 'hoogste ' + Winkels.euro(hoog)),
      vorm('text', { x: 14, y: 134 }, 'laagste ' + Winkels.euro(laag)),
      vorm('text', { x: 14, y: 148 }, datum(rij[0].datum)),
      vorm('text', { x: 306, y: 148, 'text-anchor': 'end' }, 'vandaag'));
    return svg;
  }

  const metWinkel = p => (p.winkel ? ' bij ' + Winkels.naam(p.winkel) : '');
  function kaart(slug) {
    const rij = punten(slug);
    const eerste = rij[0];
    const nu = rij.at(-1);
    const verschil = nu.prijs - eerste.prijs;
    const li = maak('li', 'prijskaart');
    const kop = knop('prijskop', undefined, 'Prijsverloop van ' + lijst.prijzen[slug].naam, () => { open_ = open_ === slug ? '' : slug; teken_(); });
    kop.setAttribute('aria-expanded', String(open_ === slug));
    const rechts = maak('span', 'rechts');
    rechts.append(maak('strong', '', Winkels.euro(nu.prijs)));
    if (verschil) rechts.append(maak('small', verschil > 0 ? 'duurder' : 'goedkoper', (verschil > 0 ? '▲ ' : '▼ ') + Winkels.euro(Math.abs(verschil))));
    kop.append(maak('span', '', lijst.prijzen[slug].naam), rechts);
    li.append(kop);
    if (open_ !== slug) return li;

    const laagste = rij.reduce((a, b) => (b.prijs < a.prijs ? b : a));
    li.append(grafiek(rij),
      maak('p', '', `Toen: ${Winkels.euro(eerste.prijs)} op ${datum(eerste.datum)}${metWinkel(eerste)}`),
      maak('p', '', `Nu: ${Winkels.euro(nu.prijs)} op ${datum(nu.datum)}${metWinkel(nu)}`),
      maak('p', 'goedkoper', `Goedkoopst: ${Winkels.euro(laagste.prijs)} op ${datum(laagste.datum)}${metWinkel(laagste)}`));
    const tabel = maak('ul', 'punten');
    for (const p of [...rij].reverse()) {
      const regel = maak('li');
      regel.append(maak('span', '', datum(p.datum)), p.winkel ? Winkels.embleem(p.winkel) : maak('span'), maak('span', 'bedrag', Winkels.euro(p.prijs)),
        knop('stil', '✕', 'Prijs van ' + datum(p.datum) + ' wissen', () => {
          zetPunt(lijst.prijzen[slug].naam, { ...p, weg: true, updatedAt: 0 + later(p.updatedAt) });
          bewaar();
        }));
      tabel.append(regel);
    }
    li.append(tabel);
    return li;
  }

  function teken_() {
    const zoek = $('prijs-zoek').value.trim().toLowerCase();
    const namen = Object.keys(lijst.prijzen || {}).filter(s => punten(s).length && lijst.prijzen[s].naam.toLowerCase().includes(zoek))
      .sort((a, b) => lijst.prijzen[a].naam.localeCompare(lijst.prijzen[b].naam, 'nl'));
    $('prijzen').replaceChildren(...namen.map(kaart));
    $('geen-prijzen').hidden = !!namen.length;
  }
  $('prijs-zoek').oninput = teken_;

  return { noteer, begin, hernoem, punten, teken: teken_ };
})();

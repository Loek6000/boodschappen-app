// Het tabblad met aanbiedingen. Het bestand aanbiedingen.json wordt twee keer per dag door
// GitHub in de tak "gegevens" gezet (gereedschap/aanbiedingen.py) en is voor iedereen leesbaar.
const Aanbiedingen = (() => {
  const WINKELS = ['ah', 'jumbo', 'lidl', 'dirk', 'aldi', 'vomar', 'plus', 'sahan'];
  // Deze winkels zetten hun prijzen alleen in een folder: daar is een knop naartoe.
  const FOLDERS = {
    vomar: 'https://www.vomar.nl/acties',
    plus: 'https://www.plus.nl/aanbiedingen',
  };
  const PER_KEER = 60;
  let data = lees('aanbiedingen', { winkels: {} });
  let opgehaald = 0;
  let nonfood = false;                           // de aparte rubriek van Lidl
  let gekozen = '';                              // '' is: alle winkels
  let soort = '';
  let groep = '';                                // soort binnen de non-food
  let aantal = PER_KEER;
  let melding = '';

  const datum = d => new Date(d + 'T12:00').toLocaleDateString('nl-NL', { weekday: 'short', day: 'numeric', month: 'short' });
  const tijdstip = t => new Date(t).toLocaleString('nl-NL', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  const geldigheid = a => {
    const vanaf = a.van && a.van > Winkels.vandaag() ? 'vanaf ' + datum(a.van) + ' ' : '';
    return vanaf + (a.tot ? 't/m ' + datum(a.tot) : '');     // geen einddatum: niets zeggen
  };
  const loopt = a => !a.tot || a.tot >= Winkels.vandaag();
  // Drank met alcohol blijft overal buiten beeld.
  const geldig = winkel => (data.winkels[winkel]?.aanbiedingen || []).filter(a => loopt(a) && Soorten.van(a) !== 'alcohol');
  const langeDatum = d => new Date(d + 'T12:00').toLocaleDateString('nl-NL', { weekday: 'long', day: 'numeric', month: 'long' });

  // Hoort een aanbieding bij een product op de lijst? Elk woord van het product moet er als woord
  // in staan, ook als einde van een samenstelling: "brood" past bij "volkorenbrood", "melk" niet bij "melkchocolade".
  const woorden = t => Samenvoegen.slug(t).split('-');
  function past(product, naam) {
    const in_ = woorden(naam);
    return woorden(product).every(w => in_.some(v => [w, w + 's', w + 'en'].includes(v) || (w.length >= 4 && v.endsWith(w))));
  }
  // Alle winkels bij elkaar.
  const bijProduct = naam => WINKELS.flatMap(w => geldig(w).filter(a => past(naam, a.naam)).map(a => ({ ...a, winkel: w })));

  const periode = a => {
    if (!a.tot) return a.van ? 'Vanaf ' + datum(a.van) : '';
    return (a.van ? datum(a.van) + ' ' : '') + 't/m ' + datum(a.tot);
  };
  function toonBij(naam) {
    $('reclame-naam').textContent = naam + ' in de reclame';
    $('reclame-lijst').replaceChildren(...bijProduct(naam).slice(0, 40).map(a => {
      const li = maak('li', 'reclame');
      const tekst = maak('div', 'tekst');
      tekst.append(maak('b', '', a.naam));
      if (a.actie) tekst.append(maak('span', 'actie', a.actie));
      if (a.prijs != null) tekst.append(maak('span', '', Winkels.euro(a.prijs)));
      if (periode(a)) tekst.append(maak('small', '', periode(a)));
      li.append(Winkels.embleem(a.winkel), tekst);
      return li;
    }));
    $('reclame').showModal();
  }
  $('reclame-dicht').onclick = () => $('reclame').close();

  async function haal(nu) {
    if (!nu && Date.now() - opgehaald < 3600000) return;
    try {
      const antwoord = await fetch(CONFIG.aanbiedingen, { cache: 'no-cache' });
      if (!antwoord.ok) throw Object.assign(new Error('HTTP ' + antwoord.status), { status: antwoord.status });
      data = await antwoord.json();
      opgehaald = Date.now();
      melding = '';
      zet('aanbiedingen', data);
      teken();
    } catch (e) {
      melding = e.status === 404 ? 'De aanbiedingen zijn nog niet opgehaald.'
        : e.status ? 'Aanbiedingen ophalen mislukt (' + e.status + ')' : 'Offline: dit zijn de laatst opgehaalde aanbiedingen.';
    }
    teken_();
  }

  // Een grotere versie van het plaatje, waar de winkel die heeft.
  const groot = adres => adres.replace('200x200', '400x400').replace('rendition=200px', 'rendition=708px').replace(/\?width=200$/, '?width=400');

  function neemOver(a, knopje) {
    if (knopje.textContent === '✓') return;
    const item = voegToe(a.naam.slice(0, 60));
    if (!item) return;
    const verandering = { winkel: a.winkel, klaar: false };
    if (a.prijs != null && !a.vanaf) Object.assign(verandering, { normaal: a.oud ?? Winkels.prijs(item), prijs: a.prijs, actieTot: a.tot || '' });
    wijzig(item.id, verandering);
    knopje.textContent = '✓';
  }

  const rekenTekst = a => {
    const r = Winkels.reken(a.actie, a.prijs == null ? a.normaal : null);
    return r ? `${r.stuks} voor ${r.geschat ? 'vanaf ' : ''}${Winkels.euro(r.samen)} = ${Winkels.euro(r.perStuk)} per stuk` : '';
  };

  let open_ = null;
  function toonDetail(a) {
    open_ = a;
    const img = maak('img');
    img.alt = '';
    if (a.plaatje) {
      img.src = groot(a.plaatje);
      img.onerror = () => { if (img.src !== a.plaatje) img.src = a.plaatje; else img.hidden = true; };
    } else img.hidden = true;
    const inhoud = [img, Winkels.embleem(a.winkel), maak('h2', '', a.naam)];
    if (a.actie) inhoud.push(maak('p', 'actie', a.actie));
    if (a.prijs != null) {
      const prijs = maak('p', 'bedragen');
      prijs.append(a.vanaf ? 'vanaf ' : '', maak('strong', '', Winkels.euro(a.prijs)));
      if (a.oud) prijs.append(' in plaats van ', maak('s', '', Winkels.euro(a.oud)));
      inhoud.push(prijs);
    } else if (a.normaal) inhoud.push(maak('p', '', 'Normale prijs vanaf ' + Winkels.euro(a.normaal) + ' per stuk'));
    if (rekenTekst(a)) inhoud.push(maak('p', 'rekensom', rekenTekst(a)));
    if (periode(a)) inhoud.push(maak('p', '', 'Geldig: ' + periode(a)));
    // Bij een actie op een hele groep staan alle producten erbij: die lijst staat ingeklapt.
    const isProduct = r => /: € \d/.test(r);
    const producten = (a.uitleg || []).filter(isProduct);
    const meer = (a.uitleg || []).map(r => r.match(/^En nog (\d+) producten/)).find(Boolean);
    const lang = producten.length > 3;
    const hoort = r => lang && (isProduct(r) || /^En nog \d+ producten/.test(r));
    for (const regel of (a.uitleg || []).filter(r => !hoort(r))) inhoud.push(maak('p', 'klein', regel));
    if (lang) {
      const vak = maak('details');
      vak.append(maak('summary', '', 'Welke producten doen mee? (' + (producten.length + Number(meer?.[1] || 0)) + ')'),
        maak('p', 'klein', 'Dit zijn de gewone prijzen per stuk, zonder de actie. Staat er een pijl, dan is de tweede prijs de actieprijs.'),
        ...(a.uitleg || []).filter(hoort).map(r => maak('p', 'klein', r)));
      inhoud.push(vak);
    }
    $('aanbieding-inhoud').replaceChildren(...inhoud);
    const link = a.link || data.winkels[a.winkel]?.folder;
    $('aanbieding-link').hidden = !link;
    if (link) $('aanbieding-link').href = link;
    $('aanbieding-link').textContent = a.link ? 'Bekijk bij ' + Winkels.naam(a.winkel) : 'Folder van ' + Winkels.naam(a.winkel);
    $('aanbieding-erbij').textContent = 'Op de lijst zetten';
    $('aanbieding').showModal();
    $('aanbieding').scrollTop = 0;
  }
  $('aanbieding-erbij').onclick = () => neemOver(open_, $('aanbieding-erbij'));
  $('aanbieding-dicht').onclick = () => $('aanbieding').close();

  function kaart(a) {
    const li = maak('li', 'aanbod');
    const beeld = maak('div', 'beeld');
    beeld.onclick = () => toonDetail(a);
    if (a.plaatje) {
      const img = maak('img');
      img.alt = '';
      img.loading = 'lazy';
      img.src = groot(a.plaatje);
      // Bestaat de grote versie niet, dan de gewone.
      img.onerror = () => { if (img.src !== a.plaatje) img.src = a.plaatje; else img.style.visibility = 'hidden'; };
      beeld.append(img);
    } else beeld.append(maak('span', 'geen-beeld', Emoji.zoek(a.naam) || '🏷️'));
    beeld.append(Winkels.embleem(a.winkel));
    if (a.actie) beeld.append(maak('span', 'actie', a.actie));
    li.append(beeld, knop('naamknop', a.naam, 'Bekijk ' + a.naam, () => toonDetail(a)));
    const onder = maak('div', 'onder');
    const tekst = maak('div', 'tekst');
    if (a.prijs != null) {
      const prijs = maak('span', 'bedragen');
      if (a.vanaf) prijs.append(maak('small', '', 'vanaf '));
      prijs.append(maak('strong', '', Winkels.euro(a.prijs)));
      if (a.oud) prijs.append(' ', maak('s', '', Winkels.euro(a.oud)));
      tekst.append(prijs);
    } else if (rekenTekst(a)) tekst.append(maak('span', 'rekensom', rekenTekst(a)));
    else if (a.normaal) tekst.append(maak('small', '', 'normaal ' + Winkels.euro(a.normaal)));
    if (geldigheid(a)) tekst.append(maak('small', '', geldigheid(a)));
    const plus = knop('erbij', '+', 'Op de lijst: ' + a.naam, () => neemOver(a, plus));
    onder.append(tekst, plus);
    li.append(onder);
    return li;
  }

  function keuze(tekst, aan, doen, inhoud) {
    const k = knop('keuze', inhoud ? undefined : tekst, tekst, doen);
    if (inhoud) k.append(inhoud);
    k.setAttribute('aria-pressed', String(aan));
    return k;
  }
  // Zoeken gaat alleen op de naam. 2 = het woord zelf, 1 = het begin of einde van een woord, 0 = niet.
  // Korte woorden tellen alleen als heel woord: "spa" is niet "Spaanse".
  function score(naam, termen) {
    const in_ = woorden(naam);
    const samen = termen.join('');
    if (in_.some((w, i) => w === samen || w + in_[i + 1] === samen)) return 2;
    return Math.min(...termen.map(z => {
      if (in_.some(w => [z, z + 's', z + 'en'].includes(w))) return 2;
      if (z.length >= 5 && in_.some(w => w.includes(z))) return 1;           // "choco" vindt "melkchocolade"
      return z.length === 4 && in_.some(w => w.startsWith(z) || w.endsWith(z) || w.endsWith(z + 's')) ? 1 : 0;
    }));
  }

  // Het bovenste deel: aanbiedingen voor wat vaker op de lijst staat.
  function vaakGekocht(alle) {
    const rijen = [];
    const getoond = new Set();
    const met = [];
    const kaarten = [];
    for (const p of Vaak.producten()) {
      const hier = alle.filter(a => past(p.naam, a.naam) && Vaak.getoond(p.slug, a) && !getoond.has(a.winkel + a.naam)).slice(0, 4);
      if (!hier.length) continue;
      met.push(p);
      for (const a of hier) {
        getoond.add(a.winkel + a.naam);
        const li = kaart(a);
        li.classList.add('vaak');
        li.append(knop('niet', '✕ Hoort niet bij ' + p.naam, a.naam + ' niet meer bovenaan', () => { Vaak.nietDeze(p.slug, a); teken_(); }));
        kaarten.push(li);
      }
    }
    if (met.length) {
      const chips = maak('li', 'vaak-namen');
      chips.append(...met.map(p => knop('keuze', p.naam + ' ✕', p.naam + ' niet meer bovenaan', () => { Vaak.nietMeer(p.slug); teken_(); })));
      rijen.push(maak('li', 'zone', '⭐ Wat jij vaak koopt'), chips, ...kaarten);
    }
    if (Vaak.verborgen().length) {
      const li = maak('li', 'vaak-namen');
      li.append(knop('stil', 'Weggehaalde terugzetten (' + Vaak.verborgen().length + ')', 'Weggehaalde terugzetten', () => { Vaak.herstel(); teken_(); }));
      rijen.push(li);
    }
    return rijen;
  }

  // Non-food: alleen Lidl, met bovenaan wat er nu ligt en daaronder per dag wat eraan komt.
  function tekenNonfood() {
    const bron = data.nonfood || {};
    const alle = (bron.aanbiedingen || []).filter(loopt).map(a => ({ ...a, winkel: 'lidl' }));
    const zoek = $('zoek').value.trim() ? woorden($('zoek').value) : [];
    const gevonden = zoek.length ? alle.filter(a => score(a.naam, zoek)) : alle;
    const soorten = [...new Set(gevonden.map(a => a.groep).filter(Boolean))].sort();
    if (groep && !soorten.includes(groep)) groep = '';
    const kies = g => () => { groep = g; aantal = PER_KEER; teken_(); };
    $('soortkeuze').replaceChildren(...(soorten.length > 1 ? [keuze('Alles', !groep, kies('')),
      ...soorten.map(g => keuze(g, g === groep, kies(g)))] : []));
    const nu = Winkels.vandaag();
    const dag = a => a.van && a.van > nu ? a.van : '';
    const tonen = gevonden.filter(a => !groep || a.groep === groep).sort((a, b) => dag(a).localeCompare(dag(b)));

    const regels = melding ? [melding] : [];
    if (bron.bijgewerkt) regels.push('Lidl, in de winkel · bijgewerkt op ' + tijdstip(bron.bijgewerkt) + ' · ' + tonen.length + ' artikelen');
    else if (!melding) regels.push('De non-food is nog niet opgehaald.');
    if (bron.fout) regels.push('⚠️ Ophalen lukte de laatste keer niet; dit zijn oudere gegevens.');
    if (zoek.length && !gevonden.length) regels.push('Niet gevonden bij de non-food.');
    $('aanbod-stand').replaceChildren(...regels.map(r => maak('p', 'klein', r)));
    $('folder').hidden = !bron.folder;
    if (bron.folder) $('folder').href = bron.folder;

    const rijen = [];
    let vorige = null;
    for (const a of tonen.slice(0, aantal)) {
      if (dag(a) !== vorige) rijen.push(maak('li', 'zone', dag(a) ? 'Vanaf ' + langeDatum(a.van) : 'Nu in de winkel'));
      vorige = dag(a);
      rijen.push(kaart(a));
    }
    $('aanbod').replaceChildren(...rijen);
    $('meer-aanbod').hidden = tonen.length <= aantal;
  }

  // Alles van het tabblad opnieuw op het scherm.
  function teken_() {
    const rubriek = aan => () => { nonfood = aan; aantal = PER_KEER; $('zoek').value = ''; teken_(); };
    $('rubriek').replaceChildren(keuze('🛒 Boodschappen', !nonfood, rubriek(false)), keuze('🔨 Non-food', nonfood, rubriek(true)));
    $('winkelkeuze').hidden = nonfood;
    $('zoek').placeholder = nonfood ? 'Zoek in de non-food' : 'Zoek in de aanbiedingen';
    if (nonfood) {
      $('zoek').hidden = false;
      return tekenNonfood();
    }
    const kies = w => () => { gekozen = w; aantal = PER_KEER; teken_(); };
    $('winkelkeuze').replaceChildren(keuze('Alle winkels', !gekozen, kies('')),
      ...WINKELS.map(w => keuze(Winkels.naam(w), w === gekozen, kies(w), Winkels.embleem(w))));

    const zoek = $('zoek').value.trim() ? woorden($('zoek').value) : [];
    const winkels = gekozen ? [gekozen] : WINKELS;
    const alle = winkels.flatMap(w => geldig(w).map(a => ({ ...a, winkel: w, soort: Soorten.van(a) })));
    const gevonden = zoek.length ? alle.map(a => ({ ...a, score: score(a.naam, zoek) })).filter(a => a.score) : alle;

    // Alleen de soorten die er nu zijn.
    const soorten = Object.keys(Soorten.LIJST).filter(s => gevonden.some(a => a.soort === s));
    if (soort && !soorten.includes(soort)) soort = '';
    const kiesSoort = s => () => { soort = s; aantal = PER_KEER; teken_(); };
    $('soortkeuze').replaceChildren(...(soorten.length > 1 ? [keuze('Alle soorten', !soort, kiesSoort('')),
      ...soorten.map(s => keuze(Soorten.LIJST[s], s === soort, kiesSoort(s)))] : []));
    const tonen = gevonden.filter(a => !soort || a.soort === soort)
      .sort((a, b) => (b.score || 0) - (a.score || 0) || soorten.indexOf(a.soort) - soorten.indexOf(b.soort));

    const regels = [];
    const winkel = data.winkels[gekozen];
    if (melding) regels.push(melding);
    if (FOLDERS[gekozen]) regels.push(Winkels.naam(gekozen) + ' heeft alleen een online folder.');
    else {
      const stand = winkels.map(w => data.winkels[w]?.bijgewerkt).filter(Boolean).sort().at(-1);
      if (stand) regels.push('Bijgewerkt op ' + tijdstip(stand) + ' · ' + tonen.length + ' aanbiedingen');
      else if (!melding) regels.push('Nog geen aanbiedingen.');
      if (winkel?.fout) regels.push('⚠️ Ophalen lukte de laatste keer niet; dit zijn oudere gegevens.');
      if (zoek.length && !gekozen) {
        const per = WINKELS.map(w => [w, gevonden.filter(a => a.winkel === w).length]).filter(([, n]) => n);
        regels.push(per.length ? 'Gevonden bij: ' + per.map(([w, n]) => `${Winkels.naam(w)} (${n})`).join(', ')
          : 'Bij geen winkel in de aanbieding.');
        regels.push('Vomar en Plus kan ik niet doorzoeken: kijk daar in de folder.');
      } else if (zoek.length && !gevonden.length) regels.push('Niet in de aanbieding bij deze winkel.');
    }
    $('aanbod-stand').replaceChildren(...regels.map(r => maak('p', 'klein', r)));

    const folder = FOLDERS[gekozen] || winkel?.folder;
    $('folder').hidden = !folder;
    if (folder) $('folder').href = folder;
    $('zoek').hidden = !!FOLDERS[gekozen];
    const rijen = !zoek.length && !soort && !FOLDERS[gekozen] ? vaakGekocht(alle) : [];
    let vorige = '';
    for (const a of tonen.slice(0, aantal)) {
      // Bij zoeken staat bovenaan wat precies klopt.
      const kop = zoek.length ? (a.score === 2 ? 'Gevonden' : 'Lijkt erop') : Soorten.LIJST[a.soort];
      if (kop !== vorige) rijen.push(maak('li', 'zone', kop));
      vorige = kop;
      rijen.push(kaart(a));
    }
    $('aanbod').replaceChildren(...rijen);
    $('meer-aanbod').hidden = tonen.length <= aantal;
  }

  function open() {
    toonTab('aanbiedingen');
    teken_();
    haal();
  }

  $('zoek').oninput = () => { aantal = PER_KEER; teken_(); };
  $('meer-aanbod').onclick = () => { aantal += PER_KEER; teken_(); };

  return { open, haal, bijProduct, toonBij, past, score };
})();

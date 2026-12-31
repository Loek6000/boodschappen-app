// Het tabblad met aanbiedingen. Het bestand aanbiedingen.json wordt twee keer per dag door
// GitHub in de tak "gegevens" gezet (gereedschap/aanbiedingen.py) en is voor iedereen leesbaar.
const Aanbiedingen = (() => {
  const WINKELS = ['ah', 'jumbo', 'lidl', 'dirk', 'aldi', 'vomar', 'plus'];
  // Deze winkels zetten hun prijzen alleen in een folder: daar is een knop naartoe.
  const FOLDERS = {
    vomar: 'https://www.vomar.nl/acties',
    plus: 'https://www.plus.nl/aanbiedingen',
  };
  const PER_KEER = 60;
  let data = lees('aanbiedingen', { winkels: {} });
  let opgehaald = 0;
  let gekozen = '';                              // '' is: alle winkels
  let soort = '';
  let aantal = PER_KEER;
  let melding = '';

  const datum = d => new Date(d + 'T12:00').toLocaleDateString('nl-NL', { weekday: 'short', day: 'numeric', month: 'short' });
  const tijdstip = t => new Date(t).toLocaleString('nl-NL', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  const geldigheid = a => {
    const vanaf = a.van && a.van > Winkels.vandaag() ? 'vanaf ' + datum(a.van) + ' ' : '';
    return vanaf + (a.tot ? 't/m ' + datum(a.tot) : vanaf ? '' : 'tot nader bericht');
  };
  const geldig = winkel => (data.winkels[winkel]?.aanbiedingen || []).filter(a => !a.tot || a.tot >= Winkels.vandaag());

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
    if (!a.tot) return a.van ? 'Vanaf ' + datum(a.van) + ', tot nader bericht' : 'Tot nader bericht';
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
      tekst.append(maak('small', '', periode(a)));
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
    const item = voegToe(a.naam.slice(0, 60));
    if (!item) return;
    const verandering = { winkel: a.winkel };
    if (a.prijs != null) Object.assign(verandering, { normaal: a.oud ?? Winkels.prijs(item), prijs: a.prijs, actieTot: a.tot || '' });
    wijzig(item.id, verandering);
    knopje.textContent = '✓';
  }

  function kaart(a) {
    const li = maak('li', 'aanbod');
    const beeld = maak('div', 'beeld');
    if (a.plaatje) {
      const img = maak('img');
      img.alt = '';
      img.src = groot(a.plaatje);
      // Bestaat de grote versie niet, dan de gewone.
      img.onerror = () => { if (img.src !== a.plaatje) img.src = a.plaatje; else img.style.visibility = 'hidden'; };
      beeld.append(img);
    } else beeld.append(maak('span', 'geen-beeld', Emoji.zoek(a.naam) || '🏷️'));
    beeld.append(Winkels.embleem(a.winkel));
    if (a.actie) beeld.append(maak('span', 'actie', a.actie));
    li.append(beeld, maak('b', '', a.naam));
    const onder = maak('div', 'onder');
    const tekst = maak('div', 'tekst');
    if (a.prijs != null) {
      const prijs = maak('span', 'bedragen');
      prijs.append(maak('strong', '', Winkels.euro(a.prijs)));
      if (a.oud) prijs.append(' ', maak('s', '', Winkels.euro(a.oud)));
      tekst.append(prijs);
    }
    tekst.append(maak('small', '', geldigheid(a)));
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
  const zoekt = (a, termen) => {
    const tekst = Samenvoegen.slug(a.naam + ' ' + a.groep + ' ' + a.actie);
    // "spa water" vindt ook "spawater".
    return termen.every(t => tekst.includes(t)) || tekst.replace(/-/g, '').includes(termen.join(''));
  };

  // Alles van het tabblad opnieuw op het scherm.
  function teken_() {
    const kies = w => () => { gekozen = w; aantal = PER_KEER; teken_(); };
    $('winkelkeuze').replaceChildren(keuze('Alle winkels', !gekozen, kies('')),
      ...WINKELS.map(w => keuze(Winkels.naam(w), w === gekozen, kies(w), Winkels.embleem(w))));

    const zoek = $('zoek').value.trim() ? woorden($('zoek').value) : [];
    const winkels = gekozen ? [gekozen] : WINKELS;
    const alle = winkels.flatMap(w => geldig(w).map(a => ({ ...a, winkel: w, soort: Soorten.van(a) })));
    const gevonden = zoek.length ? alle.filter(a => zoekt(a, zoek)) : alle;

    // Alleen de soorten die er nu zijn.
    const soorten = Object.keys(Soorten.LIJST).filter(s => gevonden.some(a => a.soort === s));
    if (soort && !soorten.includes(soort)) soort = '';
    const kiesSoort = s => () => { soort = s; aantal = PER_KEER; teken_(); };
    $('soortkeuze').replaceChildren(...(soorten.length > 1 ? [keuze('Alle soorten', !soort, kiesSoort('')),
      ...soorten.map(s => keuze(Soorten.LIJST[s], s === soort, kiesSoort(s)))] : []));
    const tonen = gevonden.filter(a => !soort || a.soort === soort)
      .sort((a, b) => soorten.indexOf(a.soort) - soorten.indexOf(b.soort));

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
    const rijen = [];
    let vorige = '';
    for (const a of tonen.slice(0, aantal)) {
      if (a.soort !== vorige) rijen.push(maak('li', 'zone', Soorten.LIJST[a.soort]));
      vorige = a.soort;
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

  return { open, haal, bijProduct, toonBij, past };
})();

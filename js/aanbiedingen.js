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
  let gekozen = 'ah';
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

  function neemOver(a, knopje) {
    const item = voegToe(a.naam.slice(0, 60));
    if (!item) return;
    const verandering = { winkel: gekozen };
    if (a.prijs != null) Object.assign(verandering, { normaal: a.oud ?? Winkels.prijs(item), prijs: a.prijs, actieTot: a.tot || '' });
    wijzig(item.id, verandering);
    knopje.textContent = '✓';
  }

  function rij(a) {
    const li = maak('li', 'aanbod');
    if (a.plaatje) {
      const img = maak('img');
      img.alt = '';
      img.src = a.plaatje;
      img.onerror = () => { img.style.visibility = 'hidden'; };
      li.append(img);
    } else li.append(maak('span', 'geen-beeld', Emoji.zoek(a.naam) || '🏷️'));
    const tekst = maak('div', 'tekst');
    tekst.append(maak('b', '', a.naam));
    if (a.actie) tekst.append(maak('span', 'actie', a.actie));
    if (a.prijs != null) {
      const prijs = maak('span', 'bedragen');
      prijs.append(maak('strong', '', Winkels.euro(a.prijs)));
      if (a.oud) prijs.append(' ', maak('s', '', Winkels.euro(a.oud)));
      tekst.append(prijs);
    }
    tekst.append(maak('small', '', geldigheid(a)));
    const plus = knop('erbij', '+', 'Op de lijst: ' + a.naam, () => neemOver(a, plus));
    li.append(tekst, plus);
    return li;
  }

  // Alles van het tabblad opnieuw op het scherm.
  function teken_() {
    $('winkelkeuze').replaceChildren(...WINKELS.map(w => {
      const k = knop('keuze', undefined, Winkels.naam(w), () => { gekozen = w; aantal = PER_KEER; teken_(); });
      k.append(Winkels.embleem(w));
      k.setAttribute('aria-pressed', String(w === gekozen));
      return k;
    }));
    const winkel = data.winkels[gekozen];
    const zoek = $('zoek').value.trim() ? woorden($('zoek').value) : [];
    const alle = geldig(gekozen);
    const gevonden = zoek.length ? alle.filter(a => zoek.every(z => Samenvoegen.slug(a.naam + ' ' + a.groep).includes(z))) : alle;

    const regels = [];
    if (melding) regels.push(melding);
    else if (FOLDERS[gekozen]) regels.push(Winkels.naam(gekozen) + ' heeft alleen een online folder.');
    else if (winkel?.bijgewerkt) {
      regels.push('Bijgewerkt op ' + tijdstip(winkel.bijgewerkt) + ' · ' + gevonden.length + ' aanbiedingen');
      const tot = alle.map(a => a.tot).filter(Boolean).sort();
      // De datum die het vaakst voorkomt is het einde van de actieweek.
      const week = tot.sort((a, b) => tot.filter(t => t === b).length - tot.filter(t => t === a).length)[0];
      if (week) regels.push('De meeste gelden t/m ' + datum(week));
      if (winkel.fout) regels.push('⚠️ Ophalen lukte de laatste keer niet; dit zijn oudere gegevens.');
    } else regels.push('Nog geen aanbiedingen van ' + Winkels.naam(gekozen) + '.');
    $('aanbod-stand').replaceChildren(...regels.map(r => maak('p', 'klein', r)));

    const folder = FOLDERS[gekozen] || winkel?.folder;
    $('folder').hidden = !folder;
    if (folder) $('folder').href = folder;
    $('zoek').hidden = !!FOLDERS[gekozen];
    $('aanbod').replaceChildren(...gevonden.slice(0, aantal).map(rij));
    $('meer-aanbod').hidden = gevonden.length <= aantal;
  }

  function open(zoekterm, winkel) {
    if (zoekterm !== undefined) {
      $('zoek').value = zoekterm;
      gekozen = winkel && data.winkels[winkel] ? winkel
        : WINKELS.find(w => geldig(w).some(a => past(zoekterm, a.naam))) || gekozen;
      aantal = PER_KEER;
    }
    toonTab('aanbiedingen');
    teken_();
    haal();
  }

  $('zoek').oninput = () => { aantal = PER_KEER; teken_(); };
  $('meer-aanbod').onclick = () => { aantal += PER_KEER; teken_(); };

  return { open, haal, bijProduct, toonBij, past };
})();

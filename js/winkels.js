// Winkels met een eigen embleem in de huiskleuren, en het rekenen met prijzen (in centen).
const Winkels = (() => {
  const LIJST = { ah: 'Albert Heijn', lidl: 'Lidl', jumbo: 'Jumbo', aldi: 'Aldi', plus: 'Plus', dirk: 'Dirk', vomar: 'Vomar', sahan: 'Sahan' };
  const KORT = { ah: 'AH', lidl: 'Lidl', jumbo: 'Jumbo', aldi: 'ALDI', plus: 'PLUS', dirk: 'Dirk', vomar: 'Vomar', sahan: 'Sahan' };

  // Een item.winkel is een sleutel uit LIJST, de naam van een andere winkel, of leeg.
  const bekend = w => Object.hasOwn(LIJST, w);
  const naam = w => (bekend(w) ? LIJST[w] : w);

  function embleem(w) {
    const el = document.createElement('span');
    el.className = 'embleem ' + (bekend(w) ? 'winkel-' + w : 'winkel-anders');
    el.textContent = bekend(w) ? KORT[w] : w;
    el.title = naam(w);
    return el;
  }

  // "1,29", "1.29" of "€ 2" wordt centen. Leeg geeft null, onleesbaar geeft NaN.
  function leesPrijs(tekst) {
    const t = tekst.replace(/[€\s]/g, '').replace(',', '.');
    if (!t) return null;
    return /^(\d{1,4}(\.\d{0,2})?|\.\d{1,2})$/.test(t) ? Math.round(Number(t) * 100) : NaN;
  }
  const getal = centen => (centen / 100).toFixed(2).replace('.', ',');
  const euro = centen => '€ ' + getal(centen);

  // Vandaag als JJJJ-MM-DD, zoals de datums bij de aanbiedingen.
  const vandaag = () => new Date().toLocaleDateString('sv-SE');
  // Een overgenomen actieprijs geldt tot en met actieTot; daarna telt de prijs van ervoor weer.
  const prijs = item => (item.actieTot && item.actieTot < vandaag() ? item.normaal ?? null : item.prijs ?? null);

  // Som van prijs x aantal; "zonder" telt de producten waar nog geen prijs bij staat.
  const totaal = items => items.reduce((t, i) => (prijs(i) == null
    ? { ...t, zonder: t.zonder + 1 }
    : { ...t, centen: t.centen + prijs(i) * i.aantal }), { centen: 0, zonder: 0 });

  // Wat je betaalt bij "1+1 gratis", "2e halve prijs" of "3 voor 5.99". normaal is de prijs van een stuk.
  function reken(actie, normaal) {
    let stuks = 0, samen = null, m;
    if ((m = /(\d+)\s*\+\s*(\d+)\s*gratis/i.exec(actie))) {
      stuks = Number(m[1]) + Number(m[2]);
      samen = normaal && Number(m[1]) * normaal;
    } else if (/2e\s+(halve prijs|gratis)/i.test(actie)) {
      stuks = 2;
      samen = normaal && normaal * (/gratis/i.test(actie) ? 1 : 1.5);
    } else if ((m = /(\d+)\s*voor\s*€?\s*(\d+[.,]\d\d)/i.exec(actie))) {
      stuks = Number(m[1]);
      samen = leesPrijs(m[2]);
    }
    return stuks && samen ? { stuks, samen: Math.round(samen), perStuk: Math.round(samen / stuks), geschat: !m || /gratis/i.test(actie) } : null;
  }

  return { LIJST, bekend, naam, embleem, leesPrijs, getal, euro, totaal, prijs, vandaag, reken };
})();

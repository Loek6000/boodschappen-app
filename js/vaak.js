// Wat vaker dan een keer op de lijst is gezet. Dat staat bovenaan bij de aanbiedingen.
// lijst.gekocht: { "melk|<tijd>": { naam, updatedAt } }   lijst.vaak: { "melk" of "melk|aanbieding": { uit, updatedAt } }
const Vaak = (() => {
  function noteer(naam, tijd = Date.now()) {
    const sleutel = Samenvoegen.slug(naam) + '|' + tijd;
    if (lijst.gekocht?.[sleutel]) return false;
    lijst.gekocht = { ...lijst.gekocht, [sleutel]: { naam, updatedAt: tijd } };
    return true;
  }
  // Wat al op de lijst stond, telt mee.
  const begin = () => lijst.items.reduce((nieuw, i) => noteer(i.naam, i.toegevoegd) || nieuw, false);

  function zet_(sleutel, uit) {
    lijst.vaak = { ...lijst.vaak, [sleutel]: { uit, updatedAt: later(lijst.vaak?.[sleutel]?.updatedAt) } };
    bewaar();
  }
  const uit = sleutel => !!lijst.vaak?.[sleutel]?.uit;

  // Namen die minstens twee keer voorkomen, de vaakste eerst.
  function producten() {
    const per = new Map();
    for (const [sleutel, k] of Object.entries(lijst.gekocht || {})) {
      const slug = sleutel.split('|')[0];
      const p = per.get(slug) || { slug, naam: k.naam, keer: 0 };
      p.keer += 1;
      per.set(slug, p);
    }
    return [...per.values()].filter(p => p.keer > 1 && !uit(p.slug)).sort((a, b) => b.keer - a.keer || a.slug.localeCompare(b.slug));
  }
  const paar = (slug, aanbod) => slug + '|' + Samenvoegen.slug(aanbod.naam);
  const verborgen = () => Object.keys(lijst.vaak || {}).filter(uit);

  return {
    noteer, begin, producten,
    getoond: (slug, aanbod) => !uit(paar(slug, aanbod)),
    nietMeer: slug => zet_(slug, true),
    nietDeze: (slug, aanbod) => zet_(paar(slug, aanbod), true),
    verborgen,
    herstel: () => verborgen().forEach(s => zet_(s, false)),
  };
})();

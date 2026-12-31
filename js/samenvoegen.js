// Voegt twee versies van de lijst samen: per product en per foto wint de nieuwste wijziging.
// Verwijderde producten blijven 90 dagen als markering staan, zodat ze niet terugkomen.
const Samenvoegen = (() => {
  const BEWAAR = 90 * 24 * 3600 * 1000;

  // Bij gelijke tijd moet elk apparaat toch dezelfde kiezen.
  const nieuwste = (a, b) => {
    if (a.updatedAt !== b.updatedAt) return a.updatedAt > b.updatedAt ? a : b;
    return JSON.stringify(a) >= JSON.stringify(b) ? a : b;
  };

  function voegSamen(een, twee, nu = Date.now()) {
    const items = new Map();
    for (const item of [...(een.items || []), ...(twee.items || [])]) {
      items.set(item.id, items.has(item.id) ? nieuwste(items.get(item.id), item) : item);
    }
    const fotos = {};
    for (const bron of [een.fotos || {}, twee.fotos || {}]) {
      for (const [slug, foto] of Object.entries(bron)) fotos[slug] = fotos[slug] ? nieuwste(fotos[slug], foto) : foto;
    }
    // Prijspunten: per product en per dag en winkel wint de nieuwste.
    const prijzen = {};
    for (const bron of [een.prijzen || {}, twee.prijzen || {}]) {
      for (const [slug, product] of Object.entries(bron)) {
        const uit = prijzen[slug] || (prijzen[slug] = { naam: product.naam, punten: {} });
        if (product.naam > uit.naam) uit.naam = product.naam;
        for (const [k, p] of Object.entries(product.punten)) uit.punten[k] = uit.punten[k] ? nieuwste(uit.punten[k], p) : p;
      }
    }
    // Routes per winkel, en de plek van een product per winkel.
    const perSleutel = veld => {
      const uit = {};
      for (const bron of [een[veld] || {}, twee[veld] || {}]) {
        for (const [k, v] of Object.entries(bron)) uit[k] = uit[k] ? nieuwste(uit[k], v) : v;
      }
      return uit;
    };
    const routes = perSleutel('routes');
    const plekken = perSleutel('plekken');
    const gekocht = perSleutel('gekocht');
    const vaak = perSleutel('vaak');
    const codes = perSleutel('codes');
    const opSleutel = (o, doe = v => v) => Object.fromEntries(Object.keys(o).sort().map(k => [k, doe(o[k])]));
    return {
      items: [...items.values()]
        .filter(i => !(i.verwijderd && nu - i.updatedAt > BEWAAR))
        .sort((a, b) => a.toegevoegd - b.toegevoegd || (a.id < b.id ? -1 : 1)),
      fotos: opSleutel(fotos),
      prijzen: opSleutel(prijzen, p => ({ naam: p.naam, punten: opSleutel(p.punten) })),
      routes: opSleutel(routes),
      plekken: opSleutel(plekken),
      gekocht: opSleutel(gekocht),
      vaak: opSleutel(vaak),
      codes: opSleutel(codes),
    };
  }

  // Bestandsnaam bij een productnaam: "Crème fraîche" wordt "creme-fraiche".
  const slug = naam => naam.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
    || 'x' + [...naam].map(t => t.codePointAt(0).toString(16)).join('-').slice(0, 80);

  return { voegSamen, slug };
})();

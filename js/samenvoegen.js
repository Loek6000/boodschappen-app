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
    return {
      items: [...items.values()]
        .filter(i => !(i.verwijderd && nu - i.updatedAt > BEWAAR))
        .sort((a, b) => a.toegevoegd - b.toegevoegd || (a.id < b.id ? -1 : 1)),
      fotos: Object.fromEntries(Object.keys(fotos).sort().map(s => [s, fotos[s]])),
    };
  }

  // Bestandsnaam bij een productnaam: "Crème fraîche" wordt "creme-fraiche".
  const slug = naam => naam.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
    || 'x' + [...naam].map(t => t.codePointAt(0).toString(16)).join('-').slice(0, 80);

  return { voegSamen, slug };
})();

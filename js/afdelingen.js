// De zones van een winkel, in de volgorde waarin je er meestal langs loopt. Per winkel aan te passen.
const Afdelingen = (() => {
  const LIJST = {
    groente: ['Groente en fruit', '🥔 🥕 🧅 🧄 🍅 🥒 🥬 🥦 🫑 🌶️ 🌽 🍄 🍆 🥑 🫛 🌿 🍎 🍐 🍌 🍊 🍋 🍓 🍇 🍒 🍑 🍍 🥝 🍉 🍈 🥭 🫐 🥗 🌷'],
    brood: ['Brood en gebak', '🍞 🥐 🥖 🥯 🍰'],
    vers: ['Kaas, vlees en vis', '🧀 🥩 🍗 🥓 🌭 🐟 🍤 🍕'],
    zuivel: ['Zuivel en koelkast', '🥛 🧈 🥚'],
    voorraad: ['Beleg, meel en pasta', '🥞 🥜 🍯 🫘 🫒 🧂 🍝 🍚 🥫 🥣 🌾 🧁'],
    dranken: ['Dranken, koffie en thee', '☕ 🫖 🧃 🥤 💧 🍺 🍷'],
    huishouden: ['Huishouden en verzorging', '🧻 🧼 🧴 🪥 🧽 🧺 🗑️ 🔋 💡 🕯️ 💊 🩹 🐱 🐶'],
    diepvries: ['Diepvries', '🍟 🍦'],
    snoep: ['Snoep, koek en chocola', '🍫 🍪 🍬 🍿'],
    overig: ['Overig', ''],
  };
  const STANDAARD = Object.keys(LIJST);
  const BIJ_EMOJI = new Map(STANDAARD.flatMap(code => LIJST[code][1].split(' ').filter(Boolean).map(e => [e, code])));

  function van(item) {
    if (Object.hasOwn(LIJST, item.afdeling || '')) return item.afdeling;
    if (/diepvries|bevroren/i.test(item.naam)) return 'diepvries';
    if (/chocola(?!.*(melk|pasta|vla))/i.test(item.naam)) return 'snoep';
    return BIJ_EMOJI.get(item.emoji || Emoji.zoek(item.naam)) || 'overig';
  }
  // De volgorde voor een winkel; zonder eigen route geldt de algemene ('').
  function route(routes, winkel) {
    const eigen = (routes?.[winkel] || routes?.[''])?.volgorde || [];
    const bekend = eigen.filter(c => Object.hasOwn(LIJST, c));
    return [...bekend, ...STANDAARD.filter(c => !bekend.includes(c))];
  }
  const naam = code => LIJST[code][0];

  // De winkel van ingang (1) tot kassa (8). Een zelf gekozen plek gaat voor de zone van de afdeling.
  const PLEKKEN = ['bij de ingang', 'vooraan', 'begin', 'voor de helft', 'na de helft', 'richting het einde', 'achteraan', 'bij de kassa'];
  const sleutel = (winkel, product) => winkel + '|' + Samenvoegen.slug(product);
  const eigenPlek = (plekken, winkel, product) => plekken?.[sleutel(winkel, product)]?.plek || 0;
  const vanzelf = (nr, aantal) => Math.ceil((nr + 1) * PLEKKEN.length / aantal);

  return { LIJST, van, route, naam, PLEKKEN, sleutel, eigenPlek, vanzelf };
})();

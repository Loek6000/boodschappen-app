// Vaste plaatjes bij bekende producten. Een eigen foto gaat altijd voor.
const Emoji = (() => {
  const LIJST = {
    '🥛': 'melk karnemelk havermelk sojamelk yoghurt kwark vla room slagroom',
    '🧈': 'boter margarine roomboter',
    '🧀': 'kaas geitenkaas smeerkaas mozzarella feta',
    '🥚': 'ei eieren eitjes',
    '🍞': 'brood boterhammen volkorenbrood toast crackers beschuit',
    '🥐': 'croissant croissants',
    '🥖': 'stokbrood baguette',
    '🥯': 'bagel bagels broodjes bolletjes',
    '🥞': 'pannenkoeken pannenkoekenmix',
    '🥜': 'pindakaas pinda pindas noten',
    '🍯': 'honing jam stroop',
    '🍫': 'chocola chocolade hagelslag chocopasta',
    '🍪': 'koek koekjes koeken biscuits stroopwafels',
    '🍰': 'taart cake gebak',
    '🍬': 'snoep drop',
    '🍦': 'ijs ijsjes',
    '🍿': 'popcorn',
    '🥔': 'aardappel aardappels aardappelen',
    '🍟': 'friet patat frites',
    '🥕': 'wortel wortels wortelen',
    '🧅': 'ui uien sjalot',
    '🧄': 'knoflook',
    '🍅': 'tomaat tomaten tomatenpuree',
    '🥒': 'komkommer augurk augurken courgette',
    '🥬': 'sla andijvie spinazie boerenkool kool prei witlof',
    '🥦': 'broccoli bloemkool',
    '🫑': 'paprika paprikas',
    '🌶️': 'peper pepers',
    '🌽': 'mais maïs',
    '🍄': 'champignon champignons paddenstoelen',
    '🍆': 'aubergine',
    '🥑': 'avocado avocados',
    '🫘': 'bonen linzen kikkererwten',
    '🫛': 'erwten doperwten sperziebonen',
    '🫒': 'olijven olie olijfolie',
    '🌿': 'kruiden basilicum peterselie',
    '🧂': 'zout',
    '🍎': 'appel appels appelmoes',
    '🍐': 'peer peren',
    '🍌': 'banaan bananen',
    '🍊': 'sinaasappel sinaasappels mandarijn mandarijnen',
    '🍋': 'citroen citroenen limoen',
    '🍓': 'aardbei aardbeien',
    '🍇': 'druiven druif',
    '🍒': 'kers kersen',
    '🍑': 'perzik perziken nectarines',
    '🍍': 'ananas',
    '🥝': 'kiwi kiwis',
    '🍉': 'watermeloen',
    '🍈': 'meloen',
    '🥭': 'mango mangos',
    '🫐': 'bosbessen blauwe-bessen',
    '🥩': 'vlees gehakt biefstuk worst',
    '🍗': 'kip kipfilet drumsticks',
    '🥓': 'spek bacon ham vleeswaren',
    '🌭': 'knakworst knakworsten',
    '🐟': 'vis zalm tonijn haring',
    '🍤': 'garnalen',
    '🍕': 'pizza pizzas',
    '🍝': 'pasta spaghetti macaroni mie noedels',
    '🍚': 'rijst',
    '🥫': 'soep blik saus ketchup mayonaise mosterd',
    '🥣': 'muesli cornflakes havermout ontbijtgranen',
    '🌾': 'meel bloem',
    '🧁': 'suiker bakpoeder',
    '☕': 'koffie koffiebonen koffiepads',
    '🫖': 'thee',
    '🧃': 'sap jus limonade ranja',
    '🥤': 'frisdrank cola fris',
    '💧': 'water',
    '🍺': 'bier',
    '🍷': 'wijn',
    '🥗': 'salade',
    '🧻': 'wc-papier wcpapier toiletpapier keukenrol',
    '🧼': 'zeep handzeep',
    '🧴': 'shampoo douchegel lotion zonnebrand',
    '🪥': 'tandenborstel tandpasta',
    '🧽': 'spons sponsjes afwasmiddel',
    '🧺': 'wasmiddel wasverzachter',
    '🗑️': 'vuilniszakken vuilniszak',
    '🔋': 'batterij batterijen',
    '💡': 'lamp lampen lampje',
    '🕯️': 'kaars kaarsen waxinelichtjes',
    '💊': 'medicijnen paracetamol vitamines',
    '🩹': 'pleisters',
    '🐱': 'kattenvoer kattenbrokken kattenbakvulling',
    '🐶': 'hondenvoer hondenbrokken',
    '🌷': 'bloemen tulpen',
  };
  const WOORD = new Map();
  for (const [teken, woorden] of Object.entries(LIJST)) for (const w of woorden.split(' ')) WOORD.set(w, teken);
  const EINDEN = [...WOORD.keys()].filter(w => w.length >= 3).sort((a, b) => b.length - a.length);

  // Eerst de hele naam, dan elk woord, dan het einde van een samenstelling ("appelsap" -> sap).
  function zoek(naam) {
    const n = naam.toLowerCase().trim();
    const woorden = [n, ...n.split(/\s+/).reverse()];
    for (const w of woorden) if (WOORD.has(w)) return WOORD.get(w);
    for (const w of woorden.slice(1)) {
      const einde = EINDEN.find(e => w.endsWith(e));
      if (einde) return WOORD.get(einde);
    }
    return '';
  }
  return { zoek, alle: Object.keys(LIJST) };
})();

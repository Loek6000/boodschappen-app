// Van welke soort een aanbieding is. De winkels delen verschillend in (of niet), dus eerst hun eigen
// indeling als die duidelijk is, en anders woorden uit de naam.
const Soorten = (() => {
  const LIJST = {
    groente: '🥦 Groente en fruit', vers: '🥩 Vlees, vis en kaas', zuivel: '🥛 Zuivel en eieren', brood: '🥖 Brood en gebak',
    maaltijd: '🥗 Maaltijden en salades', voorraad: '🥫 Voorraadkast', drinken: '🥤 Fris, sap, koffie', alcohol: '🍺 Bier en wijn',
    snoep: '🍫 Snoep, koek, chips', diepvries: '❄️ Diepvries', huis: '🧴 Huis en verzorging', overig: '🏷️ Overig',
  };
  const ALCOHOL = /\b(bier|bieren|pils|tripel|wijn|wijnen|wine|prosecco|champagne|cava|chardonnay|merlot|sauvignon|pinot|whisky|vodka|rum|gin|likeur|heineken|amstel|grolsch|kordaat|pilsener|sprizz|aperitivo|cr[eé]mant|brut|merlot|bordeaux|rioja|port)\b|hertog jan/;
  const GROEP = [
    [/bier|wijn/, 'alcohol'], [/drogist|care|huishoud|gezondheid|uiterlijk|baby|huisdier|tafelen|non ?food|kind &/, 'huis'],
    [/diepvries/, 'diepvries'], [/maaltijd|salade|tapas/, 'maaltijd'], [/^(vlees|vis|kaas|vleeswaren|vlees & vis)$/, 'vers'],
    [/^(frisdrank|koffie)/, 'drinken'], [/^(koek, snoep|borrel|snacks)/, 'snoep'], [/^bakkerij/, 'brood'],
    [/groente|fruit|^f\+v/, 'groente'], [/soepen|pasta|voorraad|ontbijt/, 'voorraad'],
  ];
  const NAAM = [
    ['huis', /afwas|wasmiddel|wasverzachter|vaatwas|toilet|keukenpapier|shampoo|tandpasta|deodorant|douche|luier|batterij|lamp\b|kaars|kattenvoer|hondenvoer|vogel|dreft|robijn|ariel|rozen\b|hyacint|tulp|tissue|hoest|multinorm|vitamine|kachel|verwarming|weerstation|aansteek|batterijen|aansteker|sokken|pannen|servet/],
    ['diepvries', /diepvries|pizza|\bijs|ben & jerry|magnum|friet|\bmora\b/],
    ['voorraad', /pindakaas|hagelslag|azijn|olijfolie/],
    ['drinken', /cola\b|coca|pepsi|fanta|sprite|limonade|frisdrank|siroop|sap\b|sappen|fruitdrink|water\b|\bspa\b|koffie|\bthee\b|energy|red bull|chocomel|rivella/],
    ['snoep', /chips|feestmix|mix it|borrel|toast|koek|chocola|\bdrop\b|snoep|wafel|bonbon|haribo|noten|nootjes|popcorn|mentos|kauwgom|crackers|stengels|lonka/],
    ['maaltijd', /maaltijd|salade|soep|sushi|loempia|verspakket/],
    ['brood', /brood|baguette|oliebol|croissant|bollen\b|beignet|taart|cake|gebak|stol\b/],
    ['vers', /gehakt|\bkip|vlees|biefstuk|worst|ham\b|spek|zalm|\bvis\b|garnal|kibbeling|kaas|\brib|steak|varken|rund|kalkoen|filet|rollade|salami|knaks|hamburger|braten|carpaccio|shoarma|schnitzel|gourmet|burger/],
    ['zuivel', /melk|yoghurt|kwark|\bvla\b|\broom|boter|eieren|skyr|dessert/],
    ['groente', /appel|peren|banaan|bananen|druiven|\bsla\b|tomaat|tomaten|paprika|komkommer|aardappel|kriel|mandarijn|sinaasappel|avocado|citroen|mango|ananas|groente|broccoli|wortel|uien|champignon|bessen|aardbei|meloen|grapefruit|spruit|reinet|pruim|kool|prei\b|witlof|spinazie|framboz|kiwi|peer\b/],
    ['voorraad', /pasta|rijst|saus|olie|meel|suiker|jam\b|muesli|cornflakes|bonen|augurk/],
  ];
  const BIJ_AFDELING = { groente: 'groente', brood: 'brood', vers: 'vers', zuivel: 'zuivel', voorraad: 'voorraad',
    dranken: 'drinken', huishouden: 'huis', diepvries: 'diepvries', snoep: 'snoep', overig: 'overig' };

  function van(aanbod) {
    const naam = aanbod.naam.toLowerCase();
    const groep = (aanbod.groep || '').toLowerCase();
    if (ALCOHOL.test(naam)) return 'alcohol';
    return GROEP.find(([patroon]) => patroon.test(groep))?.[1]
      || NAAM.find(([, patroon]) => patroon.test(naam))?.[0]
      || BIJ_AFDELING[Afdelingen.van({ naam: aanbod.naam })];
  }
  return { LIJST, van };
})();

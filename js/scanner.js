// Streepjescode scannen. De naam komt uit wat eerder gescand is, anders uit Open Food Facts
// en zijn zusterlijsten voor verzorging en andere spullen (daarheen gaat alleen het nummer). lijst.codes: { "8710...": { naam, updatedAt } }
(() => {
  const BRONNEN = ['openfoodfacts', 'openbeautyfacts', 'openproductsfacts'].map(n => `https://world.${n}.org/api/v2/product/`);
  let stroom = null;
  let ronde = 0;                                   // hoogt op bij stoppen: oude scans doen dan niets meer
  let code = '';

  function stop() {
    ronde += 1;
    stroom?.getTracks().forEach(t => t.stop());
    stroom = null;
  }
  const meld = tekst => { $('scan-melding').textContent = tekst; };

  async function start() {
    stop();
    const deze = ronde;
    $('scan-uit').hidden = true;
    $('scan-beeld').hidden = false;
    if (!$('scanner').open) $('scanner').showModal();
    if (!('BarcodeDetector' in window)) {
      $('scan-beeld').hidden = true;
      return meld('Deze browser kan niet scannen. Op een Android-telefoon in Chrome werkt het wel.');
    }
    meld('Camera openen…');
    try {
      const nieuw = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      if (deze !== ronde) return nieuw.getTracks().forEach(t => t.stop());
      stroom = nieuw;
      $('scan-beeld').srcObject = stroom;
      await $('scan-beeld').play();
    } catch {
      $('scan-beeld').hidden = true;
      return meld('Geen toegang tot de camera. Sta die toe bij de instellingen van de site.');
    }
    meld('Richt op de streepjescode');
    const lezer = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'] });
    while (deze === ronde) {
      let gevonden = [];
      try { gevonden = await lezer.detect($('scan-beeld')); } catch { /* nog geen beeld */ }
      if (gevonden.length && deze === ronde) return gelezen(gevonden[0].rawValue);
      await new Promise(r => setTimeout(r, 250));
    }
  }

  // De eerste lijst die het product kent. Alleen als geen enkele antwoordt, is opzoeken mislukt.
  async function zoekNaam(nummer) {
    let fout = null;
    let antwoorden = 0;
    for (const bron of BRONNEN) {
      try {
        const antwoord = await fetch(bron + encodeURIComponent(nummer) + '?fields=product_name_nl,product_name,brands');
        if (antwoord.status !== 404 && !antwoord.ok) throw new Error('HTTP ' + antwoord.status);
        antwoorden += 1;
        const p = antwoord.ok ? (await antwoord.json()).product || {} : {};
        const naam = (p.product_name_nl || p.product_name || '').trim();
        const merk = (p.brands || '').split(',')[0].trim();
        if (naam) return (merk && !naam.toLowerCase().includes(merk.toLowerCase()) ? merk + ' ' + naam : naam).slice(0, 60);
      } catch (e) { fout = e; }
    }
    if (!antwoorden && fout) throw fout;
    return '';
  }

  async function gelezen(nummer) {
    stop();
    code = nummer;
    navigator.vibrate?.(80);
    $('scan-beeld').hidden = true;
    meld('Opzoeken…');
    let naam = lijst.codes?.[nummer]?.naam || '';
    let uitleg = '';
    if (!naam) {
      try {
        naam = await zoekNaam(nummer);
        if (!naam) uitleg = 'Onbekend product. Typ de naam één keer, daarna herkent de app het.';
      } catch {
        uitleg = 'Opzoeken lukte niet. Typ de naam zelf.';
      }
    }
    if (!$('scanner').open) return;
    meld(uitleg);
    $('scan-naam').value = naam;
    vulPrijs();
    $('scan-uit').hidden = false;
    if (!naam) $('scan-naam').focus();
  }
  // Is dit eerder gekocht, dan staat de prijs er al.
  function vulPrijs() {
    const slug = Samenvoegen.slug($('scan-naam').value.trim() || '-');
    const eerder = lijst.items.filter(i => Samenvoegen.slug(i.naam) === slug).sort((a, b) => b.updatedAt - a.updatedAt)[0];
    const prijs = eerder ? Winkels.prijs(eerder) : null;
    $('scan-prijs').value = prijs == null ? '' : Winkels.getal(prijs);
  }

  $('scan-knop').onclick = start;
  $('scan-nog').onclick = start;
  $('scan-naam').onchange = vulPrijs;
  $('scan-dicht').onclick = () => $('scanner').close();
  $('scanner').onclose = stop;
  document.addEventListener('visibilitychange', () => { if (document.hidden && $('scanner').open) $('scanner').close(); });

  $('scan-form').onsubmit = e => {
    e.preventDefault();
    const naam = $('scan-naam').value.trim().replace(/\s+/g, ' ');
    const prijs = Winkels.leesPrijs($('scan-prijs').value);
    if (!naam) return meld('Vul een naam in.');
    if (Number.isNaN(prijs)) return meld('Vul de prijs in als 1,29.');
    lijst.codes = { ...lijst.codes, [code]: { naam, updatedAt: later(lijst.codes?.[code]?.updatedAt) } };
    const winkel = filter;
    const item = voegToe(naam);
    const verandering = {};
    if (winkel && !item.winkel) verandering.winkel = winkel;
    else toonWinkel(item.winkel || '');
    if (prijs != null && prijs !== Winkels.prijs(item)) Object.assign(verandering, { prijs, actieTot: '' });
    if (Object.keys(verandering).length) wijzig(item.id, verandering);
    else bewaar();
    if ('prijs' in verandering) Prijzen.noteer(naam, prijs, item.winkel);
    if ('prijs' in verandering) bewaar();
    $('scan-uit').hidden = true;
    meld('✓ ' + naam + ' staat op de lijst.');
  };
})();

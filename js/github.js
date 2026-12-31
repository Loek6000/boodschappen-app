// Lezen en schrijven in de privé-repository via de GitHub Contents API.
const GitHub = (() => {
  async function vraag(inlog, pad, opties = {}, ruw = false) {
    const antwoord = await fetch(`https://api.github.com/repos/${encodeURIComponent(inlog.gebruiker)}/${CONFIG.repo}/contents/${pad}`, {
      ...opties,
      cache: 'no-store',
      headers: {
        Authorization: 'Bearer ' + inlog.token,
        Accept: ruw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
      },
    });
    if (!antwoord.ok) throw Object.assign(new Error('GitHub ' + antwoord.status), { status: antwoord.status });
    return ruw ? antwoord.blob() : antwoord.json();
  }

  const naarBase64 = async blob => {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let tekst = '';
    for (const b of bytes) tekst += String.fromCharCode(b);
    return btoa(tekst);
  };
  const uitBase64 = b64 => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\s/g, '')), t => t.charCodeAt(0)));

  // Bestaat het bestand nog niet, dan is er ook nog geen sha.
  async function leesLijst(inlog) {
    try {
      const b = await vraag(inlog, 'items.json');
      return { sha: b.sha, data: JSON.parse(uitBase64(b.content)) };
    } catch (e) {
      if (e.status === 404) return { sha: null, data: { items: [], fotos: {} } };
      throw e;
    }
  }

  async function schrijf(inlog, pad, blob, sha, bericht) {
    const inhoud = { message: bericht, content: await naarBase64(blob) };
    if (sha) inhoud.sha = sha;
    return vraag(inlog, pad, { method: 'PUT', body: JSON.stringify(inhoud) });
  }

  const schrijfLijst = (inlog, data, sha) =>
    schrijf(inlog, 'items.json', new Blob([JSON.stringify(data, null, 1)]), sha, 'Lijst bijgewerkt');

  async function schrijfFoto(inlog, slug, blob) {
    const pad = `images/${slug}.webp`;
    let sha = null;
    try { sha = (await vraag(inlog, pad)).sha; } catch (e) { if (e.status !== 404) throw e; }
    await schrijf(inlog, pad, blob, sha, 'Foto ' + slug);
  }

  const leesFoto = (inlog, slug) => vraag(inlog, `images/${slug}.webp`, {}, true);

  const leesAanbiedingen = async inlog => JSON.parse(await (await vraag(inlog, 'aanbiedingen.json', {}, true)).text());

  return { leesLijst, schrijfLijst, schrijfFoto, leesFoto, leesAanbiedingen };
})();

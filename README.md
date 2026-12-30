# Boodschappen

Een boodschappenlijst voor telefoon en pc, met plaatjes. De lijst wordt via GitHub gelijk gehouden.

- **Deze repository (openbaar):** alleen de code. Geen gegevens, geen tokens.
- **`boodschappen-data` (privé):** je lijst (`items.json`) en je foto's (`images/`).

## Eenmalig instellen

### 1. De twee repositories
1. Maak op GitHub `boodschappen-app` (Public) en zet deze code erin.
2. Maak `boodschappen-data` (**Private**) en vink "Add a README file" aan.

### 2. Pages aanzetten
In `boodschappen-app`: **Settings → Pages → Deploy from a branch → `main` / root → Save**.
De app staat daarna op `https://<jouw-naam>.github.io/boodschappen-app/`.

### 3. Een token maken
1. Ga naar <https://github.com/settings/personal-access-tokens/new>.
2. **Token name:** `boodschappen`.
3. **Expiration:** kies bijvoorbeeld 1 jaar. Daarna maak je een nieuw token.
4. **Repository access:** *Only select repositories* → `boodschappen-data`.
5. **Permissions → Repository permissions → Contents:** *Read and write*.
6. **Generate token** en kopieer het. Je ziet het maar één keer.

Zet het token nooit in een bestand in een repository en stuur het niet in een chat.

### 4. Token in de app
Open de app, tik op ⚙️, vul je GitHub-naam en het token in en tik op **Opslaan**.
Doe dit op elk apparaat.

### 5. Op de telefoon zetten
Open het adres in Chrome, tik op **⋮ → Toevoegen aan startscherm → Installeren**.

## Gebruiken
- Typ onderaan wat je nodig hebt en tik op **+**.
- Tik op een plaatje om het af te vinken. Tik nog eens om het terug te zetten.
- **−** en **+** veranderen het aantal.
- **⋯** op een product: eigen foto maken of kiezen, foto weghalen, of het product van de lijst halen.
  Een foto hoort bij de productnaam, dus de volgende keer staat hij er meteen.
- Bekende producten krijgen vanzelf een plaatje. De rest toont de eerste letter.
- Zonder internet werkt alles door; het wordt later verstuurd.

## Updates
Staat er een nieuwe versie online, dan komt er een melding met **Nu vernieuwen**.

Voor wie de code aanpast:

```
python gereedschap/versie.py 1.1
python tests/proef.py
git commit -am "..." && git push
```

`tests/proef.py` test het samenvoegen met twee apparaten tegen een nagebootste GitHub.
Het vraagt Playwright (`pip install playwright`) en Microsoft Edge.
Vaste plaatjes bij producten staan in `js/emoji.js`.

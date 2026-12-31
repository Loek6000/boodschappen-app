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
- **✏️** op een product: naam, prijs, winkel en plaatje aanpassen (eigen foto of een vast plaatje).
  Een foto hoort bij de productnaam, dus de volgende keer staat hij er meteen.
- Bovenaan staat het totaal, per winkel. Met de winkelknoppen kies je van welke winkel je de lijst ziet.
- Bij ✏️ kun je per product en per winkel de plek bijstellen (1 = ingang, 8 = kassa).
- De lijst staat per zone, op volgorde van je looproute. Met **🧭 Route door de winkel** pas je die per winkel aan.
- Is een product ergens in de reclame, dan zie je dat op de tegel. Tik erop voor de winkels en datums.
- Het tabblad **📈 Prijzen** toont per product hoe jouw ingevulde prijzen veranderen. Actieprijzen tellen niet mee.
- Bij ⚙️ kies je grote of kleine tegels.
- **📷** scant een streepjescode (Android, Chrome). De naam komt uit Open Food Facts en zijn zusterlijsten; onbekende typ je één keer.
- Bekende producten krijgen vanzelf een plaatje. De rest toont de eerste letter.
- Zonder internet werkt alles door; het wordt later verstuurd.

## Aanbiedingen
Het tabblad **🏷️ Aanbiedingen** toont Albert Heijn, Jumbo, Lidl, Dirk, Aldi en Sahan (de actiepagina van sahan.nl, zonder einddatums). Van Vomar en Plus is er
alleen een knop naar de folder. Met **+** zet je een aanbieding op de lijst. Drank met alcohol laat de app niet zien.

Bovenaan het tabblad kies je **Boodschappen** of **Non-food**. Non-food is het gereedschap, keukenspul, kleding en
dergelijke uit de non-foodfolder van Lidl, alleen wat ook in de winkel ligt, gesorteerd op de dag dat het ingaat.

GitHub haalt ze twee keer per dag op (`.github/workflows/aanbiedingen.yml`) en zet ze in de tak `gegevens`.
Iedereen die de app opent ziet ze, ook zonder GitHub. Met de hand verversen: tabblad **Actions → Aanbiedingen →
Run workflow**. Het is geen officiële koppeling; verandert een winkel zijn site, dan kan die winkel uitvallen.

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

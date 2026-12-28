# Živly

Hra pro dva týmy s hrdiny z českých pověstí. Zápas končí, když jeden tým přijde o poslední věž, nebo když vyprší čas.

- **Klasický režim:** 5 na 5, tři linky, tři věže na tým, nejvýš 21 minut, den a noc po 3 minutách.
- **Rychlý režim:** 2 na 2, jedna linka, jedna silnější věž na tým, nejvýš 8 minut, den a noc po 90 sekundách. Přepíná ho hostitel v lobby.

Když vyprší čas, vyhrává tým s více stojícími věžemi. Při shodě rozhodují zabití, potom zbývající zdraví věží, a jinak je remíza. Srdce v základně se zničit nedá.

## Pravidla navíc

- **Noc:** tým vidí nepřátele jen poblízku svých hrdinů, věží a jednotek. Kdo útočí nebo kouzlí, na chvíli se prozradí. Hejkal, Světlonoš a Bílá paní jsou silnější v noci, Polednice ve dne. Skryté nepřátele server hráčům vůbec neposílá a boti o nich nevědí.
- **Kombinace živlů:** když dva hrdinové různých živlů zasáhnou kouzlem stejného hrdinu nebo příšeru do 3,5 s, vznikne ohnivá bouře, led, pára, bahno, láva, nebo písečná bouře.
- **Příšery:** z řeky vylézá ve dne tříhlavá saň, v noci Černobog. Kdo příšeru porazí, tomu jde pomáhat bořit věže.
- **Vylepšení:** na 3., 6. a 9. levelu si hráč vybírá jedno ze tří (klávesy 7, 8, 9).
- **Události:** povodeň, bouřka a v noci bludičky.

Režimy, kombinace, vylepšení, události i tituly se ladí v `shared/data.js` (`MODES`, `COMBOS`, `PERKS`, `EVENTS`, `TITLES`).

## Vývoj

    npm install
    npm run build
    npm start          # http://localhost:7777
    npm test           # pravidla a síť pro 10 hráčů
    node test/balance.mjs 20         # 20 zápasů botů: délka hry a úspěšnost hrdinů
    node test/balance.mjs 20 quick   # totéž v rychlém režimu

- `shared/data.js` má všechny hodnoty hrdinů, kouzel, věží a levelů. Vyvážení se ladí tady.
- `shared/map.js` je mapa, překážky a hledání cesty.
- `server/sim.js` je simulace zápasu, `server/extras.js` noc, kombinace, příšery, vylepšení a události, `server/bots.js` boti, `server/server.js` lobby a síť.
- `client/` je hra v prohlížeči (Three.js), `app/main.js` obal pro Mac (Electron).

- `client/pack/` jsou hotové modely a textury. `tools/heroes.py` a `tools/towers.py` je umí vytvořit znovu v Pythonu s balíčkem `bpy` (Blender). Potřebují data z repozitáře makehumancommunity/mpfb2, cesta k nim je v proměnné `D` v `tools/body.py`.

## Hraní přes internet

Server je obyčejný proces Node.js 20 nebo novější. Po `npm run build` stačí na server nahrát složku `dist` a spustit:

    PORT=7777 node dist/server.cjs

Hráči pak otevřou adresu serveru v prohlížeči, nebo ji zadají v aplikaci v části Připojit se ke kamarádovi. Za HTTPS proxy musí být povolené WebSockety a v aplikaci se adresa píše i s `https://`.

Server nemá hesla ani účty. Kdo zná adresu, může se připojit.

## Licence použitých částí

Modely a textury popisuje LICENCE-MODELY.md. Electron (MIT), Three.js (MIT), N8AO (CC0), postprocessing (Zlib), ws (MIT), ikony Lucide (ISC), písma Grenze Gotisch a Alegreya Sans (SIL OFL).

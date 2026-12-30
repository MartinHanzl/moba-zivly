// Herní data sdílená serverem a klientem. Tady se ladí vyvážení hry.
export const PORT = 7777;
export const TEAM_SIZE = 5;
export const MAX_LEVEL = 10;
// kumulativní zkušenosti potřebné na level 1..10
export const XP = [0, 130, 340, 640, 1040, 1550, 2170, 2900, 3750, 4700];
// délka zápasu a střídání dne a noci v sekundách
export const MATCH_TIME = 21 * 60;
export const PHASE_TIME = 3 * 60;
// Klasický zápas a rychlý režim. boss/event = první výskyt, bossEvery/eventEvery = rozestup v sekundách.
export const MODES = {
  full: { name: 'Klasický', about: '5 na 5, tři linky, 21 minut', team: 5, time: MATCH_TIME, phase: PHASE_TIME, lanes: [0, 1, 2], tower: 1, xp: 1, respawn: 1, boss: 150, bossEvery: 165, bossHp: 1, event: 100, eventEvery: 75 },
  quick: { name: 'Rychlý', about: '2 na 2, jedna linka, 8 minut', team: 2, time: 8 * 60, phase: 90, lanes: [1], tower: 1.5, xp: 1.9, respawn: 0.7, boss: 100, bossEvery: 110, bossHp: 0.6, event: 60, eventEvery: 50 },
};
export const isNight = (t, phase = PHASE_TIME) => Math.floor(t / phase) % 2 === 1;
// 0 = den, 1 = noc; po začátku každé fáze se světlo 10 s plynule mění
export function nightAt(t, phase = PHASE_TIME) {
  if (t < phase) return 0;
  const k = Math.min(1, (t % phase) / 10), s = k * k * (3 - 2 * k);
  return isNight(t, phase) ? s : 1 - s;
}
export const TEAMS = [
  { name: 'Úsvit', color: '#f0b445' },
  { name: 'Soumrak', color: '#a07cf0' },
];
export const RANKS = [4, 4, 2]; // max. úroveň Q, W, R
export const KEYS = ['Q', 'W', 'R'];

export const ELEMENTS = {
  fire: { name: 'Oheň', color: '#ff7a33' },
  water: { name: 'Voda', color: '#3fa9f5' },
  earth: { name: 'Země', color: '#a8b545' },
  air: { name: 'Vzduch', color: '#a9ecdf' },
};
/* Druhy schopností (k):
   bolt  – střela v přímce (r = výbuch, pierce = projde všemi)
   crack – okamžitý zásah v přímce (delay = zpoždění)
   zone  – oblast na zemi (delay, dur, tick; follow = drží se hrdiny)
   nova  – okamžitý zásah kolem hrdiny
   dash  – přesun (blink = skok bez zásahu cestou)
   buff  – posílení sebe
   Efekty: dmg, heal, shield, slow [podíl, sekundy], stun, root, push, pull, haste [podíl, sekundy], rush [podíl, sekundy] */
// Hrdinové jsou jen dvojího druhu: na blízko a na dálku. Všichni stejného druhu mají stejný dosah útoku.
export const MELEE = 2.4, RANGED = 9, reachName = h => (h.range > MELEE ? 'Na dálku' : 'Na blízko');
export const HEROES = {
  // ───────── OHEŇ
  rarach: {
    name: 'Rarach', el: 'fire', about: 'Ničivá kouzla na dálku, ale málo vydrží.',
    hp: [560, 70], mp: [340, 35], dmg: [46, 4], range: RANGED, speed: 7.2, as: 1.25, shot: 15,
    passive: { id: 'burn', name: 'Žhavý dech', desc: 'Útoky i kouzla zapálí cíl na 3 s za {v} poškození za sekundu.', v: l => 3 + 1.5 * l },
    ab: [
      { name: 'Ohnivá koule', k: 'bolt', aim: 'line', desc: 'Vybuchne o prvního nepřítele a zraní i ty kolem něj.', cd: [7, 7, 6.5, 6], mp: [70, 75, 80, 85], range: 16, w: 1.1, sp: 22, r: 2.6, dmg: [90, 140, 190, 240] },
      { name: 'Kruh plamenů', k: 'zone', aim: 'area', desc: 'Zapálí zem na 4 s.', cd: [13, 12, 11, 10], mp: [90, 95, 100, 105], range: 12, r: 4, dur: 4, tick: 0.5, dmg: [16, 25, 34, 43] },
      { name: 'Meteor', k: 'zone', aim: 'area', desc: 'Po chvíli dopadne z nebe a omráčí všechny v oblasti.', cd: [80, 60], mp: [170, 200], range: 18, r: 6, delay: 1.1, dmg: [320, 520], stun: [1.2, 1.2] },
    ],
  },
  svetlonos: {
    name: 'Světlonoš', el: 'fire', about: 'Útočí z dálky a nejvíc ubližuje běžnými útoky.',
    hp: [550, 66], mp: [290, 27], dmg: [50, 6], range: RANGED, speed: 7.2, as: 1.15, shot: 22,
    passive: { id: 'third', name: 'Trojitý plamen', desc: 'Každý třetí útok způsobí navíc {v} poškození.', v: l => 16 + 5 * l },
    ab: [
      { name: 'Bludné světlo', k: 'bolt', aim: 'line', pierce: 1, desc: 'Proletí všemi v cestě a zpomalí je.', cd: [9, 8.5, 8, 7.5], mp: [65, 70, 75, 80], range: 14, w: 1.2, sp: 20, dmg: [70, 110, 150, 190], slow: [0.3, 1.5] },
      { name: 'Vzplanutí', k: 'buff', aim: 'self', desc: 'Na čas výrazně zrychlí tvoje útoky.', cd: [15, 14, 13, 12], mp: [60, 60, 60, 60], rush: [[0.4, 4], [0.55, 4], [0.7, 4.5], [0.85, 5]] },
      { name: 'Sluneční paprsek', k: 'crack', aim: 'line', desc: 'Po krátkém nabití prožehne dlouhý pruh mapy.', cd: [75, 58], mp: [160, 190], range: 38, w: 2.6, delay: 0.7, dmg: [330, 540] },
    ],
  },
  ohnivec: {
    name: 'Ohnivec', el: 'fire', about: 'Vrhá se do boje zblízka a sílí, když je zraněný.',
    hp: [720, 95], mp: [280, 26], dmg: [57, 5.5], range: MELEE, speed: 7.7, as: 1.25, shot: 0,
    passive: { id: 'rage', name: 'Bílý žár', desc: 'Čím méně má zdraví, tím víc zraňuje. Nejvýš o {v} %.', v: l => 20 + 3 * l },
    ab: [
      { name: 'Žhavý výpad', k: 'dash', aim: 'line', desc: 'Prořítí se vpřed a popálí všechny v cestě.', cd: [11, 10, 9, 8], mp: [60, 65, 70, 75], range: 8, w: 1.7, dmg: [70, 110, 150, 190] },
      { name: 'Plamenný plášť', k: 'zone', aim: 'self', follow: 1, desc: 'Získáš štít a 4 s spaluješ všechny kolem sebe.', cd: [14, 13, 12, 11], mp: [75, 80, 85, 90], r: 3.8, dur: 4, tick: 0.5, dmg: [13, 20, 27, 34], shield: [70, 110, 150, 190] },
      { name: 'Výheň', k: 'zone', aim: 'self', follow: 1, desc: 'Na 5 s se změníš v živou pec. Ničíš okolí a část způsobeného poškození tě léčí.', cd: [85, 65], mp: [150, 180], r: 6, dur: 5, tick: 0.5, dmg: [38, 62], leech: 0.35, haste: [[0.25, 5], [0.25, 5]] },
    ],
  },
  // ───────── VODA
  vodnik: {
    name: 'Vodník', el: 'water', about: 'Léčí spojence a odplavuje nepřátele.',
    hp: [620, 78], mp: [360, 38], dmg: [42, 3.5], range: RANGED, speed: 7.1, as: 1.3, shot: 14,
    passive: { id: 'pond', name: 'Síla tůně', desc: 'Mimo boj se léčí o {v} % zdraví za sekundu. V řece dvakrát tolik a je tam rychlejší.', v: l => +(1 + 0.12 * l).toFixed(1) },
    ab: [
      { name: 'Ledová vlna', k: 'bolt', aim: 'line', pierce: 1, desc: 'Projde všemi v cestě a zpomalí je.', cd: [8, 8, 7.5, 7], mp: [75, 80, 85, 90], range: 13, w: 1.8, sp: 18, dmg: [75, 120, 165, 210], slow: [0.4, 2] },
      { name: 'Živá voda', k: 'zone', aim: 'area', desc: 'Vyléčí tebe a všechny spojence v oblasti.', cd: [14, 13, 12, 11], mp: [95, 105, 115, 125], range: 10, r: 5, heal: [90, 140, 190, 240] },
      { name: 'Potopa', k: 'bolt', aim: 'line', pierce: 1, desc: 'Obrovská vlna odnese a zpomalí všechny nepřátele.', cd: [85, 65], mp: [170, 200], range: 26, w: 6, sp: 17, dmg: [250, 400], push: 7, slow: [0.5, 2.5] },
    ],
  },
  rusalka: {
    name: 'Rusalka', el: 'water', about: 'Drží nepřátele na místě, aby je tým dorazil.',
    hp: [560, 70], mp: [350, 37], dmg: [44, 4], range: RANGED, speed: 7.2, as: 1.3, shot: 15,
    passive: { id: 'chill', name: 'Studený dotek', desc: 'Běžné útoky zpomalí cíl o {v} % na 1 s.', v: l => 12 + 2 * l },
    ab: [
      { name: 'Vodní bublina', k: 'bolt', aim: 'line', desc: 'Uvězní prvního zasaženého nepřítele.', cd: [12, 11.5, 11, 10], mp: [85, 90, 95, 100], range: 13, w: 1.2, sp: 17, dmg: [70, 110, 150, 190], stun: [1.1, 1.3, 1.5, 1.7] },
      { name: 'Hustá mlha', k: 'zone', aim: 'area', desc: 'Na 4 s zraňuje a zpomaluje všechny uvnitř.', cd: [13, 12, 11, 10], mp: [85, 90, 95, 100], range: 11, r: 4.8, dur: 4, tick: 0.5, dmg: [14, 22, 30, 38], slow: [0.35, 0.7] },
      { name: 'Hlubina', k: 'zone', aim: 'area', desc: 'Otevře vodní vír, který 3 s vtahuje nepřátele doprostřed.', cd: [85, 65], mp: [170, 200], range: 13, r: 6.5, dur: 3, tick: 0.5, dmg: [55, 88], pull: 3.4 },
    ],
  },
  mlok: {
    name: 'Mlok', el: 'water', about: 'Houževnatý tvor, který se skoro nedá dorazit.',
    hp: [800, 106], mp: [290, 28], dmg: [56, 5], range: MELEE, speed: 7.6, as: 1.35, shot: 0,
    passive: { id: 'regrow', name: 'Dorůstání', desc: 'Každou sekundu si doplní {v} % chybějícího zdraví, i v boji.', v: l => +(0.8 + 0.12 * l).toFixed(1) },
    ab: [
      { name: 'Švih ocasem', k: 'nova', aim: 'self', desc: 'Zraní a odhodí všechny kolem.', cd: [9, 8.5, 8, 7], mp: [65, 70, 75, 80], r: 4.2, dmg: [75, 120, 165, 210], push: 3 },
      { name: 'Ledový krunýř', k: 'buff', aim: 'self', desc: 'Na 5 s získáš štít a zrychlíš.', cd: [15, 14, 13, 12], mp: [70, 75, 80, 85], shield: [100, 160, 225, 290], haste: [[0.2, 3], [0.2, 3], [0.25, 3], [0.25, 3]] },
      { name: 'Příboj', k: 'dash', aim: 'area', blink: 1, desc: 'Skočí na místo a dopadem omráčí všechny kolem.', cd: [85, 65], mp: [150, 180], range: 14, r: 6, dmg: [260, 420], stun: [1.4, 1.7] },
    ],
  },
  // ───────── ZEMĚ
  krakonos: {
    name: 'Krakonoš', el: 'earth', about: 'Pán hor. Hodně vydrží a omračuje celé skupiny.',
    hp: [800, 108], mp: [290, 28], dmg: [57, 5.2], range: MELEE, speed: 7.6, as: 1.35, shot: 0,
    passive: { id: 'granite', name: 'Žulová hruď', desc: 'Snižuje veškeré přijaté poškození o {v} %.', v: l => 8 + 1.2 * l },
    ab: [
      { name: 'Skalní trhlina', k: 'crack', aim: 'line', desc: 'Zem se rozestoupí a omráčí nepřátele v přímce.', cd: [11, 10.5, 10, 9], mp: [80, 85, 90, 95], range: 10, w: 1.5, dmg: [80, 130, 180, 230], stun: [1, 1.2, 1.4, 1.6] },
      { name: 'Kamenná kůže', k: 'buff', aim: 'self', desc: 'Na 5 s získáš silný štít.', cd: [15, 14, 13, 12], mp: [70, 75, 80, 85], shield: [110, 180, 250, 320] },
      { name: 'Zemětřesení', k: 'zone', aim: 'self', follow: 1, desc: 'Omráčí okolí a pak ho 3 s drtí a zpomaluje.', cd: [90, 70], mp: [160, 190], r: 8, dur: 3, tick: 1, dmg: [75, 125], stun1: 1, slow: [0.4, 1.2] },
    ],
  },
  hejkal: {
    name: 'Hejkal', el: 'earth', about: 'Vládce lesa. Přepadává z houští a svazuje kořeny.',
    hp: [640, 82], mp: [310, 31], dmg: [50, 5], range: RANGED, speed: 7.3, as: 1.25, shot: 17,
    passive: { id: 'forest', name: 'Lesní muž', desc: 'Mimo linky je o {v} % rychlejší.', v: l => 12 + 2 * l },
    ab: [
      { name: 'Kořeny', k: 'bolt', aim: 'line', desc: 'Prvního nepřítele přikovají k zemi. Kouzlit ale může dál.', cd: [11, 10.5, 10, 9], mp: [75, 80, 85, 90], range: 13, w: 1.2, sp: 19, dmg: [80, 125, 170, 215], root: [1.4, 1.6, 1.8, 2] },
      { name: 'Trnité houští', k: 'zone', aim: 'area', desc: 'Na 4 s vyroste houští, které zraňuje a zpomaluje.', cd: [13, 12, 11, 10], mp: [80, 85, 90, 95], range: 10, r: 4.2, dur: 4, tick: 0.5, dmg: [15, 24, 33, 42], slow: [0.3, 0.7] },
      { name: 'Zahejkání', k: 'nova', aim: 'self', desc: 'Strašlivý křik zraní a omráčí všechny v širokém okolí.', cd: [90, 70], mp: [160, 190], r: 8.5, dmg: [260, 430], stun: [1.4, 1.7] },
    ],
  },
  permonik: {
    name: 'Permoník', el: 'earth', about: 'Horník s výbušninami. Nejrychleji bourá věže.',
    hp: [600, 76], mp: [320, 32], dmg: [48, 4.5], range: RANGED, speed: 7.1, as: 1.25, shot: 15,
    passive: { id: 'miner', name: 'Kopáč', desc: 'Věžím způsobuje o {v} % větší poškození.', v: l => 25 + 3 * l },
    ab: [
      { name: 'Nálož', k: 'zone', aim: 'area', desc: 'Hodí nálož, která po chvilce vybuchne.', cd: [7, 7, 6.5, 6], mp: [70, 75, 80, 85], range: 13, r: 3.4, delay: 0.65, dmg: [95, 150, 205, 260] },
      { name: 'Podkop', k: 'dash', aim: 'area', blink: 1, desc: 'Zmizí pod zem, vynoří se jinde a zraní okolí.', cd: [15, 14, 13, 11], mp: [70, 70, 70, 70], range: 9, r: 3, dmg: [50, 80, 110, 140] },
      { name: 'Zával', k: 'zone', aim: 'area', desc: 'Čtyři sekundy padá do oblasti kamení a zpomaluje.', cd: [80, 62], mp: [170, 200], range: 16, r: 7, delay: 0.5, dur: 4, tick: 1, dmg: [95, 155], slow: [0.35, 1.2] },
    ],
  },
  // ───────── VZDUCH
  meluzina: {
    name: 'Meluzína', el: 'air', about: 'Rychlá jako vítr a umí se dostat pryč.',
    hp: [560, 70], mp: [300, 29], dmg: [49, 5], range: RANGED, speed: 7.7, as: 1.05, shot: 20,
    passive: { id: 'evade', name: 'Neuchopitelná', desc: 'S pravděpodobností {v} % se vyhne běžnému útoku.', v: l => Math.round(8 + 1.2 * l) },
    ab: [
      { name: 'Větrná čepel', k: 'bolt', aim: 'line', pierce: 1, desc: 'Rychlý řez, který projde všemi v cestě.', cd: [6, 6, 5.5, 5], mp: [60, 65, 70, 75], range: 14, w: 1.2, sp: 28, dmg: [80, 125, 170, 215] },
      { name: 'Poryv', k: 'dash', aim: 'line', desc: 'Přeletí kousek dopředu, zraní všechny v cestě a zrychlí.', cd: [12, 11, 10, 9], mp: [60, 60, 60, 60], range: 9, w: 1.6, dmg: [50, 85, 120, 155], haste: [[0.3, 2], [0.3, 2], [0.3, 2], [0.3, 2]] },
      { name: 'Větrný vír', k: 'zone', aim: 'area', drift: 2.2, desc: 'Vír pomalu putuje vpřed a vtahuje nepřátele do sebe.', cd: [80, 60], mp: [170, 200], range: 10, r: 6, dur: 3.5, tick: 0.5, dmg: [48, 78], pull: 3 },
    ],
  },
  polednice: {
    name: 'Polednice', el: 'air', about: 'Zjeví se, udeří srpem a dorazí oslabené.',
    hp: [690, 92], mp: [290, 28], dmg: [60, 6.5], range: MELEE, speed: 8, as: 1.15, shot: 0,
    passive: { id: 'leech', name: 'Žízeň', desc: 'Běžné útoky ji léčí o {v} % způsobeného poškození.', v: l => 12 + 1.3 * l },
    ab: [
      { name: 'Srp', k: 'nova', aim: 'self', desc: 'Sekne kolem sebe.', cd: [7, 6.5, 6, 5], mp: [55, 60, 65, 70], r: 3.8, dmg: [80, 125, 170, 215] },
      { name: 'Mihotání', k: 'dash', aim: 'area', blink: 1, desc: 'Přenese se na místo a na chvíli zrychlí útoky.', cd: [13, 12, 11, 9], mp: [60, 60, 60, 60], range: 8, rush: [[0.3, 2.5], [0.4, 2.5], [0.5, 2.5], [0.6, 2.5]] },
      { name: 'Pravé poledne', k: 'zone', aim: 'area', desc: 'Úder zraní tím víc, čím méně zdraví cíli zbývá. Nejvýš dvojnásobně.', cd: [75, 55], mp: [150, 180], range: 9, r: 3.6, delay: 0.45, dmg: [260, 420], execute: 1 },
    ],
  },
  bilapani: {
    name: 'Bílá paní', el: 'air', about: 'Chrání spojence a odhání nepřátele.',
    hp: [600, 76], mp: [360, 38], dmg: [44, 4], range: RANGED, speed: 7.2, as: 1.3, shot: 15,
    passive: { id: 'aura', name: 'Tichá přítomnost', desc: 'Sobě a blízkým spojencům doplňuje {v} many za sekundu.', v: l => +(1.5 + 0.3 * l).toFixed(1) },
    ab: [
      { name: 'Mrazivý závan', k: 'bolt', aim: 'line', pierce: 1, desc: 'Odstrčí a zpomalí všechny v cestě.', cd: [10, 9.5, 9, 8], mp: [75, 80, 85, 90], range: 12, w: 2, sp: 20, dmg: [70, 110, 150, 190], push: 3.5, slow: [0.25, 1.5] },
      { name: 'Závoj', k: 'zone', aim: 'area', desc: 'Spojencům v oblasti dá na 5 s štít a zrychlí je.', cd: [15, 14, 13, 12], mp: [90, 95, 100, 105], range: 10, r: 5, shield: [80, 125, 170, 215], haste: [[0.2, 2], [0.2, 2], [0.25, 2], [0.25, 2]] },
      { name: 'Bouře', k: 'zone', aim: 'area', desc: 'Pět sekund bijí do oblasti blesky a zpomalují.', cd: [85, 65], mp: [170, 200], range: 14, r: 7, dur: 5, tick: 0.5, dmg: [40, 64], slow: [0.3, 0.7] },
    ],
  },
};
// Denní doba: kdo má kdy navrch
HEROES.hejkal.dn = { night: true, speed: 0.1, text: 'V noci je o 10 % rychlejší.' };
HEROES.svetlonos.dn = { night: true, dmg: 0.1, sight: 5, text: 'V noci vidí dál a zraňuje o 10 % víc.' };
HEROES.bilapani.dn = { night: true, dmg: 0.15, text: 'V noci zraňuje o 15 % víc.' };
HEROES.polednice.dn = { night: false, dmg: 0.12, text: 'Ve dne zraňuje o 12 % víc.' };

// Kombinace živlů: dmg = násobek základu, tick = poškození za sekundu, blind = útoky míjejí
export const COMBOS = {
  boure: { els: ['fire', 'air'], name: 'Ohnivá bouře', desc: 'výbuch, který zapálí okolí', color: '#ff9a3c', r: 5, dmg: 1.2, burn: 1 },
  led: { els: ['water', 'air'], name: 'Led', desc: 'zmrazí všechny v okolí', color: '#bfeaff', r: 3.8, dmg: 0.5, stun: 1.1 },
  para: { els: ['fire', 'water'], name: 'Pára', desc: 'skryje spojence, soupeři v ní míjejí', color: '#e8eef2', r: 5, dmg: 0.4, dur: 4, blind: 1 },
  bahno: { els: ['earth', 'water'], name: 'Bahno', desc: 'zpomalí na polovinu', color: '#9a7a4a', r: 5, dmg: 0.4, dur: 4, slow: 0.5 },
  lava: { els: ['fire', 'earth'], name: 'Láva', desc: 'zem pálí každého, kdo v ní stojí', color: '#ff5a24', r: 4.4, dmg: 0.3, dur: 3.5, tick: 0.45 },
  pisek: { els: ['air', 'earth'], name: 'Písečná bouře', desc: 'zpomalí a soupeři v ní míjejí', color: '#e0c07a', r: 5, dmg: 0.4, dur: 3.5, slow: 0.25, blind: 1 },
};
export const comboOf = (a, b) => { for (const k in COMBOS) { const [x, y] = COMBOS[k].els; if ((x === a && y === b) || (x === b && y === a)) return k; } return null; };
export const MONSTERS = { san: { name: 'Tříhlavá saň', color: '#7fae4a' }, cernobog: { name: 'Černobog', color: '#a05cf0' } };
export const EVENTS = {
  povoden: { name: 'Povodeň', text: 'Řeka se vylila. Brodit se je pomalé, jen vodním hrdinům to svědčí.', color: '#6cc4f5' },
  bourka: { name: 'Bouřka', text: 'Uhýbej před blesky, zasáhnou každého.', color: '#c4c9ff' },
  bludicky: { name: 'Bludičky', text: 'Chyť je. Léčí, doplní manu a zrychlí.', color: '#c8ff7a' },
};
// Vylepšení. slot = týká se schopnosti a je nabídnuté jen hrdinům, kteří ji mají.
export const PERK_LEVELS = [3, 6, 9];
export const PERKS = {
  troj: { name: 'Trojitý zásah', slot: a => a.k === 'bolt', desc: a => `${a.name} se rozdělí na tři. Krajní střely mají poloviční sílu.` },
  ozvena: { name: 'Ozvěna', slot: a => a.k === 'nova', desc: a => `${a.name} se po chvilce zopakuje s poloviční silou.` },
  dlouho: { name: 'Dlouhé kouzlo', slot: a => a.k === 'zone' && a.dur > 1, desc: a => `${a.name} trvá o polovinu déle.` },
  okovy: { name: 'Pevné sevření', slot: a => a.stun || a.root, desc: a => `${a.name} drží nepřátele o 35 % déle.` },
  lovec: { name: 'Lovec', slot: a => a.k === 'dash', desc: a => `Po zabití hrdiny se ${a.name} hned obnoví.` },
  paze: { name: 'Silná paže', desc: () => 'Běžné útoky zraňují o 18 % víc.' },
  krev: { name: 'Čarodějná krev', desc: () => 'Kouzla zraňují o 14 % víc.' },
  dub: { name: 'Dubová kůra', desc: () => 'Získáš 220 zdraví navíc.' },
  boty: { name: 'Toulavé boty', desc: () => 'Pohybuješ se o 10 % rychleji.' },
  studanka: { name: 'Studánka', desc: () => 'Kouzla stojí o 15 % méně many a ta se dvakrát rychleji doplňuje.' },
  zarikani: { name: 'Rychlé zaříkání', desc: () => 'Schopnosti máš o 15 % dřív znovu.' },
  upir: { name: 'Upíří zub', desc: () => 'Léčíš se o 10 % poškození, které způsobíš hrdinům.' },
  kat: { name: 'Katova ruka', desc: () => 'O 20 % víc zraňuješ cíle pod třetinou zdraví.' },
  beran: { name: 'Beranidlo', desc: () => 'Věžím způsobíš o 30 % větší poškození.' },
  zivelnik: { name: 'Živelník', desc: () => 'Kombinace živlů s tvou účastí jsou o polovinu silnější.' },
  sova: { name: 'Soví oči', desc: () => 'V noci vidíš mnohem dál a zraňuješ o 8 % víc.' },
  zachrana: { name: 'Poslední záchrana', desc: () => 'Pod čtvrtinou zdraví dostaneš silný štít, nejvýš jednou za minutu.' },
};
export const TITLES = {
  kills: { name: 'Lovec hrdinů', min: 3 }, tdmg: { name: 'Postrach věží', min: 600 }, combos: { name: 'Pán živlů', min: 3 }, healed: { name: 'Dobrá duše', min: 500 },
  bdmg: { name: 'Krotitel příšer', min: 500 }, taken: { name: 'Živý štít', min: 2500 }, assists: { name: 'Pravá ruka', min: 4 }, creeps: { name: 'Sekáč', min: 20 },
};
for (const h of Object.values(HEROES)) h.color = ELEMENTS[h.el].color;
export const HERO_IDS = Object.keys(HEROES);
// lze teď vylepšit schopnost i? (Q/W po dvou levelech, primární na 5. a 10. levelu)
export function canRank(level, ranks, i) {
  if (ranks[i] >= RANKS[i]) return false;
  return i === 2 ? level >= (ranks[2] + 1) * 5 : ranks[i] + 1 <= Math.ceil(level / 2);
}
export const respawnTime = lvl => 5 + 2.2 * lvl;
export const TOWER = { hp: 3400, dmg: 125, as: 1.1, range: 11, r: 1.8 };
export const CORE = { hp: 6000, dmg: 130, as: 0.9, range: 12, r: 3 };

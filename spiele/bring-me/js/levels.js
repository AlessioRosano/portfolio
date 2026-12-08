// Spielinhalte: Produkte und Levels.
// Die Produkt-ID ist gleichzeitig der Dateiname der Grafik: assets/produkte/<id>.png
// Solange keine Grafik existiert, zeichnet das Spiel einen Platzhalter aus shape/color/accent/mark.
// Formen (shape): carton, bottle, jar, box, boxtall, loaf, pack, round, stick, bag, crescent, flat, can
//
// Alle Produkte gibt es im Sortiment der Migros (geprüft auf migros.ch, November 2026).
// brand = Marke/Linie (M-Classic, M-Budget, Valflora …), name = Produkt. Angezeigt wird «brand name».
// Die Zwillinge sind meist dasselbe Produkt aus einer anderen Linie (z. B. M-Classic gegen M-Budget):
// So wird beim Spielen nicht nur die Auswahl, sondern auch die Preisvielfalt der Migros sichtbar.

const MB = { mark: 'MB', markColor: '#5f6b73' }; // Platzhalter-Kennzeichen für M-Budget-Produkte

window.GAME_DATA = {
  PRODUCTS: {
    // --- Level 1: Zmorge ---
    valflora_vollmilch:    { brand: 'Valflora', name: 'Vollmilch',         shape: 'carton',   color: '#ffffff', accent: '#2f6fd6' },
    valflora_milchdrink:   { brand: 'Valflora', name: 'Milch Drink',       shape: 'carton',   color: '#ffffff', accent: '#7fb3f0', mark: '1.5', markColor: '#2f6fd6' },
    mclassic_butterzopf:   { brand: 'M-Classic', name: 'Butterzopf',       shape: 'loaf',     color: '#e3a650', accent: '#b9772c' },
    urdinkel_butterzopf:   { brand: '', name: 'Urdinkel-Butterzopf',       shape: 'loaf',     color: '#b9773a', accent: '#7d4c1f' },
    bellejournee_erdbeer:  { brand: 'Belle Journée', name: 'Erdbeer',      shape: 'jar',      color: '#d8343f', accent: '#ffffff' },
    mbudget_erdbeer:       { brand: 'M-Budget', name: 'Erdbeer-Konfi',     shape: 'jar',      color: '#d8343f', accent: '#e9ecee', ...MB },
    freiland_eier:         { brand: '', name: 'Freiland-Eier',             shape: 'pack',     color: '#cfe8c0', accent: '#f6ecd9' },
    mbudget_picknick_eier: { brand: 'M-Budget', name: 'Picknick-Eier',     shape: 'pack',     color: '#e9ecee', accent: '#f6ecd9', ...MB },
    valflora_butter:       { brand: 'Valflora', name: 'Butter',            shape: 'box',      color: '#ffe066', accent: '#2f6fd6' },
    mbudget_kochbutter:    { brand: 'M-Budget', name: 'Kochbutter',        shape: 'box',      color: '#fff2a8', accent: '#e9ecee', ...MB },
    annasbest_orangensaft: { brand: "Anna's Best", name: 'Orangensaft',    shape: 'bottle',   color: '#ffa526', accent: '#2b9a48' },
    mbudget_orangensaft:   { brand: 'M-Budget', name: 'Orangensaft',       shape: 'carton',   color: '#ffa526', accent: '#e9ecee', ...MB },
    buttergipfel:          { brand: '', name: 'Buttergipfel',              shape: 'crescent', color: '#e9a957', accent: '#b9772c' },
    ragusa_gipfel:         { brand: 'Ragusa', name: 'Gipfel',              shape: 'box',      color: '#b5652c', accent: '#5b3216' },

    // --- Level 2: Grillabend ---
    cervelat:              { brand: '', name: 'Glarner Rauchcervelas', shape: 'stick',  color: '#b5473a', accent: '#7a2a22' },
    mbudget_cervelat:      { brand: 'M-Budget', name: 'Geflügel-Cervelas', shape: 'stick',    color: '#c96a5e', accent: '#7a2a22', ...MB },
    bratwurst:             { brand: 'Aus der Region', name: 'Bratwurst',   shape: 'stick',    color: '#e8cfae', accent: '#b08b5d' },
    mbudget_ketchup:       { brand: 'M-Budget', name: 'Ketchup',           shape: 'bottle',   color: '#d72f2f', accent: '#e9ecee', ...MB },
    heinz_ketchup:         { brand: 'Heinz', name: 'Ketchup',              shape: 'bottle',   color: '#c62828', accent: '#f5f0e1', mark: 'H', markColor: '#1f1f1f' },
    zuckermais:            { brand: 'Migros', name: 'Zuckermais',          shape: 'stick',    color: '#f7d33c', accent: '#6fae4a' },
    mbudget_maiskolben:    { brand: 'M-Budget', name: 'Maiskölbchen',      shape: 'jar',      color: '#f7d33c', accent: '#e9ecee', ...MB },
    chips_mbudget_nature:  { brand: 'M-Budget', name: 'Chips Nature',      shape: 'bag',      color: '#f7d33c', accent: '#e9ecee', ...MB },
    chips_zweifel_nature:  { brand: 'Zweifel', name: 'Chips Nature',       shape: 'bag',      color: '#d72f2f', accent: '#f7d33c', mark: 'Z', markColor: '#d72f2f' },
    eltony_mate:           { brand: 'El Tony', name: 'Mate',               shape: 'can',      color: '#2b4f9c', accent: '#d9a63a' },
    lamate_mate:           { brand: 'Migros', name: 'LaMate Mango',        shape: 'can',      color: '#f08a2c', accent: '#c62828' },
    kult_icetea_zitrone:   { brand: 'Kult', name: 'Ice Tea Zitrone',       shape: 'bottle',   color: '#2f6fd6', accent: '#f5e04a' },
    kult_icetea_pfirsich:  { brand: 'Kult', name: 'Ice Tea Pfirsich',      shape: 'bottle',   color: '#f07a3a', accent: '#f7d33c' },

    // --- Level 3: Fondue-Abend ---
    fondue_migros:         { brand: 'Aus der Region', name: 'Fondue',      shape: 'bag',      color: '#f2e3c6', accent: '#c81e3a' },
    fondue_gerber:         { brand: 'Gerber', name: 'Fondue L\'Original',  shape: 'jar',      color: '#5e9c3a', accent: '#f2c12e', mark: 'G', markColor: '#2e7d32' },
    brot_mclassic:         { brand: 'M-Classic', name: 'Halbweissbrot',    shape: 'loaf',     color: '#e0b06a', accent: '#a7742f' },
    brot_bio:              { brand: 'Migros Bio', name: 'Brot',            shape: 'loaf',     color: '#9a6634', accent: '#5e3b1c' },
    cornichons_mclassic:   { brand: 'Migros Bio', name: 'Gewürzgurken',    shape: 'jar',      color: '#5e9c3a', accent: '#e9e2c8' },
    cornichons_condy:      { brand: 'Condy', name: 'Cornichons',           shape: 'jar',      color: '#5e9c3a', accent: '#d8343f', mark: 'C', markColor: '#d8343f' },
    zwiebel_mbudget:       { brand: 'M-Budget', name: 'Silberzwiebeln',    shape: 'jar',      color: '#e9e6dc', accent: '#e9ecee', ...MB },
    zwiebel_condy:         { brand: 'Condy', name: 'Silberzwiebeln',       shape: 'jar',      color: '#e9e6dc', accent: '#d8343f', mark: 'C', markColor: '#d8343f' },
    birne_gruen:           { brand: '', name: 'Grüne Birnen',              shape: 'round',    color: '#cfd85a', accent: '#6b8a2c' },
    birne_braun:           { brand: '', name: 'Rote Birnen',               shape: 'round',    color: '#d6763b', accent: '#6b8a2c' },
    schokolade_freylini:   { brand: 'Frey', name: 'Freylini',              shape: 'bag',      color: '#2f4fa8', accent: '#f2e3c6' },
    schokolade_mbudget:    { brand: 'M-Budget', name: 'Schokoladenkugeln', shape: 'bag',      color: '#f2f2f2', accent: '#c81e3a', ...MB },
  },

  LEVELS: [
    {
      id: 'zmorge',
      title: 'Zmorge',
      subtitle: 'Sonntagszmorge für die ganze Familie',
      list: [
        { id: 'valflora_vollmilch', qty: 2 },
        { id: 'mclassic_butterzopf', qty: 1 },
        { id: 'bellejournee_erdbeer', qty: 1 },
        { id: 'freiland_eier', qty: 1 },
        { id: 'valflora_butter', qty: 1 },
        { id: 'annasbest_orangensaft', qty: 1 },
      ],
      distractors: ['valflora_milchdrink', 'urdinkel_butterzopf', 'mbudget_erdbeer', 'mbudget_picknick_eier', 'mbudget_kochbutter', 'mbudget_orangensaft', 'buttergipfel', 'ragusa_gipfel'],
      distractorCopies: 2,
      spawnEvery: 0.9,          // Sekunden zwischen zwei Produkten
      speed: [360, 470],        // Fallgeschwindigkeit px/s
      itemSize: 220,
      timeLimit: null,          // Sekunden oder null
      palette: { sky: ['#fff6df', '#ffe2b0'], floor: '#efc98f', floorLine: '#d9ad6c', accent: '#e2701b', shelf: 'rgba(226,112,27,0.08)' },
      fact: 'Allein beim Zmorge hast du die Wahl zwischen Dutzenden Milch-, Brot- und Konfi-Sorten.',
    },
    {
      id: 'grill',
      title: 'Grillabend',
      subtitle: 'Spontan-Grillieren mit Freunden am See',
      list: [
        { id: 'cervelat', qty: 4 },
        { id: 'mbudget_ketchup', qty: 1 },
        { id: 'zuckermais', qty: 2 },
        { id: 'chips_mbudget_nature', qty: 1 },
        { id: 'eltony_mate', qty: 2 },
        { id: 'kult_icetea_zitrone', qty: 1 },
      ],
      distractors: ['mbudget_cervelat', 'bratwurst', 'heinz_ketchup', 'mbudget_maiskolben', 'chips_zweifel_nature', 'lamate_mate', 'kult_icetea_pfirsich'],
      distractorCopies: 3,
      spawnEvery: 0.7,
      speed: [470, 620],
      itemSize: 205,
      timeLimit: null,
      palette: { sky: ['#ffd9b5', '#f2895a'], floor: '#86b562', floorLine: '#6a9a49', accent: '#c2410c', shelf: 'rgba(120,40,10,0.08)' },
      fact: 'Wurst, Saucen, Snacks, Getränke: Für einen Grillabend kommt das halbe Sortiment zusammen.',
    },
    {
      id: 'fondue',
      title: 'Fondue-Abend',
      subtitle: 'Kurz vor Ladenschluss, die Gäste kommen gleich',
      list: [
        { id: 'fondue_migros', qty: 1 },
        { id: 'brot_mclassic', qty: 2 },
        { id: 'cornichons_mclassic', qty: 1 },
        { id: 'zwiebel_mbudget', qty: 1 },
        { id: 'birne_gruen', qty: 2 },
        { id: 'schokolade_freylini', qty: 1 },
      ],
      distractors: ['fondue_gerber', 'brot_bio', 'cornichons_condy', 'zwiebel_condy', 'birne_braun', 'schokolade_mbudget'],
      distractorCopies: 3,
      spawnEvery: 0.55,
      speed: [580, 770],
      itemSize: 195,
      timeLimit: 75,
      palette: { sky: ['#1f3157', '#3d5a8a'], floor: '#e8eef7', floorLine: '#c3cfe0', accent: '#c81e3a', shelf: 'rgba(255,255,255,0.06)' },
      fact: 'Käse, Brot, Beilagen und Dessert: Auch für einen gemütlichen Abend ist die Auswahl riesig.',
    },
  ],
};

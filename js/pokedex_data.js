/* Compact catalog of 500 Pokémon (#001 Bulbasaur to #500 Emboar) for FabianCraft.
 * Format per entry: [dex, name, typeKey, archetypeKey, primaryHex, secondaryHex, accentHex, scale]
 * Pure data — zero network calls, instant startup.
 */
(function () {
  const FC = (window.FC = window.FC || {});

  // Type definitions: Spanish label, default habitat, biome list, base speed/jump/hop
  const TYPE_META = {
    grass: { label: "Planta", habitat: "land", biomes: ["forest", "plains"], biomeHint: "Bosques y llanuras", speed: 1.75, jump: 5.8, hop: 0.24 },
    fire: { label: "Fuego", habitat: "land", biomes: ["hills", "mountain", "plains"], biomeHint: "Colinas y montañas", speed: 2.15, jump: 6.4, hop: 0.32 },
    water: { label: "Agua", habitat: "amphibious", biomes: ["beach", "river", "lake", "ocean"], biomeHint: "Playas, ríos y lagos", speed: 1.9, jump: 6.0, hop: 0.26 },
    electric: { label: "Eléctrico", habitat: "land", biomes: ["plains", "hills", "forest"], biomeHint: "Llanuras y colinas", speed: 2.4, jump: 6.9, hop: 0.44 },
    bug: { label: "Bicho", habitat: "land", biomes: ["forest", "plains"], biomeHint: "Bosques y praderas", speed: 1.45, jump: 5.4, hop: 0.22 },
    normal: { label: "Normal", habitat: "land", biomes: ["plains", "hills", "forest", "beach"], biomeHint: "Llanuras, colinas y bosques", speed: 2.1, jump: 6.5, hop: 0.35 },
    flying: { label: "Volador", habitat: "land", biomes: ["plains", "hills", "forest", "mountain", "beach"], biomeHint: "Casi todos los biomas", speed: 2.25, jump: 7.4, hop: 0.56 },
    poison: { label: "Veneno", habitat: "land", biomes: ["forest", "hills"], biomeHint: "Bosques y colinas", speed: 1.8, jump: 5.8, hop: 0.25 },
    ground: { label: "Tierra", habitat: "land", biomes: ["hills", "mountain", "beach"], biomeHint: "Colinas, playas y montañas", speed: 1.7, jump: 5.4, hop: 0.18 },
    fairy: { label: "Hada", habitat: "land", biomes: ["plains", "hills", "forest"], biomeHint: "Llanuras y bosques", speed: 1.75, jump: 7.2, hop: 0.55 },
    fighting: { label: "Lucha", habitat: "land", biomes: ["hills", "mountain", "plains"], biomeHint: "Colinas y montañas", speed: 2.3, jump: 7.0, hop: 0.4 },
    psychic: { label: "Psíquico", habitat: "land", biomes: ["plains", "hills", "forest"], biomeHint: "Llanuras y colinas", speed: 1.95, jump: 6.2, hop: 0.26 },
    rock: { label: "Roca", habitat: "land", biomes: ["mountain", "hills"], biomeHint: "Montañas y colinas rocosas", speed: 1.45, jump: 5.0, hop: 0.14 },
    ghost: { label: "Fantasma", habitat: "land", biomes: ["forest", "mountain", "hills"], biomeHint: "Bosques y montañas (más de noche)", speed: 2.0, jump: 6.4, hop: 0.3 },
    ice: { label: "Hielo", habitat: "land", biomes: ["mountain", "beach"], biomeHint: "Montañas nevadas y costas", speed: 1.8, jump: 5.8, hop: 0.24 },
    dragon: { label: "Dragón", habitat: "land", biomes: ["mountain", "hills", "river"], biomeHint: "Montañas y riberas", speed: 2.2, jump: 6.8, hop: 0.32 },
    steel: { label: "Acero", habitat: "land", biomes: ["mountain", "hills"], biomeHint: "Montañas rocosas", speed: 1.65, jump: 5.2, hop: 0.16 },
    dark: { label: "Siniestro", habitat: "land", biomes: ["forest", "mountain", "hills"], biomeHint: "Bosques y colinas (más de noche)", speed: 2.25, jump: 6.6, hop: 0.34 },
  };

  // Default type palettes [primary, secondary, accent] used unless overridden per species
  const TYPE_PAL = {
    grass: [0x58c454, 0x3a9638, 0xd8f078],
    fire: [0xf27935, 0xfce29a, 0xff4518],
    water: [0x5ab8e8, 0xe8f6ff, 0x2c78b8],
    electric: [0xf7d02c, 0xfff0a0, 0xe8423a],
    bug: [0x78c848, 0xf2ecbc, 0xe85848],
    normal: [0xc89a64, 0xf4e3bd, 0x7c5434],
    flying: [0xb89468, 0xf5ebd2, 0xe8b24c],
    poison: [0x9c58b8, 0xd4a4e8, 0x582c78],
    ground: [0xd4a258, 0xf0d298, 0x8c5c2c],
    fairy: [0xf7a8c8, 0xffe4f0, 0x58c4c4],
    fighting: [0xc86448, 0xe8b894, 0x783424],
    psychic: [0xe86ca4, 0xfce0ec, 0x8c48b8],
    rock: [0x9b9286, 0xc8bfb2, 0x6c645a],
    ghost: [0x5c4282, 0x8e6ec4, 0xe83344],
    ice: [0x7edcf4, 0xf2fbff, 0x4898c8],
    dragon: [0x5a7ce8, 0xf4d878, 0xe85040],
    steel: [0xa4b0be, 0xdce4ec, 0x5c6878],
    dark: [0x4c4658, 0x887c9c, 0xe8b83c],
  };

  // Official Pokémon names #001..#500
  const NAMES_500 = [
    // Gen 1 (#1-#151)
    "Bulbasaur","Ivysaur","Venusaur","Charmander","Charmeleon","Charizard","Squirtle","Wartortle","Blastoise","Caterpie",
    "Metapod","Butterfree","Weedle","Kakuna","Beedrill","Pidgey","Pidgeotto","Pidgeot","Rattata","Raticate",
    "Spearow","Fearow","Ekans","Arbok","Pikachu","Raichu","Sandshrew","Sandslash","Nidoran♀","Nidorina",
    "Nidoqueen","Nidoran♂","Nidorino","Nidoking","Clefairy","Clefable","Vulpix","Ninetales","Jigglypuff","Wigglytuff",
    "Zubat","Golbat","Oddish","Gloom","Vileplume","Paras","Parasect","Venonat","Venomoth","Diglett",
    "Dugtrio","Meowth","Persian","Psyduck","Golduck","Mankey","Primeape","Growlithe","Arcanine","Poliwag",
    "Poliwhirl","Poliwrath","Abra","Kadabra","Alakazam","Machop","Machoke","Machamp","Bellsprout","Weepinbell",
    "Victreebel","Tentacool","Tentacruel","Geodude","Graveler","Golem","Ponyta","Rapidash","Slowpoke","Slowbro",
    "Magnemite","Magneton","Farfetch'd","Doduo","Dodrio","Seel","Dewgong","Grimer","Muk","Shellder",
    "Cloyster","Gastly","Haunter","Gengar","Onix","Drowzee","Hypno","Krabby","Kingler","Voltorb",
    "Electrode","Exeggcute","Exeggutor","Cubone","Marowak","Hitmonlee","Hitmonchan","Lickitung","Koffing","Weezing",
    "Rhyhorn","Rhydon","Chansey","Tangela","Kangaskhan","Horsea","Seadra","Goldeen","Seaking","Staryu",
    "Starmie","Mr. Mime","Scyther","Jynx","Electabuzz","Magmar","Pinsir","Tauros","Magikarp","Gyarados",
    "Lapras","Ditto","Eevee","Vaporeon","Jolteon","Flareon","Porygon","Omanyte","Omastar","Kabuto",
    "Kabutops","Aerodactyl","Snorlax","Articuno","Zapdos","Moltres","Dratini","Dragonair","Dragonite","Mewtwo",
    "Mew",
    // Gen 2 (#152-#251)
    "Chikorita","Bayleef","Meganium","Cyndaquil","Quilava","Typhlosion","Totodile","Croconaw","Feraligatr","Sentret",
    "Furret","Hoothoot","Noctowl","Ledyba","Ledian","Spinarak","Ariados","Crobat","Chinchou","Lanturn",
    "Pichu","Cleffa","Igglybuff","Togepi","Togetic","Natu","Xatu","Mareep","Flaaffy","Ampharos",
    "Bellossom","Marill","Azumarill","Sudowoodo","Politoed","Hoppip","Skiploom","Jumpluff","Aipom","Sunkern",
    "Sunflora","Yanma","Wooper","Quagsire","Espeon","Umbreon","Murkrow","Slowking","Misdreavus","Unown",
    "Wobbuffet","Girafarig","Pineco","Forretress","Dunsparce","Gligar","Steelix","Snubbull","Granbull","Qwilfish",
    "Scizor","Shuckle","Heracross","Sneasel","Teddiursa","Ursaring","Slugma","Magcargo","Swinub","Piloswine",
    "Corsola","Remoraid","Octillery","Delibird","Mantine","Skarmory","Houndour","Houndoom","Kingdra","Phanpy",
    "Donphan","Porygon2","Stantler","Smeargle","Tyrogue","Hitmontop","Smoochum","Elekid","Magby","Miltank",
    "Blissey","Raikou","Entei","Suicune","Larvitar","Pupitar","Tyranitar","Lugia","Ho-Oh","Celebi",
    // Gen 3 (#252-#386)
    "Treecko","Grovyle","Sceptile","Torchic","Combusken","Blaziken","Mudkip","Marshtomp","Swampert","Poochyena",
    "Mightyena","Zigzagoon","Linoone","Wurmple","Silcoon","Beautifly","Cascoon","Dustox","Lotad","Lombre",
    "Ludicolo","Seedot","Nuzleaf","Shiftry","Taillow","Swellow","Wingull","Pelipper","Ralts","Kirlia",
    "Gardevoir","Surskit","Masquerain","Shroomish","Breloom","Slakoth","Vigoroth","Slaking","Nincada","Ninjask",
    "Shedinja","Whismur","Loudred","Exploud","Makuhita","Hariyama","Azurill","Nosepass","Skitty","Delcatty",
    "Sableye","Mawile","Aron","Lairon","Aggron","Meditite","Medicham","Electrike","Manectric","Plusle",
    "Minun","Volbeat","Illumise","Roselia","Gulpin","Swalot","Carvanha","Sharpedo","Wailmer","Wailord",
    "Numel","Camerupt","Torkoal","Spoink","Grumpig","Spinda","Trapinch","Vibrava","Flygon","Cacnea",
    "Cacturne","Swablu","Altaria","Zangoose","Seviper","Lunatone","Solrock","Barboach","Whiscash","Corphish",
    "Crawdaunt","Baltoy","Claydol","Lileep","Cradily","Anorith","Armaldo","Feebas","Milotic","Castform",
    "Kecleon","Shuppet","Banette","Duskull","Dusclops","Tropius","Chimecho","Absol","Wynaut","Snorunt",
    "Glalie","Spheal","Sealeo","Walrein","Clamperl","Huntail","Gorebyss","Relicanth","Luvdisc","Bagon",
    "Shelgon","Salamence","Beldum","Metang","Metagross","Regirock","Regice","Registeel","Latias","Latios",
    "Kyogre","Groudon","Rayquaza","Jirachi","Deoxys",
    // Gen 4 (#387-#493)
    "Turtwig","Grotle","Torterra","Chimchar","Monferno","Infernape","Piplup","Prinplup","Empoleon","Starly",
    "Staravia","Staraptor","Bidoof","Bibarel","Kricketot","Kricketune","Shinx","Luxio","Luxray","Budew",
    "Roserade","Cranidos","Rampardos","Shieldon","Bastiodon","Burmy","Wormadam","Mothim","Combee","Vespiquen",
    "Pachirisu","Buizel","Floatzel","Cherubi","Cherrim","Shellos","Gastrodon","Ambipom","Drifloon","Drifblim",
    "Buneary","Lopunny","Mismagius","Honchkrow","Glameow","Purugly","Chingling","Stunky","Skuntank","Bronzor",
    "Bronzong","Bonsly","Mime Jr.","Happiny","Chatot","Spiritomb","Gible","Gabite","Garchomp","Munchlax",
    "Riolu","Lucario","Hippopotas","Hippowdon","Skorupi","Drapion","Croagunk","Toxicroak","Carnivine","Finneon",
    "Lumineon","Mantyke","Snover","Abomasnow","Weavile","Magnezone","Lickilicky","Rhyperior","Tangrowth","Electivire",
    "Magmortar","Togekiss","Yanmega","Leafeon","Glaceon","Gliscor","Mamoswine","Porygon-Z","Gallade","Probopass",
    "Dusknoir","Froslass","Rotom","Uxie","Mesprit","Azelf","Dialga","Palkia","Heatran","Regigigas",
    "Giratina","Cresselia","Phione","Manaphy","Darkrai","Shaymin","Arceus",
    // Gen 5 (#494-#500)
    "Victini","Snivy","Servine","Serperior","Tepig","Pignite","Emboar"
  ];

  // Primary type codes for all 500 Pokémon (1 letter per Pokémon for compact, accurate mapping):
  // g=grass, f=fire, w=water, e=electric, b=bug, n=normal, y=flying, p=poison, d=ground,
  // a=fairy, t=fighting, c=psychic, r=rock, h=ghost, i=ice, o=dragon, s=steel, k=dark
  const TYPE_CODES = (
    // 1-100
    "gggfffwwwb" + "bbbbbnnnny" + "yypppeeedd" + "ppppaaffaa" + "ppgggbbbbc" +
    "ddnnwwttff" + "wwwccctttg" + "ggwwrrrffw" + "weeyyyiiip" + "pwwhhhrcww" +
    // 101-200
    "eeegddttnp" + "pddnngnwww" + "wcbiefbnww" + "wnnwefnrrr" + "rrniefoooc" +
    "cgggfffwww" + "nnyybbbbpw" + "waaaaaccee" + "egwwrggggn" + "ggwwcckyhh" +
    // 201-300
    "ccnbncdddn" + "saawwbrbtk" + "knffidwwww" + "wyskkwddnn" + "tttteinnfe" +
    "errrrofggg" + "gfffwwwkkk" + "nnbbbbbbww" + "wgggyyyycc" + "cbggnnnbbb" +
    // 301-400
    "nbbbnnnttn" + "rnaksrssst" + "teeeeebbgb" + "pwwwwwffft" + "ccndddggyy" +
    "npprrwwwww" + "ddrrrrrwwn" + "nhhhhgckci" + "iiiiiwwwww" + "woosssrrrs" +
    // 401-500
    "oowdoocggg" + "fffwwwyyyn" + "nbbbeeggrr" + "rrbbbbbeww" + "ggwwnhhnnh" +
    "knncpppssr" + "cnyhkoootf" + "ddppptgwww" + "iiikesngge" + "fybgdsicrh" +
    "ecccsofsnh" + "cwwkgnfggg" + "fff"
  );

  const CODE_TO_TYPE = {
    g: "grass", f: "fire", w: "water", e: "electric", b: "bug", n: "normal",
    y: "flying", p: "poison", d: "ground", a: "fairy", t: "fighting", c: "psychic",
    r: "rock", h: "ghost", i: "ice", o: "dragon", s: "steel", k: "dark",
  };

  // Explicit archetype overrides for well-known shapes (fish, birds, butterflies, crabs, serpents, quadrupeds, floaters, dragons, etc.)
  const FISH_DEX = new Set([117,118,119,129,130,170,171,211,223,226,230,318,319,320,321,339,340,349,350,367,368,369,370,382,456,457,458]);
  const CRAB_DEX = new Set([46,47,98,99,213,341,342,347,348,451,452]);
  const BUTTERFLY_DEX = new Set([12,15,49,165,166,193,267,269,284,291,313,314,414,415,416,469]);
  const BIRD_DEX = new Set([16,17,18,21,22,41,42,83,84,85,142,144,145,146,163,164,169,176,177,178,198,225,227,249,250,255,276,277,278,279,333,334,393,394,395,396,397,398,430,441,468]);
  const SERPENT_DEX = new Set([10,13,23,24,95,147,148,162,206,208,218,265,336,350,384,495,496,497]);
  const FLOAT_DEX = new Set([81,82,92,93,94,109,110,151,187,188,189,200,201,207,233,251,292,337,338,343,344,351,353,354,355,356,358,374,375,380,381,385,425,426,429,433,436,437,442,462,474,477,478,479,480,481,482,488,489,490,491]);
  const ROUND_DEX = new Set([35,36,39,40,43,44,45,60,100,101,102,113,114,132,173,174,175,183,184,191,204,205,213,222,242,266,268,273,285,298,316,317,325,361,362,363,364,365,366,406,420,440,465]);
  const QUAD_DEX = new Set([1,2,3,19,20,29,30,32,33,37,38,53,58,59,77,78,79,111,128,133,134,135,136,152,153,154,161,167,168,179,196,197,203,209,220,221,228,229,231,232,234,241,243,244,245,261,262,263,264,270,283,287,290,300,301,304,305,309,310,322,323,328,357,359,387,388,389,399,400,403,404,405,410,411,417,418,419,422,423,431,432,434,435,449,450,470,471,473,485,492,493,498]);
  const DRAGON_DEX = new Set([6,130,149,160,248,329,330,371,372,373,383,384,443,444,445,472,483,484,487]);
  const SHELL_DEX = new Set([7,8,9,90,91,131,138,139,140,141,213,219,247,324,366,372,387,388,389]);

  // Hand-crafted signature model IDs in pokemon.js (first 29 preserved + newly crafted Staryu/Starmie & unique silhouettes)
  const CUSTOM_MODELS = {
    // Original signature models (unchanged)
    25: "pikachu",
    1: "bulbasaur",
    4: "charmander",
    7: "squirtle",
    133: "eevee",
    94: "gengar",
    39: "jigglypuff",
    54: "psyduck",
    10: "caterpie",
    16: "pidgey",
    74: "geodude",
    129: "magikarp",
    // Iconic refined signature models (preserved)
    3: "venusaur",
    6: "charizard",
    9: "blastoise",
    37: "vulpix",
    130: "gyarados",
    131: "lapras",
    132: "ditto",
    134: "vaporeon",
    135: "jolteon",
    136: "flareon",
    143: "snorlax",
    148: "dragonair",
    149: "dragonite",
    150: "mewtwo",
    151: "mew",
    196: "espeon",
    197: "umbreon",
    // Newly crafted high-fidelity official models (priority stars & unique silhouettes)
    43: "oddish",
    50: "diglett",
    52: "meowth",
    60: "poliwag",
    72: "tentacool",
    81: "magnemite",
    92: "gastly",
    93: "haunter",
    95: "onix",
    100: "voltorb",
    101: "electrode",
    104: "cubone",
    116: "horsea",
    120: "staryu",
    121: "starmie",
  };

  // Curated official color palettes [primary, secondary/belly, accent] for iconic Pokémon across all 500
  const ICONIC_COLORS = {
    2: [0x58c4a8, 0x3a9638, 0xf26898], // Ivysaur
    3: [0x4ab498, 0x368c34, 0xf05878], // Venusaur
    5: [0xe64830, 0xfce29a, 0xffd23f], // Charmeleon
    6: [0xf27935, 0xfce29a, 0x2c8c9c], // Charizard
    8: [0x689ce8, 0xa85e2e, 0xf4f4f8], // Wartortle
    9: [0x4c84c8, 0x8c5228, 0xd8dce4], // Blastoise
    11: [0x6cc448, 0x4ca432, 0x98e06c], // Metapod
    12: [0x6454a8, 0xf6f6fa, 0xe84444], // Butterfree
    13: [0xd89c54, 0xf4d494, 0xe86478], // Weedle
    14: [0xf4c838, 0xd8ac22, 0x1e1c24], // Kakuna
    15: [0xf4cc34, 0x2a2830, 0xd8e8f8], // Beedrill
    17: [0xc89a64, 0xf5ebd2, 0xe85848], // Pidgeotto
    18: [0xc89a64, 0xf5ebd2, 0xf4cc44], // Pidgeot
    19: [0x9c68b8, 0xf4e8cc, 0xd8b4e8], // Rattata
    23: [0x8c54a8, 0xf4d44c, 0x643480], // Ekans
    24: [0x8c54a8, 0xf4d44c, 0xe84848], // Arbok
    26: [0xf0a828, 0xfff0c0, 0x7c4820], // Raichu
    27: [0xe8cc74, 0xf8ecc4, 0xc4a448], // Sandshrew
    35: [0xf8c0d4, 0xffe4ee, 0x9c6c78], // Clefairy
    37: [0xd86c3c, 0xf4b458, 0x8c3c24], // Vulpix
    38: [0xf6ecc8, 0xfff8e4, 0xd88c48], // Ninetales
    41: [0x5878c8, 0x9c64b8, 0x385094], // Zubat
    43: [0x4c6cb8, 0x4cb848, 0xe84444], // Oddish
    50: [0xa87448, 0xf08898, 0x7c5434], // Diglett
    52: [0xf4e4b8, 0xb87c44, 0xffd23f], // Meowth
    58: [0xf08434, 0xf6e8c4, 0x2a2428], // Growlithe
    59: [0xf08434, 0xf8ecd0, 0x2a2428], // Arcanine
    60: [0x5898e0, 0xf6f8fc, 0x2a3854], // Poliwag
    63: [0xf4d044, 0xa87844, 0x6c4c28], // Abra
    65: [0xf4d044, 0xa87844, 0xd8dce4], // Alakazam
    66: [0x88a8c4, 0x6888a4, 0xd8c878], // Machop
    67: [0x828cb8, 0xd8343c, 0xf4cc3c], // Machoke
    68: [0x7c9cb8, 0x383c48, 0xf4cc44], // Machamp
    71: [0xe8cc38, 0x4ca83c, 0xe05c78], // Victreebel
    76: [0x8c8474, 0x6c6458, 0xb4aa98], // Golem
    77: [0xf8f0d8, 0xff6820, 0xffd844], // Ponyta
    78: [0xf8f0d8, 0xff5818, 0xffd844], // Rapidash
    79: [0xf498b4, 0xf8ecd4, 0xdc7a98], // Slowpoke
    80: [0xf498b4, 0x9ca4b4, 0xf8ecd4], // Slowbro
    81: [0xb4c0cc, 0xe84444, 0x4888d8], // Magnemite
    82: [0xb4c0cc, 0xe84444, 0x4888d8], // Magneton
    85: [0xb48454, 0x22222c, 0xf4a8c4], // Dodrio
    88: [0x9468b0, 0x764e92, 0x581c38], // Grimer
    89: [0x8c62a6, 0x70488a, 0xc44c74], // Muk
    90: [0x7a5ca8, 0x5c4288, 0xf46888], // Shellder
    91: [0x7c5ca8, 0xe8e4dc, 0x1c1a24], // Cloyster
    92: [0x3c2c4c, 0x6c4898, 0xf4f4f8], // Gastly
    93: [0x5c4282, 0x8e5ec4, 0xe84458], // Haunter
    95: [0x989ca4, 0x787c84, 0xb8bcc4], // Onix
    98: [0xe86438, 0xf4e4c4, 0xd84824], // Krabby
    99: [0xe86438, 0xf4e4c4, 0xd84824], // Kingler
    100: [0xe83c34, 0xf6f6f2, 0x222228], // Voltorb
    101: [0xf6f6f2, 0xe83c34, 0x222228], // Electrode
    102: [0xf4b4c4, 0xf8e8d8, 0xf4cc3c], // Exeggcute
    103: [0xc49c68, 0x4ca83c, 0xf4e4b4], // Exeggutor
    104: [0xb88c5c, 0xf4f0e4, 0x8c643c], // Cubone
    105: [0xb08050, 0xf4f0e4, 0x845c34], // Marowak
    106: [0xb89474, 0xf4ecd8, 0x1e1c22], // Hitmonlee
    107: [0xc8a484, 0x8e6ca8, 0xe43034], // Hitmonchan
    108: [0xf498b4, 0xf8e8b8, 0xe8547c], // Lickitung
    109: [0x8e68a8, 0x6e4c88, 0xf4e488], // Koffing
    110: [0x8662a4, 0x684684, 0xf4e488], // Weezing
    111: [0x949ca8, 0x68707c, 0xd8dce4], // Rhyhorn
    112: [0x9aa4b0, 0xe8e0cc, 0xf8f8f4], // Rhydon
    113: [0xf8b4c8, 0xf8e8d4, 0xe88ca8], // Chansey
    114: [0x3c6cb8, 0x16161c, 0xdc4444], // Tangela
    115: [0xb48c64, 0xf4e8c4, 0x8c78b8], // Kangaskhan
    116: [0x64bce8, 0xf4e8b8, 0x3c88c4], // Horsea
    117: [0x509cd4, 0xf4e8b8, 0x2c6ca4], // Seadra
    118: [0xf4f6f8, 0xe86434, 0xf4c844], // Goldeen
    119: [0xf4f6f8, 0xe85428, 0x222228], // Seaking
    120: [0xc89658, 0xf4cc3c, 0xe82840], // Staryu
    121: [0x8454b8, 0xf4cc3c, 0xe82448], // Starmie
    122: [0xf8f6f8, 0xf4a8c4, 0x3b68bc], // Mr. Mime
    72: [0x52ace8, 0x90a4c4, 0xe83044], // Tentacool
    73: [0x4c9cd8, 0x889cc0, 0xe83044], // Tentacruel
    123: [0x64c454, 0xf4ecc8, 0xffffff], // Scyther
    124: [0xd82438, 0x5c3478, 0xf8dc68], // Jynx
    125: [0xf4cc34, 0x2a2830, 0xfff0a0], // Electabuzz
    126: [0xe84834, 0xf8c834, 0xff6820], // Magmar
    127: [0xb89474, 0xf4f2ec, 0x8e6c50], // Pinsir
    128: [0xb8844c, 0x6c4828, 0xd8dce4], // Tauros
    129: [0xe85c34, 0xf4cc44, 0xf4f4f0], // Magikarp
    130: [0x3c8ce0, 0xf4dc78, 0xe84c3c], // Gyarados
    131: [0x5ab4e0, 0xf4e6b8, 0x9ca4b0], // Lapras
    132: [0xc88ce0, 0xb474cc, 0x222228], // Ditto
    133: [0xc48e54, 0xf4e4c0, 0x7c542c], // Eevee
    134: [0x58bce8, 0xe8f6ff, 0x2c6ca4], // Vaporeon
    135: [0xf7d834, 0xffffff, 0x483c24], // Jolteon
    136: [0xf06c30, 0xf8e294, 0xc84820], // Flareon
    137: [0xf07488, 0x58c4d8, 0xd8586c], // Porygon
    138: [0x58a8e4, 0xdcc8a4, 0xf4f4f0], // Omanyte
    139: [0x4894d4, 0xd4be94, 0xf4e4c0], // Omastar
    140: [0xa87444, 0x2c2420, 0xe83838], // Kabuto
    141: [0x9c6c44, 0xf4f0e4, 0x6c482c], // Kabutops
    142: [0xa89cb4, 0x7c6894, 0xd8d0e0], // Aerodactyl
    143: [0x3c6c7c, 0xf4e8c4, 0x284c58], // Snorlax
    144: [0x6cc4f4, 0xc8ecff, 0x3c78b8], // Articuno
    145: [0xf8d42c, 0x282830, 0xe88c24], // Zapdos
    146: [0xf4a830, 0xff4818, 0xffdc48], // Moltres
    147: [0x6c9ce8, 0xf4f8ff, 0xffffff], // Dratini
    148: [0x64a4f0, 0xf6f9ff, 0x3c6ce0], // Dragonair
    149: [0xf0a848, 0xf8e4a0, 0x448c7c], // Dragonite
    150: [0xdcd4e8, 0x8c54b8, 0x6c3c98], // Mewtwo
    151: [0xf8b8d0, 0xffe4ee, 0x58b4e8], // Mew
    152: [0x98dc64, 0x58b444, 0xe84848], // Chikorita
    153: [0xe8dc78, 0x58b448, 0x98a448], // Bayleef
    154: [0x88cc54, 0xf47898, 0xf4d848], // Meganium
    155: [0x385878, 0xf8e6a8, 0xff5420], // Cyndaquil
    156: [0x385474, 0xf8e4a0, 0xff5420], // Quilava
    157: [0x344868, 0xf8e4a0, 0xff5420], // Typhlosion
    158: [0x50a8dc, 0xf6e088, 0xe84444], // Totodile
    159: [0x4c9cd4, 0xf4dc84, 0xe84444], // Croconaw
    160: [0x4490cc, 0xf4dc84, 0xe84444], // Feraligatr
    161: [0xc49c74, 0xf4e8d0, 0x6c4c34], // Sentret
    162: [0xd8c4a0, 0x8c643c, 0xf4e4c4], // Furret
    163: [0x9c6c44, 0xf4e4c4, 0x2c2828], // Hoothoot
    164: [0x8c6440, 0xf4e4c0, 0x242024], // Noctowl
    165: [0xe85838, 0xf4e4b4, 0x24242c], // Ledyba
    166: [0xd84434, 0xf4e4b4, 0x24242c], // Ledian
    167: [0x58c448, 0xf4d438, 0x24242c], // Spinarak
    168: [0xe84838, 0x6c4ca4, 0xf4d844], // Ariados
    169: [0x7854a8, 0x4c3474, 0xf4d438], // Crobat
    170: [0x4c78c8, 0xf4e044, 0x284078], // Chinchou
    171: [0x3c68b8, 0xf8e858, 0x243c70], // Lanturn
    172: [0xf8dc48, 0x282830, 0xf08898], // Pichu
    173: [0xf4b4c8, 0xa87868, 0xffe4ee], // Cleffa
    174: [0xf8b8d0, 0xffe4ee, 0xe83848], // Igglybuff
    175: [0xf8f4e4, 0x5098dc, 0xe84444], // Togepi
    176: [0xf6f6f2, 0xe84444, 0x4c94dc], // Togetic
    177: [0x68c448, 0xe84444, 0xf4d438], // Natu
    178: [0x58b848, 0xf4d438, 0xe84444], // Xatu
    179: [0xf6f4d0, 0x4c78c4, 0xf4cc38], // Mareep
    180: [0xf4a4b8, 0xf6f6f0, 0x4c88d4], // Flaaffy
    181: [0xf8d43c, 0xf6f6f0, 0xe84444], // Ampharos
    182: [0x58b848, 0xe84444, 0xf4d438], // Bellossom
    183: [0x50a4e8, 0xf6f8fc, 0xf08898], // Marill
    184: [0x4898dc, 0xf6f8fc, 0xf08898], // Azumarill
    185: [0xa47c48, 0x58a844, 0xf4d448], // Sudowoodo
    186: [0x58c058, 0xf4e878, 0xf088a4], // Politoed
    187: [0xe86478, 0x58b848, 0xf4d448], // Hoppip
    188: [0x68c448, 0xf4d838, 0xe86478], // Skiploom
    189: [0x5888d4, 0xf4f6f8, 0xe84444], // Jumpluff
    190: [0x9c68c4, 0xf4e4a8, 0x6c4490], // Aipom
    191: [0xf4cc38, 0x58a844, 0x7c542c], // Sunkern
    192: [0xf4d438, 0x58a844, 0x7c542c], // Sunflora
    193: [0xd84438, 0x58a848, 0xd8f0f8], // Yanma
    194: [0x68b4e8, 0x345888, 0xb868a8], // Wooper
    195: [0x5ca8dc, 0x4c4884, 0x3c74a8], // Quagsire
    196: [0xd4a4e8, 0xebd0f8, 0xe83c58], // Espeon
    197: [0x343844, 0x4c5060, 0xf8d838], // Umbreon
    198: [0x282c3c, 0xf4cc38, 0xd83844], // Murkrow
    199: [0xf498b4, 0xe84444, 0xf4f4f0], // Slowking
    200: [0x3c587c, 0xe84868, 0xd83848], // Misdreavus
    201: [0x24242c, 0xf4f4f0, 0x5c606c], // Unown
    202: [0x4ca8e8, 0x3688c8, 0x1e2028], // Wobbuffet
    203: [0xf4d448, 0x4c3430, 0xf08898], // Girafarig
    204: [0x5c8498, 0x3c5464, 0xe84848], // Pineco
    205: [0xa4a4b4, 0xd84848, 0x5c5864], // Forretress
    206: [0xf4e488, 0x58a8e4, 0xf4f4f0], // Dunsparce
    207: [0xb478b4, 0x4c58a4, 0xf4d438], // Gligar
    208: [0x9ca4b0, 0x7c8490, 0xd8dce4], // Steelix
    209: [0xf8a4b8, 0x6cb8e8, 0x2a3044], // Snubbull
    210: [0xc8a4d8, 0xa882bc, 0x22222c], // Granbull
    211: [0x488894, 0xf4e8c4, 0xd84848], // Qwilfish
    212: [0xd83838, 0xa82828, 0xf4d848], // Scizor
    213: [0xd83834, 0xf4d848, 0xf4f4f0], // Shuckle
    214: [0x4468a8, 0x344c84, 0xf4cc44], // Heracross
    215: [0x3c5068, 0xe84858, 0xf4d444], // Sneasel
    216: [0xd49454, 0xf4e4b8, 0x7c542c], // Teddiursa
    217: [0x9c6c44, 0xf4cc38, 0x5c3c24], // Ursaring
    218: [0xe85428, 0xffa834, 0xf4d848], // Slugma
    219: [0xe85428, 0x7c7474, 0xffa834], // Magcargo
    220: [0xa47448, 0x6c482c, 0xf0a8b8], // Swinub
    221: [0x9c6c44, 0xf4f0e4, 0x5c3c24], // Piloswine
    222: [0xf4a4b8, 0xf6f8f4, 0x4888d4], // Corsola
    223: [0x7c9cb8, 0xd8dce4, 0x3c5878], // Remoraid
    224: [0xd84838, 0xf4cc38, 0xf4e4b4], // Octillery
    225: [0xd83838, 0xf6f6f2, 0xf4c838], // Delibird
    226: [0x4c78b4, 0xc8dce8, 0x2c4874], // Mantine
    227: [0xb4bcc4, 0xd83838, 0x6c7480], // Skarmory
    228: [0x38343c, 0xe86434, 0xd8d4cc], // Houndour
    229: [0x34343c, 0xe86434, 0xe8e4d8], // Houndoom
    230: [0x4888c4, 0xf4e4b4, 0x2c588c], // Kingdra
    231: [0x68b4e4, 0x484c58, 0xe84848], // Phanpy
    232: [0x7c8490, 0x2c2c34, 0xf4f4f0], // Donphan
    233: [0xf06884, 0x58c4d8, 0xf4d848], // Porygon2
    234: [0xc4945c, 0xf4e4c4, 0x5c3c24], // Stantler
    235: [0xf4e8c4, 0x8c7c68, 0x58a848], // Smeargle
    236: [0xd4a4c4, 0x8c584c, 0x5888c4], // Tyrogue
    237: [0x5888c4, 0xd8c49c, 0x8c6848], // Hitmontop
    238: [0xf4a8c8, 0xf4d848, 0xd83858], // Smoochum
    239: [0xf4cc34, 0x282830, 0xfff0a0], // Elekid
    240: [0xe84834, 0xf8c834, 0xff6820], // Magby
    241: [0xf4a4b8, 0xf4e4b4, 0x2c2c34], // Miltank
    242: [0xf8b4c8, 0xf6f6f2, 0xf4e4d4], // Blissey
    243: [0xf8d438, 0x7858b4, 0x58b8e8], // Raikou
    244: [0xb47448, 0xf4f4f0, 0xd84434], // Entei
    245: [0x58b8e8, 0x8c58c4, 0xf4f6f8], // Suicune
    246: [0x88b868, 0xd84848, 0x2c3428], // Larvitar
    247: [0x6888c4, 0x485c8c, 0x24242c], // Pupitar
    248: [0x78a864, 0x4c7844, 0x5898c8], // Tyranitar
    249: [0xf2f6fc, 0x4c78c8, 0x385898], // Lugia
    250: [0xe84c38, 0xf8d448, 0x4cb858], // Ho-Oh
    251: [0x94dc64, 0x58b448, 0x4898dc], // Celebi
    252: [0x78cc58, 0xd84848, 0xf4dc48], // Treecko
    253: [0x68c454, 0xd84848, 0xf4dc48], // Grovyle
    254: [0x58b848, 0xd84848, 0xf4d444], // Sceptile
    255: [0xf48438, 0xf8d448, 0xe85428], // Torchic
    256: [0xe86c34, 0xf8d858, 0xd83c28], // Combusken
    257: [0xd84838, 0xf8d464, 0xf4f0e4], // Blaziken
    258: [0x58a8e4, 0xd4ecfc, 0xf49438], // Mudkip
    259: [0x52a4dc, 0xd8ecf8, 0xf49038], // Marshtomp
    260: [0x4890d0, 0xd8ecf8, 0xf49038], // Swampert
    261: [0x888c94, 0x383840, 0xe84848], // Poochyena
    262: [0x7c808c, 0x2c2c34, 0xdc4444], // Mightyena
    263: [0xa47448, 0xf0e0c4, 0x5c3c24], // Zigzagoon
    264: [0xf0e4cc, 0x6c4c34, 0xd8d0c0], // Linoone
    265: [0xd84848, 0xf4e4a4, 0xf4c848], // Wurmple
    266: [0xf4f4f0, 0xdcdce4, 0xe85858], // Silcoon
    267: [0xf4d838, 0x48444c, 0xe84444], // Beautifly
    268: [0xc48cd8, 0xa46cb8, 0xe84444], // Cascoon
    269: [0x94c458, 0x7c5498, 0xe84848], // Dustox
    270: [0x58a854, 0x4478b8, 0xf4dc48], // Lotad
    271: [0x4ca858, 0x488c8c, 0xe84848], // Lombre
    272: [0x58b848, 0xc8a464, 0xf4e8a4], // Ludicolo
    273: [0xa87c54, 0x685444, 0xe8d8c0], // Seedot
    274: [0xc48c58, 0x54a848, 0xf4e4c4], // Nuzleaf
    275: [0xb47c48, 0xf4f4f0, 0x4ca044], // Shiftry
    276: [0x3c548c, 0xf4f4f8, 0xd84444], // Taillow
    277: [0x2c447c, 0xf4f4f8, 0xd83c3c], // Swellow
    278: [0xf6f8fc, 0x58a8e4, 0xf4cc44], // Wingull
    279: [0xf4f6f8, 0x58a4dc, 0xf4c844], // Pelipper
    280: [0xf6f8f4, 0x68c468, 0xe84858], // Ralts
    281: [0xf6f8f4, 0x68c46c, 0xe84858], // Kirlia
    282: [0xf4f8f4, 0x68c46c, 0xe84858], // Gardevoir
    283: [0x5ca8e4, 0x385888, 0xf4d848], // Surskit
    284: [0xd8e4f0, 0x5c84b8, 0xe84c4c], // Masquerain
    285: [0xd8c894, 0x68a848, 0xa89464], // Shroomish
    286: [0x5ca848, 0xf4ecd0, 0xd84444], // Breloom
    287: [0xc4a484, 0xe8d4b8, 0xf08898], // Slakoth
    288: [0xf4f2ec, 0xc49c74, 0xe84848], // Vigoroth
    289: [0xa88464, 0xe8d4c0, 0xf094a4], // Slaking
    290: [0x9ca494, 0x68a464, 0xd8c8a8], // Nincada
    291: [0x38343c, 0xf4cc3c, 0xd8e8f8], // Ninjask
    292: [0xc89854, 0x8c6838, 0xf4ecc8], // Shedinja
    293: [0xf4a8d0, 0xf8e084, 0x5c446c], // Whismur
    294: [0x6c68b8, 0xf4d848, 0xc84878], // Loudred
    295: [0x5c5ca8, 0xd8446c, 0xf4d848], // Exploud
    296: [0xf4d848, 0x3c3c48, 0xe86858], // Makuhita
    297: [0xf4e4a4, 0x3c445c, 0xe86434], // Hariyama
    298: [0x50a4e8, 0xf6f8fc, 0xf08898], // Azurill
    299: [0x6c7894, 0x4c5468, 0xe84848], // Nosepass
    300: [0xf4a4b4, 0xf8ecd0, 0xd86884], // Skitty
    301: [0xd498b8, 0xf8ecd4, 0x9c6484], // Delcatty
    302: [0x7860a8, 0x58d8f4, 0xe83848], // Sableye
    303: [0x2c2c34, 0xf4d458, 0xe84858], // Mawile
    304: [0xa4acb8, 0x3c404c, 0x58a8e8], // Aron
    305: [0x9ca4b0, 0x444c58, 0x58a8e8], // Lairon
    306: [0x9ca4b0, 0x4c5460, 0x58a8e0], // Aggron
    307: [0x5c88c4, 0xf4f4f8, 0xe85878], // Meditite
    308: [0xd8d8e0, 0xd84468, 0xf4d448], // Medicham
    309: [0x58c068, 0xf4d848, 0x388448], // Electrike
    310: [0x4c78c8, 0xf8d838, 0x2c4884], // Manectric
    311: [0xf8f0c0, 0xe84848, 0xf4c838], // Plusle
    312: [0xf8f0c0, 0x4898e4, 0xf4c838], // Minun
    313: [0x686894, 0xd84858, 0xf8e058], // Volbeat
    314: [0x8868a8, 0xf4d848, 0xf8c8d8], // Illumise
    315: [0x68c458, 0xe84458, 0x4488e4], // Roselia
    316: [0x78c858, 0x3c3c44, 0xf4d844], // Gulpin
    317: [0x9468b4, 0x38343c, 0xf4c838], // Swalot
    318: [0x3c5ca8, 0xd84444, 0xf4d448], // Carvanha
    319: [0x3868b0, 0xf4f6f8, 0xf4d448], // Sharpedo
    320: [0x5898dc, 0xf4ecd0, 0x3464a4], // Wailmer
    321: [0x4488d4, 0xf4ecd4, 0x2c5898], // Wailord
    322: [0xf4d458, 0x5ca848, 0xc89444], // Numel
    323: [0xd85c34, 0x4c4c58, 0x5888c4], // Camerupt
    324: [0xc86438, 0x545058, 0xf49438], // Torkoal
    325: [0xa4a4b4, 0xf498b4, 0x646474], // Spoink
    326: [0x9c64b4, 0x383440, 0xf4d448], // Grumpig
    327: [0xf4e4c0, 0xd85848, 0xc4a484], // Spinda
    328: [0xe8883c, 0xf4e8c4, 0x9c5424], // Trapinch
    329: [0xa8dc64, 0x4ca848, 0xf4d448], // Vibrava
    330: [0x78cc64, 0x489c48, 0xe84848], // Flygon
    331: [0x5cb84c, 0xf4d838, 0x387828], // Cacnea
    332: [0x48983c, 0x2c5428, 0xf4d438], // Cacturne
    333: [0x68b8e8, 0xf6f8fc, 0x4488c4], // Swablu
    334: [0x68b8e8, 0xf6f8fc, 0xf4cc44], // Altaria
    335: [0xf4f4f0, 0xd84448, 0x2c2c34], // Zangoose
    336: [0x2c2838, 0xf4cc38, 0xd83848], // Seviper
    337: [0xd4c898, 0x8c8464, 0xe84444], // Lunatone
    338: [0xe88438, 0xf4c848, 0xc84824], // Solrock
    339: [0x9ca4b8, 0x4c5878, 0x6c94c8], // Barboach
    340: [0x4468a4, 0xf4d448, 0x6894d4], // Whiscash
    341: [0xe85c44, 0xf4e4c4, 0x2c2c34], // Corphish
    342: [0xc83c34, 0x3c588c, 0xf4d448], // Crawdaunt
    343: [0xc89c64, 0xe8d0a4, 0x9c4834], // Baltoy
    344: [0x444048, 0xf4ecc4, 0xd84848], // Claydol
    345: [0x9c68b8, 0xe884a4, 0xf4d848], // Lileep
    346: [0x58a868, 0xe884a8, 0xf4dc48], // Cradily
    347: [0x648c94, 0xe84848, 0xd8d8c4], // Anorith
    348: [0x4c6c9c, 0xe8c448, 0xd84444], // Armaldo
    349: [0xc8a878, 0x5888b8, 0x9c845c], // Feebas
    350: [0xf4ecd0, 0xe8647c, 0x58a8e4], // Milotic
    351: [0xc8ccd8, 0x9ca4b4, 0x484c58], // Castform
    352: [0x58c458, 0xe84848, 0xf4d848], // Kecleon
    353: [0x444c6c, 0x6c7498, 0x58c8e8], // Shuppet
    354: [0x4c4c64, 0xf4d43c, 0xe84858], // Banette
    355: [0x3c3c44, 0xe8e4dc, 0xe83838], // Duskull
    356: [0x787484, 0x4c4854, 0xe83838], // Dusclops
    357: [0x7c6448, 0x4ca848, 0xf4d448], // Tropius
    358: [0x9cd4f4, 0xe84848, 0xf4e4c4], // Chimecho
    359: [0xf4f6f8, 0x3c4458, 0xe84448], // Absol
    360: [0x58b0e8, 0x3888c8, 0x222228], // Wynaut
    361: [0x38343c, 0xf4a838, 0x58b8e8], // Snorunt
    362: [0x9ca4b4, 0x3c4454, 0x58c8f4], // Glalie
    363: [0x68a8e4, 0xf4ecd0, 0x3c6ca4], // Spheal
    364: [0x5898dc, 0xf4f4f8, 0x3c6ca4], // Sealeo
    365: [0x4884c8, 0xf4f4f8, 0xf4d498], // Walrein
    366: [0x58a8e4, 0xf498b4, 0x34649c], // Clamperl
    367: [0x4c88c4, 0xf49438, 0xf4f0d8], // Huntail
    368: [0xf498b8, 0xc8649c, 0xf8e0e8], // Gorebyss
    369: [0x9c8874, 0x746454, 0xd84848], // Relicanth
    370: [0xf4a4b8, 0xf8dce4, 0xd87490], // Luvdisc
    371: [0x5ca4dc, 0xf4e4b4, 0x3c6ca4], // Bagon
    372: [0xdce0e8, 0x848c9c, 0x4c5464], // Shelgon
    373: [0x4c88c8, 0xe84c44, 0xf4e4a0], // Salamence
    374: [0x5888b8, 0xa8b4c4, 0xe84444], // Beldum
    375: [0x5888b8, 0xd4dce4, 0xe84444], // Metang
    376: [0x5888b8, 0xd8dce4, 0xe84444], // Metagross
    377: [0xb49468, 0x785c38, 0xe85828], // Regirock
    378: [0x88d4f4, 0x58a8dc, 0xf4d848], // Regice
    379: [0x9ca4b0, 0x383c48, 0xe84444], // Registeel
    380: [0xd84848, 0xf4f4f8, 0x4888d4], // Latias
    381: [0x4c88dc, 0xf4f4f8, 0xd84444], // Latios
    382: [0x3868b8, 0xf4f6f8, 0xe84448], // Kyogre
    383: [0xd84034, 0x383840, 0xf4d444], // Groudon
    384: [0x48a858, 0x2c6c38, 0xf4d444], // Rayquaza
    385: [0xf4f4f8, 0xf4d444, 0x58b8c8], // Jirachi
    386: [0xe86444, 0x38688c, 0x9c64b4], // Deoxys
    387: [0x88cc54, 0x9c7448, 0xf4e488], // Turtwig
    388: [0x78bc48, 0x8c6844, 0xf4d43c], // Grotle
    389: [0x68a848, 0x8c6844, 0x488838], // Torterra
    390: [0xf0843c, 0xf8e0a4, 0xff4818], // Chimchar
    391: [0xe87434, 0xf4f0e4, 0x4898dc], // Monferno
    392: [0xe86834, 0xf4f0e4, 0xf4cc44], // Infernape
    393: [0x60b0e8, 0xf4f8fc, 0xf4cc44], // Piplup
    394: [0x4884c4, 0xf4f8fc, 0xf4cc44], // Prinplup
    395: [0x385078, 0x68a4dc, 0xf4cc44], // Empoleon
    396: [0x645448, 0xf4f4f0, 0xe89438], // Starly
    397: [0x58483c, 0xf4f4f0, 0xd84838], // Staravia
    398: [0x4c4038, 0xf4f4f0, 0xd83838], // Staraptor
    399: [0xb4844c, 0xf4e4b8, 0x6c4c2c], // Bidoof
    400: [0x9c6c3c, 0xf4e4c4, 0x5c3c24], // Bibarel
    401: [0xd84838, 0xf4e4b4, 0x2c2c34], // Kricketot
    402: [0xc8382c, 0xf4d898, 0x2c2c34], // Kricketune
    403: [0x68a8e8, 0x2c3444, 0xf4d838], // Shinx
    404: [0x4c7cc8, 0x282c3c, 0xf4d838], // Luxio
    405: [0x3c588c, 0x282834, 0xf8d438], // Luxray
    406: [0x78c848, 0xf4d83c, 0x3c7828], // Budew
    407: [0x58b84c, 0xf4f4f0, 0xe83c54], // Roserade
    408: [0x646874, 0x4898dc, 0x3c404c], // Cranidos
    409: [0x585c68, 0x4888dc, 0xf4f4f8], // Rampardos
    410: [0xc8a464, 0x4c4c54, 0x9ca4b0], // Shieldon
    411: [0x9ca4b0, 0x4c4c54, 0xf4d864], // Bastiodon
    412: [0x689c44, 0x38343c, 0xf4d438], // Burmy
    413: [0x5ca044, 0x38343c, 0xf4d448], // Wormadam
    414: [0xe89438, 0x443c34, 0xf4e4a4], // Mothim
    415: [0xf4c838, 0x38343c, 0xd87c24], // Combee
    416: [0xf4c834, 0x343038, 0xe83c44], // Vespiquen
    417: [0xf4f6f8, 0x78c4f0, 0xf4d448], // Pachirisu
    418: [0xf08434, 0xf4e4a4, 0x58a8e4], // Buizel
    419: [0xe8742c, 0xf4e49c, 0x4c98d8], // Floatzel
    420: [0xe86894, 0x58a844, 0xf4a4c4], // Cherubi
    421: [0xe86894, 0xf4d848, 0x9c4874], // Cherrim
    422: [0xf488b4, 0xf4e8c4, 0xd86494], // Shellos
    423: [0xec78a8, 0xf4e4b4, 0x8c5434], // Gastrodon
    424: [0xa474c8, 0xf4e0a4, 0xd84888], // Ambipom
    425: [0x8c64c4, 0xf4d83c, 0xf4f4f8], // Drifloon
    426: [0x7850b4, 0xf4d438, 0xf4f4f8], // Drifblim
    427: [0x9c6c44, 0xf4e0b8, 0x6c482c], // Buneary
    428: [0xb48454, 0xf4e4c4, 0x785434], // Lopunny
    429: [0x78489c, 0xd83878, 0xf4d448], // Mismagius
    430: [0x2c3448, 0xf4f4f8, 0xd83c48], // Honchkrow
    431: [0x9ca4b8, 0xf4f4f8, 0xf4d448], // Glameow
    432: [0x8c94a8, 0xf4f4f8, 0xd8a874], // Purugly
    433: [0xf4cc3c, 0xf4f4f0, 0xe84848], // Chingling
    434: [0x6c4c88, 0xf4e8c4, 0x3c2c4c], // Stunky
    435: [0x5c407c, 0xf4e8c4, 0x342444], // Skuntank
    436: [0x4c889c, 0x2c5464, 0xf4d448], // Bronzor
    437: [0x487c94, 0x2c5064, 0xe84844], // Bronzong
    438: [0xa87c4c, 0x58a844, 0xf4d448], // Bonsly
    439: [0xf4a8c4, 0x5888d4, 0xf4f4f8], // Mime Jr.
    440: [0xf4a8c4, 0xf8e4ec, 0xf4f4f8], // Happiny
    441: [0x38343c, 0x4ca8e8, 0xf4d438], // Chatot
    442: [0x7c48a4, 0x58c458, 0x482c5c], // Spiritomb
    443: [0x4c6ca8, 0xd84848, 0x384c7c], // Gible
    444: [0x4864a0, 0xd84848, 0xf4d448], // Gabite
    445: [0x446098, 0xd84848, 0xf4cc44], // Garchomp
    446: [0x3c6c7c, 0xf4e4c4, 0x284c58], // Munchlax
    447: [0x4888d4, 0x2c3444, 0xf4e094], // Riolu
    448: [0x4888d4, 0x2c3444, 0xf4e094], // Lucario
    449: [0xd4b474, 0x8c6c3c, 0x5c482c], // Hippopotas
    450: [0xc4a464, 0x745834, 0x483824], // Hippowdon
    451: [0x7858a4, 0x4c346c, 0xd8e8f8], // Skorupi
    452: [0x7c4c9c, 0x482c64, 0xe84858], // Drapion
    453: [0x4878b4, 0xf48438, 0xf4f4f8], // Croagunk
    454: [0x3c649c, 0xe84848, 0xf4d448], // Toxicroak
    455: [0x68b848, 0xe84858, 0xf4d848], // Carnivine
    456: [0x383c48, 0x58c4f4, 0xf498b8], // Finneon
    457: [0x2c3444, 0x58c8f4, 0x4478c4], // Lumineon
    458: [0x5898dc, 0xf4f4f8, 0xd84848], // Mantyke
    459: [0xf4f6f8, 0x6c4c34, 0x4ca858], // Snover
    460: [0xf4f6f8, 0x4ca858, 0x58b8e8], // Abomasnow
    461: [0x384054, 0xe84858, 0xf4d444], // Weavile
    462: [0xa4b0be, 0xe84444, 0x4888d8], // Magnezone
    463: [0xf498b4, 0xf8e8b8, 0xe8547c], // Lickilicky
    464: [0x8c847c, 0xe87434, 0x58544c], // Rhyperior
    465: [0x3c64b4, 0x16161c, 0xdc4444], // Tangrowth
    466: [0xf4cc34, 0x282830, 0xe84434], // Electivire
    467: [0xe84834, 0xf8c834, 0x383840], // Magmortar
    468: [0xf4f6f8, 0xe84848, 0x4888dc], // Togekiss
    469: [0x4c9458, 0xd84444, 0x2c5434], // Yanmega
    470: [0xf4e4a8, 0x58b84c, 0x3b8434], // Leafeon
    471: [0x8ce0f4, 0x2c6c84, 0x244c68], // Glaceon
    472: [0x7868a8, 0x3c3454, 0xf4d448], // Gliscor
    473: [0x8c6444, 0x4c88c4, 0xf4f4f8], // Mamoswine
    474: [0xf06888, 0x58c4d8, 0xf4d848], // Porygon-Z
    475: [0xf4f6f8, 0x4ca858, 0xe84458], // Gallade
    476: [0x58688c, 0xd84444, 0x384058], // Probopass
    477: [0x5c5864, 0xf4d448, 0xe83838], // Dusknoir
    478: [0xf4f6f8, 0x9c64b4, 0xd84848], // Froslass
    479: [0xf07834, 0x58c8f4, 0xf4f4f8], // Rotom
    480: [0xc4ccd8, 0xf4cc38, 0xe84848], // Uxie
    481: [0xc4ccd8, 0xe86ca4, 0xe84848], // Mesprit
    482: [0xc4ccd8, 0x4c98e4, 0xe84848], // Azelf
    483: [0x486498, 0xa8b8cc, 0x68d4f4], // Dialga
    484: [0xf0e4f4, 0x9c68b4, 0xe85894], // Palkia
    485: [0xb45c44, 0x7c8490, 0xf49838], // Heatran
    486: [0xf4f4ec, 0xf4cc38, 0x4ca858], // Regigigas
    487: [0x64606c, 0xd84448, 0xf4cc44], // Giratina
    488: [0xf4c8dc, 0xf4d448, 0x5888d4], // Cresselia
    489: [0x58a8f4, 0xf4d848, 0xe84848], // Phione
    490: [0x4c98f0, 0xf4d848, 0xe84848], // Manaphy
    491: [0x2c2c34, 0xf4f6f8, 0xe83c44], // Darkrai
    492: [0xf4f6f0, 0x58c448, 0xf47898], // Shaymin
    493: [0xf6f6f2, 0x646874, 0xf4cc44], // Arceus
    494: [0xf8e8c0, 0xf07834, 0x4898dc], // Victini
    495: [0x68c458, 0xf4ec9c, 0xf4c838], // Snivy
    496: [0x5cb84c, 0xf4ec9c, 0xf4c838], // Servine
    497: [0x4ca844, 0xf4f0b8, 0xf4c838], // Serperior
    498: [0xf07834, 0x383438, 0xf4cc44], // Tepig
    499: [0xe8642c, 0x343038, 0xf4c838], // Pignite
    500: [0xd84c2c, 0x343038, 0xffc834], // Emboar
  };

  function hashColor(baseHex, dex, shift) {
    const r = (baseHex >> 16) & 255;
    const g = (baseHex >> 8) & 255;
    const b = baseHex & 255;
    const s1 = Math.sin(dex * 12.9898 + shift * 78.233) * 43758.5453;
    const t = (s1 - Math.floor(s1)) * 2 - 1; // -1..1
    const s2 = Math.sin(dex * 39.346 + shift * 11.135) * 24634.6345;
    const u = (s2 - Math.floor(s2)) * 2 - 1;
    const nr = Math.max(24, Math.min(248, Math.round(r + t * 28 + u * 12)));
    const ng = Math.max(24, Math.min(248, Math.round(g + u * 28 - t * 10)));
    const nb = Math.max(24, Math.min(248, Math.round(b - t * 22 + u * 16)));
    return (nr << 16) | (ng << 8) | nb;
  }

  function pickArchetype(dex, typeKey) {
    if (CRAB_DEX.has(dex)) return "crab";
    if (BUTTERFLY_DEX.has(dex)) return "butterfly";
    if (FISH_DEX.has(dex)) return "fish";
    if (BIRD_DEX.has(dex)) return "bird";
    if (SERPENT_DEX.has(dex)) return "serpent";
    if (FLOAT_DEX.has(dex)) return "floater";
    if (DRAGON_DEX.has(dex)) return "dragon";
    if (SHELL_DEX.has(dex)) return "shell";
    if (ROUND_DEX.has(dex)) return "round";
    if (QUAD_DEX.has(dex)) return "quadruped";
    if (typeKey === "bug") return dex % 2 === 0 ? "bug" : "bird";
    if (typeKey === "flying") return "bird";
    if (typeKey === "ghost") return "floater";
    if (typeKey === "rock" || typeKey === "steel") return "golem";
    if (typeKey === "dragon") return "dragon";
    if (typeKey === "fairy") return "round";
    return dex % 3 === 0 ? "quadruped" : "biped";
  }

  function hexStr(h) {
    return "#" + ("000000" + (h & 0xffffff).toString(16)).slice(-6);
  }

  function buildCatalog() {
    const species = {};
    const order = [];
    const byBiome = {
      plains: [],
      forest: [],
      hills: [],
      beach: [],
      river: [],
      lake: [],
      ocean: [],
      mountain: [],
    };

    for (let i = 0; i < NAMES_500.length; i++) {
      const dex = i + 1;
      const name = NAMES_500[i];
      const code = TYPE_CODES[i] || "n";
      const typeKey = CODE_TO_TYPE[code] || "normal";
      const tm = TYPE_META[typeKey];
      const customKey = CUSTOM_MODELS[dex] || null;
      const id = customKey || "p" + dex;
      const archetype = pickArchetype(dex, typeKey);

      const basePal = ICONIC_COLORS[dex] || TYPE_PAL[typeKey];
      const c1 = ICONIC_COLORS[dex] ? basePal[0] : hashColor(basePal[0], dex, 1);
      const c2 = ICONIC_COLORS[dex] ? basePal[1] : hashColor(basePal[1], dex, 2);
      const c3 = ICONIC_COLORS[dex] ? basePal[2] : hashColor(basePal[2], dex, 3);

      const isWaterOnly = archetype === "fish" || dex === 116 || dex === 72;
      const habitat = isWaterOnly ? "water" : tm.habitat;
      const hover =
        dex === 151 || dex === 150 || dex === 121 || archetype === "floater" || archetype === "butterfly"
          ? 0.28
          : typeKey === "ghost"
            ? 0.2
            : 0;
      const scale =
        dex === 143 || dex === 6 || dex === 130 || dex === 9 || dex === 3
          ? 1.28
          : dex === 149 || dex === 131 || dex === 150
            ? 1.18
            : dex === 151
              ? 0.86
              : 0.88 + ((dex * 37) % 8) * 0.035;

      const entry = {
        id: id,
        dex: dex,
        name: name,
        typeKey: typeKey,
        type: tm.label,
        archetype: archetype,
        custom: customKey,
        colors: [c1, c2, c3],
        color: hexStr(c1),
        biomeHint: isWaterOnly ? "Ríos, lagos y océanos" : tm.biomeHint,
        biomes: isWaterOnly ? ["river", "lake", "ocean"] : tm.biomes,
        habitat: habitat,
        speed: tm.speed,
        jump: tm.jump,
        hopChance: tm.hop,
        hover: hover,
        radius: archetype === "dragon" || archetype === "golem" ? 0.42 : 0.32,
        height: archetype === "dragon" || archetype === "golem" ? 1.15 : archetype === "fish" ? 0.65 : 0.92,
        scale: scale,
      };

      species[id] = entry;
      order.push(id);

      for (let b = 0; b < entry.biomes.length; b++) {
        const bk = entry.biomes[b];
        if (byBiome[bk]) {
          byBiome[bk].push(id);
          // Give beloved signature & iconic models slightly higher representation so players can encounter them
          if (customKey || dex === 6 || dex === 130 || dex === 148 || dex === 150 || dex === 151) {
            byBiome[bk].push(id);
            byBiome[bk].push(id);
          }
        }
      }
    }

    return { species: species, order: order, byBiome: byBiome };
  }

  const catalog = buildCatalog();
  FC.POKEMON_SPECIES = catalog.species;
  FC.POKEMON_ORDER = catalog.order;
  FC.POKEMON_BY_BIOME = catalog.byBiome;
})();

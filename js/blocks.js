/* Block ids, names, and placement rules. No living things — terrain and plants only. */
(function () {
  const FC = (window.FC = window.FC || {});

  const AIR = 0;
  const GRASS = 1;
  const DIRT = 2;
  const STONE = 3;
  const SAND = 4;
  const WATER = 5;
  const LOG = 6;
  const LEAVES = 7;
  const SNOW = 8;
  const PLANKS = 9;
  const GLASS = 10;
  const COBBLE = 11;
  const GRAVEL = 12;
  const SANDSTONE = 13;
  const FLOWER_Y = 14;
  const FLOWER_R = 15;
  const FLOWER_B = 16;
  const FLOWER_P = 17;
  const TALLGRASS = 18;
  const PINE_LOG = 19;
  const PINE_LEAVES = 20;
  const CLAY = 21;
  const BEDROCK = 22;
  const CLOUD = 23;
  const POKEBALL = 24;
  const POKEBALL_BLUE = 25;
  const POKEBALL_BLACK = 26;
  const COPPER = 27;
  const DIAMOND = 28;
  const STEEL = 29;
  const BRONZE = 30;
  const GOLD = 31;
  const VOLCANIC = 32;
  const WINDOW_X = 33;
  const WINDOW_Z = 34;
  const DOOR_X_CLOSED = 35;
  const DOOR_X_OPEN = 36;
  const DOOR_Z_CLOSED = 37;
  const DOOR_Z_OPEN = 38;
  const BED = 39;
  const BOOKSHELF = 40;
  const FIRE_PIT = 41;

  const NAMES = {
    1: "Hierba",
    2: "Tierra",
    3: "Piedra",
    4: "Arena",
    5: "Agua",
    6: "Tronco",
    7: "Hojas",
    8: "Nieve",
    9: "Tablas",
    10: "Cristal",
    11: "Roca",
    12: "Grava",
    13: "Arenisca",
    14: "Flor amarilla",
    15: "Flor roja",
    16: "Flor azul",
    17: "Flor rosa",
    18: "Pasto",
    19: "Tronco de pino",
    20: "Hojas de pino",
    21: "Arcilla",
    22: "Roca madre",
    23: "Nube",
    24: "Pokébola Roja",
    25: "Pokébola Azul",
    26: "Pokébola Negra",
    27: "Cobre",
    28: "Diamante",
    29: "Acero",
    30: "Bronce",
    31: "Oro",
    32: "Roca volcánica",
    33: "Ventana",
    34: "Ventana",
    35: "Puerta",
    36: "Puerta (abierta)",
    37: "Puerta",
    38: "Puerta (abierta)",
    39: "Cama",
    40: "Librero",
    41: "Fogata",
  };

  const BUILDING_MATERIALS = [
    COPPER, DIAMOND, STEEL, BRONZE, GOLD, VOLCANIC,
    GRASS, DIRT, STONE, COBBLE, SAND, SANDSTONE, GRAVEL, CLAY,
    LOG, PINE_LOG, PLANKS, LEAVES, PINE_LEAVES, GLASS, WATER, SNOW, CLOUD,
  ];
  const FURNITURE_ITEMS = [
    BED, BOOKSHELF, FLOWER_Y, FLOWER_R, FLOWER_B, FLOWER_P, TALLGRASS,
  ];
  const DOOR_WINDOW_ITEMS = [DOOR_X_CLOSED, WINDOW_X];
  const LIGHTING_ITEMS = [FIRE_PIT];
  const POKEBALL_ITEMS = [POKEBALL, POKEBALL_BLUE, POKEBALL_BLACK];
  const BUILDING_ITEMS = BUILDING_MATERIALS;
  const HOTBAR = [POKEBALL, GRASS, DIRT, STONE, SAND, LOG, LEAVES, PLANKS, GLASS, WATER, SNOW, COBBLE];

  const TILE = {
    grassTop: 0,
    grassSide: 1,
    dirt: 2,
    stone: 3,
    sand: 4,
    water: 5,
    logSide: 6,
    logTop: 7,
    leaves: 8,
    snow: 9,
    planks: 10,
    glass: 11,
    cobble: 12,
    gravel: 13,
    sandstone: 14,
    flowerY: 15,
    flowerR: 16,
    flowerB: 17,
    flowerP: 18,
    tallgrass: 19,
    pineSide: 20,
    pineTop: 21,
    pineLeaves: 22,
    clay: 23,
    bedrock: 24,
    cloud: 25,
    copper: 26,
    diamond: 27,
    steel: 28,
    bronze: 29,
    gold: 30,
    volcanic: 31,
    windowPane: 32,
    doorPanel: 33,
    bedTop: 34,
    bedPillow: 35,
    bookshelfSide: 36,
    fireEmber: 37,
  };

  function isDoor(id) {
    return id === DOOR_X_CLOSED || id === DOOR_X_OPEN || id === DOOR_Z_CLOSED || id === DOOR_Z_OPEN;
  }

  function isWindow(id) {
    return id === WINDOW_X || id === WINDOW_Z;
  }

  function isCustomShape(id) {
    return isDoor(id) || isWindow(id) || id === BED || id === FIRE_PIT;
  }

  function toggleDoor(id) {
    if (id === DOOR_X_CLOSED) return DOOR_X_OPEN;
    if (id === DOOR_X_OPEN) return DOOR_X_CLOSED;
    if (id === DOOR_Z_CLOSED) return DOOR_Z_OPEN;
    if (id === DOOR_Z_OPEN) return DOOR_Z_CLOSED;
    return id;
  }

  function isPlant(id) {
    return id === FLOWER_Y || id === FLOWER_R || id === FLOWER_B || id === FLOWER_P || id === TALLGRASS;
  }

  function isPokeball(id) {
    return id === POKEBALL || id === POKEBALL_BLUE || id === POKEBALL_BLACK;
  }

  function isItem(id) {
    return isPokeball(id);
  }

  function isSolid(id) {
    if (id === DOOR_X_OPEN || id === DOOR_Z_OPEN) return false;
    return id !== AIR && id !== WATER && !isPlant(id) && !isItem(id);
  }

  function isOpaqueCube(id) {
    return isSolid(id) && id !== GLASS && id !== LEAVES && id !== PINE_LEAVES && !isCustomShape(id);
  }

  function hidesFace(id, neighbor) {
    if (neighbor === AIR || neighbor === WATER || isPlant(neighbor)) return false;
    if (isOpaqueCube(neighbor)) return true;
    if ((id === LEAVES || id === PINE_LEAVES) && (neighbor === LEAVES || neighbor === PINE_LEAVES)) return true;
    if (id === GLASS && neighbor === GLASS) return true;
    return false;
  }

  function hardness(id) {
    if (id === BEDROCK) return Infinity;
    if (isPlant(id) || id === WATER) return 0.1;
    if (id === LEAVES || id === PINE_LEAVES || id === GLASS || id === CLOUD || isWindow(id)) return 0.16;
    if (id === SAND || id === DIRT || id === GRAVEL || id === GRASS || id === SNOW) return 0.2;
    if (id === LOG || id === PINE_LOG || id === PLANKS || id === CLAY || id === BED || id === BOOKSHELF || isDoor(id)) return 0.24;
    return 0.28;
  }

  function canReplace(target, placed) {
    if (target === BEDROCK) return false;
    if (target === AIR || isPlant(target)) return true;
    if (target === WATER && placed !== WATER) return true;
    return false;
  }

  function tileFor(id, face) {
    const top = face === "py";
    const bottom = face === "ny";
    switch (id) {
      case GRASS:
        if (top) return TILE.grassTop;
        if (bottom) return TILE.dirt;
        return TILE.grassSide;
      case DIRT:
        return TILE.dirt;
      case STONE:
        return TILE.stone;
      case SAND:
        return TILE.sand;
      case WATER:
        return TILE.water;
      case LOG:
        return top || bottom ? TILE.logTop : TILE.logSide;
      case LEAVES:
        return TILE.leaves;
      case SNOW:
        return TILE.snow;
      case PLANKS:
        return TILE.planks;
      case GLASS:
        return TILE.glass;
      case COBBLE:
        return TILE.cobble;
      case GRAVEL:
        return TILE.gravel;
      case SANDSTONE:
        return TILE.sandstone;
      case PINE_LOG:
        return top || bottom ? TILE.pineTop : TILE.pineSide;
      case PINE_LEAVES:
        return TILE.pineLeaves;
      case CLAY:
        return TILE.clay;
      case BEDROCK:
        return TILE.bedrock;
      case CLOUD:
        return TILE.cloud;
      case COPPER:
        return TILE.copper;
      case DIAMOND:
        return TILE.diamond;
      case STEEL:
        return TILE.steel;
      case BRONZE:
        return TILE.bronze;
      case GOLD:
        return TILE.gold;
      case VOLCANIC:
        return TILE.volcanic;
      case WINDOW_X:
      case WINDOW_Z:
        return TILE.windowPane;
      case DOOR_X_CLOSED:
      case DOOR_X_OPEN:
      case DOOR_Z_CLOSED:
      case DOOR_Z_OPEN:
        return TILE.doorPanel;
      case BED:
        return top ? TILE.bedTop : TILE.planks;
      case BOOKSHELF:
        return top || bottom ? TILE.planks : TILE.bookshelfSide;
      case FIRE_PIT:
        return top ? TILE.fireEmber : TILE.cobble;
      default:
        return TILE.stone;
    }
  }

  function plantTile(id) {
    if (id === FLOWER_Y) return TILE.flowerY;
    if (id === FLOWER_R) return TILE.flowerR;
    if (id === FLOWER_B) return TILE.flowerB;
    if (id === FLOWER_P) return TILE.flowerP;
    return TILE.tallgrass;
  }

  FC.AIR = AIR;
  FC.GRASS = GRASS;
  FC.DIRT = DIRT;
  FC.STONE = STONE;
  FC.SAND = SAND;
  FC.WATER = WATER;
  FC.LOG = LOG;
  FC.LEAVES = LEAVES;
  FC.SNOW = SNOW;
  FC.PLANKS = PLANKS;
  FC.GLASS = GLASS;
  FC.COBBLE = COBBLE;
  FC.GRAVEL = GRAVEL;
  FC.SANDSTONE = SANDSTONE;
  FC.FLOWER_Y = FLOWER_Y;
  FC.FLOWER_R = FLOWER_R;
  FC.FLOWER_B = FLOWER_B;
  FC.FLOWER_P = FLOWER_P;
  FC.TALLGRASS = TALLGRASS;
  FC.PINE_LOG = PINE_LOG;
  FC.PINE_LEAVES = PINE_LEAVES;
  FC.CLAY = CLAY;
  FC.BEDROCK = BEDROCK;
  FC.CLOUD = CLOUD;
  FC.POKEBALL = POKEBALL;
  FC.POKEBALL_BLUE = POKEBALL_BLUE;
  FC.POKEBALL_BLACK = POKEBALL_BLACK;
  FC.COPPER = COPPER;
  FC.DIAMOND = DIAMOND;
  FC.STEEL = STEEL;
  FC.BRONZE = BRONZE;
  FC.GOLD = GOLD;
  FC.VOLCANIC = VOLCANIC;
  FC.WINDOW_X = WINDOW_X;
  FC.WINDOW_Z = WINDOW_Z;
  FC.DOOR_X_CLOSED = DOOR_X_CLOSED;
  FC.DOOR_X_OPEN = DOOR_X_OPEN;
  FC.DOOR_Z_CLOSED = DOOR_Z_CLOSED;
  FC.DOOR_Z_OPEN = DOOR_Z_OPEN;
  FC.BED = BED;
  FC.BOOKSHELF = BOOKSHELF;
  FC.FIRE_PIT = FIRE_PIT;
  FC.BUILDING_MATERIALS = BUILDING_MATERIALS;
  FC.FURNITURE_ITEMS = FURNITURE_ITEMS;
  FC.DOOR_WINDOW_ITEMS = DOOR_WINDOW_ITEMS;
  FC.LIGHTING_ITEMS = LIGHTING_ITEMS;
  FC.POKEBALL_ITEMS = POKEBALL_ITEMS;
  FC.BUILDING_ITEMS = BUILDING_ITEMS;
  FC.NAMES = NAMES;
  FC.HOTBAR = HOTBAR;
  FC.TILE = TILE;
  FC.isDoor = isDoor;
  FC.isWindow = isWindow;
  FC.isCustomShape = isCustomShape;
  FC.toggleDoor = toggleDoor;
  FC.isPokeball = isPokeball;
  FC.isItem = isItem;
  FC.isPlant = isPlant;
  FC.isSolid = isSolid;
  FC.isOpaqueCube = isOpaqueCube;
  FC.hidesFace = hidesFace;
  FC.hardness = hardness;
  FC.canReplace = canReplace;
  FC.tileFor = tileFor;
  FC.plantTile = plantTile;
})();

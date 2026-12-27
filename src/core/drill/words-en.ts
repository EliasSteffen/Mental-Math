// Word lists (English) for Word scramble and Opposites. Curated: common words, no words that are also an anagram of
// another common word (e.g. LEMON/MELON, HORSE/SHORE, GARDEN/DANGER, OCEAN/CANOE). Tests check lengths and duplicates.
import type { OppositeEntry } from './opposite.ts';

/** Word scramble: words by length 4 … 8 (tier 0 … 4). */
export const ANAGRAM_EN: readonly (readonly string[])[] = [
  ['TREE', 'BOOK', 'FISH', 'BIRD', 'MOON', 'DOOR', 'CAKE', 'MILK', 'FROG', 'KING', 'DUCK', 'GOLD', 'SAND', 'DESK', 'SOCK',
    'HAND', 'BELL', 'CORN', 'FORK', 'HILL', 'ROOF', 'SOUP', 'BOAT', 'FARM', 'KITE', 'GIFT', 'BULB', 'DRUM', 'JAZZ', 'WIND'],
  ['HOUSE', 'CHAIR', 'APPLE', 'TIGER', 'PIANO', 'RIVER', 'BEACH', 'TRAIN', 'PLANT', 'SHEEP', 'CLOCK', 'CHESS', 'GHOST',
    'HONEY', 'JUICE', 'KNIFE', 'MOUSE', 'PIZZA', 'QUEEN', 'SPOON', 'STORM', 'SUGAR', 'WATCH', 'ZEBRA', 'CANDY', 'EAGLE',
    'FENCE', 'GLASS', 'MAGIC', 'RADIO', 'SALAD', 'SKIRT'],
  ['BUTTER', 'PENCIL', 'ORANGE', 'BANANA', 'WINTER', 'SUMMER', 'AUTUMN', 'BRIDGE', 'CARPET', 'DOCTOR', 'GUITAR', 'HAMMER',
    'ISLAND', 'JACKET', 'KETTLE', 'LADDER', 'MIRROR', 'MONKEY', 'PLANET', 'POCKET', 'RABBIT', 'ROCKET', 'SCHOOL', 'TICKET',
    'TOMATO', 'TURTLE', 'VIOLIN', 'WINDOW', 'BOTTLE', 'CAMERA'],
  ['BALLOON', 'BICYCLE', 'BLANKET', 'CABBAGE', 'CAPTAIN', 'CHICKEN', 'COMPASS', 'CRYSTAL', 'DIAMOND', 'DOLPHIN', 'FEATHER',
    'GIRAFFE', 'HAMSTER', 'JOURNEY', 'KITCHEN', 'LANTERN', 'LETTUCE', 'LIBRARY', 'MACHINE', 'MORNING', 'OCTOPUS', 'PENGUIN',
    'PICTURE', 'PYRAMID', 'RAINBOW', 'THUNDER', 'UNICORN', 'VOLCANO', 'WHISTLE', 'CHIMNEY', 'CURTAIN', 'PUMPKIN'],
  ['ELEPHANT', 'MUSHROOM', 'NECKLACE', 'SANDWICH', 'BRACELET', 'AIRPLANE', 'BASEBALL', 'BIRTHDAY', 'CALENDAR', 'CHAMPION',
    'COMPUTER', 'DAUGHTER', 'DINOSAUR', 'FOOTBALL', 'HOSPITAL', 'KANGAROO', 'LEMONADE', 'MAGAZINE', 'MOUNTAIN', 'NOTEBOOK',
    'PAINTING', 'SKELETON', 'SUITCASE', 'TREASURE', 'UMBRELLA', 'VACATION', 'ENVELOPE', 'FIREWORK', 'HEDGEHOG', 'MIDNIGHT'],
];

/** Opposites: easy (tier 0–1), medium (2–3, with a tempting near-synonym), hard (4). */
export const OPPOSITES_EN: readonly (readonly OppositeEntry[])[] = [
  [
    ['hot', 'cold', 'a'], ['big', 'small', 'a'], ['young', 'old', 'a'], ['bright', 'dark', 'a'], ['fast', 'slow', 'a'],
    ['loud', 'quiet', 'a'], ['full', 'empty', 'a'], ['long', 'short', 'a'], ['thick', 'thin', 'a'], ['wet', 'dry', 'a'],
    ['hard', 'soft', 'a'], ['heavy', 'light', 'a'], ['early', 'late', 'a'], ['rich', 'poor', 'a'], ['strong', 'weak', 'a'],
    ['expensive', 'cheap', 'a'], ['clean', 'dirty', 'a'], ['good', 'bad', 'a'], ['right', 'wrong', 'a'], ['happy', 'sad', 'a'],
    ['come', 'go', 'v'], ['laugh', 'cry', 'v'], ['give', 'take', 'v'], ['buy', 'sell', 'v'], ['win', 'lose', 'v'],
    ['push', 'pull', 'v'], ['start', 'finish', 'v'], ['sit', 'stand', 'v'],
    ['day', 'night', 'n'], ['beginning', 'end', 'n'], ['friend', 'enemy', 'n'], ['summer', 'winter', 'n'], ['war', 'peace', 'n'],
    ['entrance', 'exit', 'n'], ['victory', 'defeat', 'n'], ['love', 'hate', 'n'],
  ],
  [
    ['hardworking', 'lazy', 'a', 'busy'], ['brave', 'cowardly', 'a', 'bold'], ['honest', 'deceitful', 'a', 'sincere'],
    ['generous', 'stingy', 'a', 'kind'], ['tidy', 'messy', 'a', 'neat'], ['clever', 'stupid', 'a', 'smart'],
    ['rare', 'common', 'a', 'scarce'], ['simple', 'complicated', 'a', 'plain'], ['healthy', 'sick', 'a', 'fit'],
    ['cheerful', 'gloomy', 'a', 'glad'], ['artificial', 'natural', 'a', 'synthetic'], ['calm', 'hectic', 'a', 'relaxed'],
    ['modern', 'old-fashioned', 'a', 'current'], ['familiar', 'strange', 'a', 'known'], ['strict', 'lenient', 'a', 'harsh'],
    ['wide', 'narrow', 'a', 'broad'],
    ['allow', 'forbid', 'v', 'permit'], ['praise', 'criticize', 'v', 'admire'], ['rise', 'fall', 'v', 'climb'], ['accept', 'reject', 'v', 'approve'], ['hide', 'reveal', 'v', 'conceal'],
    ['build', 'demolish', 'v', 'construct'], ['attack', 'defend', 'v', 'strike'],
    ['include', 'exclude', 'v', 'contain'],
    ['shortage', 'surplus', 'n', 'lack'], ['cause', 'effect', 'n', 'reason'], ['theory', 'practice', 'n', 'idea'],
    ['strength', 'weakness', 'n', 'power'], ['advantage', 'disadvantage', 'n', 'benefit'], ['majority', 'minority', 'n', 'most'],
    ['import', 'export', 'n', 'purchase'], ['supply', 'demand', 'n', 'offer'], ['ebb', 'flow', 'n', 'tide'],
  ],
  [
    ['optimistic', 'pessimistic', 'a', 'hopeful'], ['concrete', 'abstract', 'a', 'tangible'], ['objective', 'subjective', 'a', 'factual'],
    ['convex', 'concave', 'a', 'curved'], ['explicit', 'implicit', 'a', 'clear'], ['active', 'passive', 'a', 'busy'],
    ['chronic', 'acute', 'a', 'lasting'], ['extroverted', 'introverted', 'a', 'sociable'],
    ['temporary', 'permanent', 'a', 'brief'], ['analog', 'digital', 'a', 'similar'], ['homogeneous', 'heterogeneous', 'a', 'uniform'],
    ['progressive', 'conservative', 'a', 'modern'],
    ['expand', 'contract', 'v', 'grow'], ['add', 'subtract', 'v', 'sum'], ['accelerate', 'decelerate', 'v', 'hurry'],
    ['appreciate', 'depreciate', 'v', 'value'],
    ['inflation', 'deflation', 'n', 'rise'], ['center', 'periphery', 'n', 'middle'], ['chaos', 'order', 'n', 'mess'],
    ['consensus', 'dissent', 'n', 'agreement'], ['prologue', 'epilogue', 'n', 'preface'], ['maximum', 'minimum', 'n', 'peak'],
  ],
];

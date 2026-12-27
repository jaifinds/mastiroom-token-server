import type { GuessDrawingWordEntry } from '@/types/guessDrawing';

export const GUESS_DRAWING_WORD_BANK: readonly GuessDrawingWordEntry[] = [
  { word: 'headache', category: 'Health', hint1: 'pain or discomfort in the head', hint2: 'people hold their forehead' },
  { word: 'mirrors', category: 'A daily life thing', hint1: 'shows your reflection', hint2: 'found on bathroom walls' },
  { word: 'switch', category: 'Electrical appliances', hint1: 'turns light on and off', hint2: 'clicks on the wall' },
  { word: 'TV set', category: 'Electrical appliances', hint1: 'shows movies and news', hint2: 'controlled by a remote' },
  { word: 'red light', category: 'Traffic', hint1: 'tells vehicles to stop', hint2: 'top bulb on a traffic signal' },
  { word: 'life jacket', category: 'Safety', hint1: 'keeps you floating in water', hint2: 'bright orange vest on boats' },
  { word: 'soap bubbles', category: 'Fun & Toys', hint1: 'round shiny floating spheres', hint2: 'blown from a plastic wand' },
  { word: 'umbrella', category: 'Weather', hint1: 'keeps you dry in the rain', hint2: 'folds up when sunny' },
  { word: 'toothbrush', category: 'A daily life thing', hint1: 'used morning and night', hint2: 'paired with minty paste' },
  { word: 'backpack', category: 'School', hint1: 'carried on two shoulders', hint2: 'holds books and bottles' },
  { word: 'bicycle', category: 'Traffic', hint1: 'two wheels and pedals', hint2: 'no engine needed' },
  { word: 'traffic cone', category: 'Traffic', hint1: 'orange marker on roads', hint2: 'warns drivers of work ahead' },
  { word: 'guitar', category: 'Music', hint1: 'wooden instrument with strings', hint2: 'strummed with a pick' },
  { word: 'piano', category: 'Music', hint1: 'black and white keys', hint2: 'played with both hands' },
  { word: 'cupcake', category: 'Food & Drink', hint1: 'tiny sweet baked treat', hint2: 'topped with frosting and cherry' },
  { word: 'mango juice', category: 'Food & Drink', hint1: 'bright yellow summer drink', hint2: 'made from king of fruits' },
  { word: 'ice cream', category: 'Food & Drink', hint1: 'cold dessert in a cone', hint2: 'melts fast in sunlight' },
  { word: 'pineapple', category: 'Food & Drink', hint1: 'spiky crown tropical fruit', hint2: 'yellow sweet inside' },
  { word: 'popcorn', category: 'Food & Drink', hint1: 'popular movie theater snack', hint2: 'made by heating corn kernels' },
  { word: 'sunflower', category: 'Nature', hint1: 'tall yellow bright flower', hint2: 'turns to face the sun' },
  { word: 'rainbow', category: 'Nature', hint1: 'colorful arc in the sky', hint2: 'appears after sun and rain' },
  { word: 'volcano', category: 'Nature', hint1: 'mountain that erupts lava', hint2: 'pours dark smoke upward' },
  { word: 'airplane', category: 'Transport', hint1: 'flies high above clouds', hint2: 'has wings and a tail' },
  { word: 'parachute', category: 'Adventure', hint1: 'slows a fall from the sky', hint2: 'big curved fabric canopy' },
  { word: 'compass', category: 'Travel', hint1: 'always points north', hint2: 'used by hikers and sailors' },
  { word: 'glasses', category: 'A daily life thing', hint1: 'helps people see clearly', hint2: 'rests on your nose and ears' },
  { word: 'headphones', category: 'Electrical appliances', hint1: 'worn over both ears', hint2: 'plays private music' },
  { word: 'microwave', category: 'Electrical appliances', hint1: 'heats leftovers in seconds', hint2: 'kitchen box with a timer' },
  { word: 'flashlight', category: 'Electrical appliances', hint1: 'handheld beam in the dark', hint2: 'runs on small batteries' },
  { word: 'ceiling fan', category: 'Electrical appliances', hint1: 'spins overhead to cool rooms', hint2: 'has three or four blades' },
  { word: 'keychain', category: 'A daily life thing', hint1: 'holds house and bike keys', hint2: 'clinks in your pocket' },
  { word: 'alarm clock', category: 'A daily life thing', hint1: 'wakes you up early', hint2: 'rings beside your bed' },
  { word: 'camera', category: 'Electrical appliances', hint1: 'captures photos and memories', hint2: 'has a lens and flash' },
  { word: 'ladder', category: 'Tools', hint1: 'helps climb to high shelves', hint2: 'two rails with horizontal steps' },
  { word: 'snowman', category: 'Winter', hint1: 'built from rolled snowballs', hint2: 'wears a scarf and carrot nose' },
  { word: 'kite', category: 'Fun & Toys', hint1: 'flies in windy parks', hint2: 'held by a long spool of string' },
] as const;

export function formatWordLengthHint(word: string): string {
  const parts = word
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const lettersOnly = word.replace(/[^a-zA-Z0-9]/g, '').length;
  if (parts.length > 1) {
    return `${parts.length} words ${lettersOnly} letters`;
  }
  return `${lettersOnly} letters`;
}

export function pickWordChoices(
  bank: readonly GuessDrawingWordEntry[] = GUESS_DRAWING_WORD_BANK,
  excludeWords: ReadonlySet<string> = new Set(),
  count = 4,
  rng: () => number = Math.random,
): GuessDrawingWordEntry[] {
  const pool = bank.filter((e) => !excludeWords.has(e.word.toLowerCase()));
  const source = pool.length >= count ? [...pool] : [...bank];
  for (let i = source.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [source[i], source[j]] = [source[j], source[i]];
  }
  return source.slice(0, Math.min(count, source.length));
}

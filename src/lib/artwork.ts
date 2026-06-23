export interface ArtworkConfig {
  emoji: string;
  gradientClass: string;
}

// Map schema gradient strings to Tailwind CSS gradient configurations
const GRADIENT_MAP: Record<string, string> = {
  steel: 'bg-gradient-to-tr from-slate-600 via-slate-800 to-slate-950 shadow-slate-900/20 text-slate-50',
  emerald: 'bg-gradient-to-tr from-emerald-400 via-teal-600 to-cyan-800 shadow-teal-500/20 text-emerald-50',
  sunset: 'bg-gradient-to-tr from-amber-400 via-orange-500 to-rose-600 shadow-orange-500/20 text-amber-50',
  cyberpunk: 'bg-gradient-to-tr from-fuchsia-500 via-purple-600 to-indigo-800 shadow-purple-500/20 text-fuchsia-50',
  royal: 'bg-gradient-to-tr from-indigo-500 via-purple-700 to-violet-950 shadow-indigo-500/20 text-indigo-50',
  rose: 'bg-gradient-to-tr from-rose-400 via-pink-500 to-rose-600 shadow-rose-500/20 text-rose-50',
};

// Generates a deterministic gradient based on hashing the string name (fallback)
function getHashGradient(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  const index = Math.abs(hash) % Object.keys(GRADIENT_MAP).length;
  const key = Object.keys(GRADIENT_MAP)[index];
  return GRADIENT_MAP[key];
}

// Keywords mapping dictionary for client-side fallback
const KEYWORD_EMOJI_LIST: { keywords: string[]; emoji: string; gradient: string }[] = [
  // Military, Pride & Heritage
  { keywords: ['armed forces', 'military', 'army', 'veteran', 'memorial', 'patriot', 'independence', 'freedom', 'flag', 'loyalty', 'constitution', 'vietnam war'], emoji: '🎖️', gradient: 'steel' },

  // Space, Science & Astronomy
  { keywords: ['space', 'star', 'rocket', 'galaxy', 'planet', 'universe', 'astronaut', 'astronomy', 'telescope', 'meteor', 'sky', 'weatherperson'], emoji: '🚀', gradient: 'cyberpunk' },
  { keywords: ['science', 'lab', 'biology', 'chemistry', 'physics', 'math', 'atom', 'invent', 'bunsen', 'periodic', 'microscope', 'research', 'technology', 'tech', 'software', 'computer', 'coding', 'internet', 'ai', 'cyber', 'data', 'privacy', 'developer', 'programming', 'code', 'database', 'terminal', 'cpu', 'robot'], emoji: '💻', gradient: 'steel' },

  // Health, Medicine, Wellness & Sunscreen
  { keywords: ['doctor', 'physician', 'nurse', 'pharmacist', 'hospital', 'medical', 'cardio', 'stroke', 'cancer', 'health', 'hiv', 'vaccine', 'tuberculosis', 'disease', 'wellness', 'yoga', 'meditation', 'mindful', 'sunscreen', 'sun', 'beach', 'skin'], emoji: '☀️', gradient: 'emerald' },

  // Books, Writing & Academics
  { keywords: ['teacher', 'librarian', 'principal', 'education', 'book', 'read', 'author', 'writer', 'screenwriter', 'poet', 'biographer', 'biography', 'dictionary', 'proofreading', 'grammar', 'literacy', 'spell', 'history', 'story', 'museum'], emoji: '📚', gradient: 'steel' },

  // Law, Safety & Heroes
  { keywords: ['law enforcement', 'police', 'firefighter', 'hero', 'badge', 'sheriff'], emoji: '👮', gradient: 'steel' },

  // Romance, Love & Personal
  { keywords: ['birthday', 'anniversary', 'wedding', 'marriage', 'proposal', 'promposal', 'cuddle', 'hug', 'kiss', 'romance', 'love', 'spouse', 'wife', 'husband', 'date', 'valentine', 'galentine'], emoji: '💖', gradient: 'rose' },
  { keywords: ['mother', 'mom', 'parent', 'family', 'father', 'dad', 'brother', 'sister', 'sibling', 'kid', 'child', 'baby', 'babysitter', 'aunt', 'uncle', 'grandparent', 'cousin'], emoji: '❤️', gradient: 'rose' },

  // Beverages & Alcohol
  { keywords: ['wine', 'beer', 'margarita', 'mimosa', 'tequila', 'sangria', 'kahlua', 'bloody mary', 'champagne', 'drink', 'cocktail', 'liquor', 'alcohol', 'bar', 'cheers', 'cider', 'juice', 'beverage', 'smoothie', 'soda'], emoji: '🥂', gradient: 'sunset' },
  { keywords: ['coffee', 'tea', 'espresso', 'caffeine', 'latte', 'macchiato', 'cappuccino', 'cocoa', 'hot chocolate', 'milk'], emoji: '☕', gradient: 'sunset' },

  // Sweets, Bakery, Cakes & Popsicles
  { keywords: ['chocolate', 'candy', 'pie', 'cake', 'donut', 'doughnut', 'cookie', 'biscuit', 'brownie', 'truffle', 'pastry', 'dessert', 'fudge', 'cupcake', 'muffin', 'macaroon', 'pancake', 'waffle', 'toast', 'bread', 'bagel', 'croissant', 'crepe', 'tart', 'caramel', 'honey', 'cream', 'sugar', 'toffee', 'marshmallow', 'parfait', 's\'more', 'sweet', 'fruitcake', 'baklava', 'pastry', 'pudding', 'sundae', 'fudge', 'lollipop', 'marshmallow', 'syrup', 'eggnog', 'macaron', 'popsicle', 'ice cream', 'gelato', 'sherbet', 'sorbet'], emoji: '🍧', gradient: 'sunset' },

  // Pizza & Pasta
  { keywords: ['pizza'], emoji: '🍕', gradient: 'sunset' },
  { keywords: ['spaghetti', 'noodle', 'pasta', 'ramen', 'macaroni', 'tortellini', 'ravioli', 'linguine', 'lasagna', 'gumbo', 'soup', 'chowder', 'bisque', 'chili'], emoji: '🍝', gradient: 'sunset' },

  // Seafood
  { keywords: ['shrimp', 'lobster', 'crab', 'seafood', 'clam', 'scallop', 'escargot', 'catfish', 'oyster', 'coquilles', 'fish', 'sea monkey', 'sea-monkey'], emoji: '🦐', gradient: 'sunset' },

  // Fast Food & Savory
  { keywords: ['burger', 'hamburger', 'sandwich', 'fry', 'fries', 'tater tot', 'potato', 'hot pastrami', 'pastrami', 'hoagie', 'cheeseburger', 'hot dog', 'chili dog', 'bagel and lox', 'fast food', 'taco', 'burrito', 'nachos', 'quesadilla', 'chip and dip', 'tortilla', 'guacamole', 'fajita'], emoji: '🍔', gradient: 'sunset' },
  { keywords: ['meat', 'bacon', 'ham', 'pork', 'lamb', 'brisket', 'chicken', 'steak', 'meatball', 'rib', 'salami', 'sausage', 'coq au vin', 'roast leg', 'crown roast', 'bbq', 'barbecue'], emoji: '🥩', gradient: 'sunset' },
  { keywords: ['cheese', 'fondue'], emoji: '🧀', gradient: 'sunset' },

  // Fruits, Vegetables & Greens
  { keywords: ['olive oil', 'olive', 'salad', 'spinach', 'vegetable', 'onion', 'cabbage', 'bean', 'keto', 'diet', 'green juice', 'pickle', 'nut', 'peanut', 'pistachio', 'almond', 'cashew', 'pecan', 'walnut'], emoji: '🥗', gradient: 'emerald' },
  { keywords: ['apple', 'cherry', 'strawberry', 'apricot', 'peach', 'banana', 'coconut', 'lemon', 'lime', 'blueberry', 'raspberry', 'fig', 'plum', 'avocado', 'pineapple', 'fruit', 'pear', 'grape', 'watermelon'], emoji: '🍇', gradient: 'rose' },

  // Arts, Music & Culture
  { keywords: ['art', 'paint', 'draw', 'sketch', 'museum', 'creativity', 'sculpture', 'gallery', 'design', 'origami', 'craft', 'music', 'song', 'singer', 'guitar', 'piano', 'jazz', 'band', 'concert', 'theater', 'ballet', 'dance', 'dancer', 'yoyo', 'kazoo', 'crayon', 'sticker', 'magic', 'clown', 'puppet'], emoji: '🎨', gradient: 'cyberpunk' },

  // Sports, Fitness, Hobbies & Seniors
  { keywords: ['golf', 'golfing', 'putter', 'mini-golf', 'disc golf', 'sport', 'soccer', 'football', 'basketball', 'baseball', 'tennis', 'run', 'runner', 'running', 'fitness', 'gym', 'workout', 'hike', 'hiking', 'walk', 'walking', 'bike', 'skate', 'skateboard', 'skating', 'surf', 'surfing', 'swim', 'swimming', 'sailing', 'balloon ascension', 'park', 'outdoor', 'senior', 'elder', 'aging', 'active aging'], emoji: '👟', gradient: 'royal' },
  { keywords: ['game', 'gaming', 'video game', 'board game', 'play', 'card', 'puzzle', 'chess', 'scrabble', 'trivia'], emoji: '🎮', gradient: 'cyberpunk' },

  // Nature, Flowers & Weather
  { keywords: ['garden', 'flower', 'plant', 'tree', 'forest', 'wildlife', 'nature', 'earth', 'arbor', 'rain', 'sun', 'wind', 'weather', 'arbor day', 'earth day', 'green', 'rose day', 'tulip', 'botanical'], emoji: '🌳', gradient: 'emerald' },

  // Animals & Pets
  { keywords: ['dog', 'cat', 'pet', 'animal', 'puppy', 'kitten', 'bird', 'zoo', 'hippo', 'tiger', 'panda', 'turtle', 'koala', 'penguin', 'snake', 'frog', 'dolphin', 'ferret', 'eagle', 'squirrel', 'butterfly', 'monkey', 'sea lion', 'lion', 'bear', 'teddy bear', 'winnie'], emoji: '🦁', gradient: 'emerald' },

  // Global Celebrations & Holidays
  { keywords: ['new year', 'christmas', 'halloween', 'thanksgiving', 'easter', 'holiday', 'festival', 'parade', 'celebration', 'party', 'celebrate'], emoji: '🎉', gradient: 'royal' },
];

export function getHolidayArtwork(
  name: string,
  categories: string[] = [],
  apiEmoji?: string,
  apiThemeGradient?: string
): ArtworkConfig {
  // If we already have validated values cached from the API, use them!
  if (apiEmoji && apiThemeGradient && GRADIENT_MAP[apiThemeGradient]) {
    return {
      emoji: apiEmoji,
      gradientClass: GRADIENT_MAP[apiThemeGradient],
    };
  }

  const cleanName = name.toLowerCase();

  // 1. Try mapping through our keywords dictionary
  for (const item of KEYWORD_EMOJI_LIST) {
    if (item.keywords.some((kw) => cleanName.includes(kw))) {
      return {
        emoji: item.emoji,
        gradientClass: GRADIENT_MAP[item.gradient],
      };
    }
  }

  // 2. Fallback based on categories
  if (categories.includes('Food') || categories.includes('food')) {
    return { emoji: '🍳', gradientClass: GRADIENT_MAP.sunset };
  }
  if (categories.includes('Activity') || categories.includes('activity')) {
    return { emoji: '⚡', gradientClass: GRADIENT_MAP.cyberpunk };
  }
  if (categories.includes('Learning') || categories.includes('learning')) {
    return { emoji: '🧠', gradientClass: GRADIENT_MAP.steel };
  }
  if (categories.includes('Social') || categories.includes('social')) {
    return { emoji: '🤝', gradientClass: GRADIENT_MAP.royal };
  }

  // 3. Dynamic hash-based fallback (unique but beautiful)
  const emojis = ['🎈', '🎉', '🎁', '✨', '🌟', '💫', '🎨', '🧩', '🎭', '🔮'];
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  const emoji = emojis[Math.abs(hash) % emojis.length];
  const gradientClass = getHashGradient(name);

  return { emoji, gradientClass };
}

export function getHolidayLogo(name: string, categories: string[] = []): string {
  const cleanName = name.toLowerCase();

  // Helper function to check if any keyword exists with exact word boundaries
  const hasWord = (kw: string) => {
    const escaped = kw.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
    const regex = new RegExp(`\\b${escaped}\\b`, 'i');
    return regex.test(cleanName);
  };

  // 1. Bright Red Logo (Military, Pride, History, Country, Love, Birthday/Milestones)
  const redKeywords = [
    'military', 'armed forces', 'soldier', 'veteran', 'memorial', 'hero', 'flag', 'freedom', 'patriot', 'independence',
    'president', 'history', 'monument', 'birthday', 'anniversary', 'wedding', 'marriage', 'romance', 'love', 'heart',
    'fire', 'rescue', 'emergency'
  ];
  
  const hasRedCategory = categories.some(cat => {
    if (!cat) return false;
    const c = cat.toLowerCase();
    return c.includes('history') || c.includes('military') || c.includes('pride') || c.includes('romance');
  });

  if (hasRedCategory || redKeywords.some(kw => hasWord(kw))) {
    return '/assets/logo_red.png';
  }

  // 2. Bright Green Logo (Nature, Wildlife, Outdoors, Wellness, Fitness, Health, Environment)
  const greenKeywords = [
    'nature', 'environment', 'tree', 'flower', 'garden', 'earth', 'recycle', 'plant', 'wildlife', 'animal', 'bird',
    'dog', 'cat', 'pet', 'ocean', 'wave', 'beach', 'sea monkey', 'sea-monkey', 'fitness', 'gym', 'workout', 'sports',
    'run', 'hike', 'climb', 'health', 'wellness', 'senior', 'active'
  ];

  const hasGreenCategory = categories.some(cat => {
    if (!cat) return false;
    const c = cat.toLowerCase();
    return c.includes('nature') || c.includes('activity') || c.includes('health') || c.includes('wellness');
  });

  if (hasGreenCategory || greenKeywords.some(kw => hasWord(kw))) {
    return '/assets/logo_green.png';
  }

  // 3. Sunset Gold/Rose Logo (Food, Sweets, Desserts, Beverages, Celebrations)
  const sunsetKeywords = [
    'food', 'drink', 'beverage', 'wine', 'beer', 'coffee', 'tea', 'chocolate', 'candy', 'pie', 'cake', 'donut',
    'cookie', 'pastry', 'dessert', 'pizza', 'pasta', 'shrimp', 'lobster', 'crab', 'seafood', 'fish', 'burger',
    'sandwich', 'fry', 'fries', 'taco', 'burrito', 'meat', 'cheese', 'salad', 'fruit', 'apple', 'cherry', 'peach',
    'grape', 'party', 'celebration', 'festival', 'egg', 'pancake', 'waffle', 'toast', 'bread', 'barbecue', 'bbq',
    'sushi', 'scallop', 'coquilles', 'toffee', 'marshmallow', 'popsicle', 'ice cream'
  ];

  const hasSunsetCategory = categories.some(cat => {
    if (!cat) return false;
    const c = cat.toLowerCase();
    return c.includes('food') || c.includes('drink') || c.includes('beverage') || c.includes('celebration');
  });

  if (hasSunsetCategory || sunsetKeywords.some(kw => hasWord(kw))) {
    return '/assets/logo_sunset.png';
  }

  // 4. Royal Purple Logo (Technology, Science, Space, Learning, Games, General Fallback)
  return '/assets/logo_royal.png';
}

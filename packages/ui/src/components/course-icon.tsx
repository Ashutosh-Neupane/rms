/**
 * Course icons, shared by the dashboard (picker), POS, waiter app and QR menu.
 * A course stores a Lucide icon name in Trevo Menu Course.icon; without one, the
 * icon is guessed from the course name (fuzzyMatchIcon).
 */
import {
  Apple,
  Banana,
  Beef,
  Beer,
  Blend,
  BottleWine,
  BrushCleaning,
  Cake,
  CakeSlice,
  Candy,
  CandyCane,
  Carrot,
  ChefHat,
  Cherry,
  Citrus,
  Coffee,
  Cookie,
  CookingPot,
  Croissant,
  CupSoda,
  Dessert,
  Donut,
  Drumstick,
  Egg,
  EggFried,
  Fish,
  FishSymbol,
  GlassWater,
  Grape,
  Hamburger,
  HandPlatter,
  Hop,
  IceCreamBowl,
  IceCreamCone,
  LeafyGreen,
  Lollipop,
  Martini,
  Milk,
  Microwave,
  Nut,
  Pizza,
  Popcorn,
  Popsicle,
  Refrigerator,
  Salad,
  Sandwich,
  Shell,
  ShoppingBag,
  Shrimp,
  Snail,
  Soup,
  Torus,
  Utensils,
  UtensilsCrossed,
  Vegan,
  Wheat,
  WheatOff,
  Wine,
  type LucideIcon,
} from 'lucide-react';

export const COURSE_ICONS: Record<string, LucideIcon> = {
  Apple,
  Banana,
  Beef,
  Beer,
  Blend,
  BottleWine,
  BrushCleaning,
  Cake,
  CakeSlice,
  Candy,
  CandyCane,
  Carrot,
  ChefHat,
  Cherry,
  Citrus,
  Coffee,
  Cookie,
  CookingPot,
  Croissant,
  CupSoda,
  Dessert,
  Donut,
  Drumstick,
  Egg,
  EggFried,
  Fish,
  FishSymbol,
  GlassWater,
  Grape,
  Hamburger,
  HandPlatter,
  Hop,
  IceCreamBowl,
  IceCreamCone,
  LeafyGreen,
  Lollipop,
  Martini,
  Milk,
  Microwave,
  Nut,
  Pizza,
  Popcorn,
  Popsicle,
  Refrigerator,
  Salad,
  Sandwich,
  Shell,
  ShoppingBag,
  Shrimp,
  Snail,
  Soup,
  Torus,
  Utensils,
  UtensilsCrossed,
  Vegan,
  Wheat,
  WheatOff,
  Wine,
};


/** Icon names in picker order. */
export const COURSE_ICON_NAMES = Object.keys(COURSE_ICONS);

/** "IceCreamCone" -> "Ice cream cone" */
export const courseIconLabel = (name: string) =>
  name.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase()).replace(/ (\w)/g, (_, c: string) => ' ' + c.toLowerCase());

export function fuzzyMatchIcon(courseName?: string): string | undefined {
  if (!courseName) return undefined;

  const normalized = courseName.trim().toLowerCase();
  if (!normalized) return undefined;

  // Split into tokens so compound names like "Chicken Pizza" or "Smash Burger"
  // are evaluated word-by-word. Rules are ordered from most specific dish type
  // to broad ingredient/descriptor so the dominant term wins.
  const tokens = normalized.split(/[^a-z0-9]+/).filter(Boolean);
  if (tokens.length === 0) return undefined;

  const matches = (pattern: string | RegExp) => {
    if (typeof pattern === 'string') {
      return tokens.some((token) => token.includes(pattern));
    }
    // Test both whole phrase (handles hyphenated/compound names like
    // "add-ons" or "ice-cream") and individual tokens.
    return pattern.test(normalized) || tokens.some((token) => pattern.test(token));
  };

  const rules: Array<[string | RegExp, string | undefined]> = [
    // Specific dishes / preparations
    [/\bice[- ]?creams?\b/, 'IceCreamCone'],
    [/\bpizzas?\b/, 'Pizza'],
    [/\bburgers?\b/, 'Hamburger'],
    [/\bhamburgers?\b/, 'Hamburger'],
    [/\bsandwiches?\b/, 'Sandwich'],
    [/\bsoups?\b/, 'Soup'],
    [/\bsalads?\b/, 'Salad'],
    // Drinks
    [/\bcoffees?\b/, 'Coffee'],
    [/\btea\b/, 'Coffee'],
    [/\bmilk[- ]?shakes?\b/, 'Milk'],
    [/\bsmoothies?\b/, 'Milk'],
    [/\bmilk\b/, 'Milk'],
    [/\bsoft[- ]?drinks?\b/, 'CupSoda'],
    [/\bsodas?\b/, 'CupSoda'],
    [/\bjuices?\b/, 'CupSoda'],
    [/\bwater\b/, 'GlassWater'],
    [/\bbeers?\b/, 'Beer'],
    [/\bwines?\b/, 'Wine'],
    [/\bcocktails?\b/, 'Martini'],
    [/\bmartinis?\b/, 'Martini'],
    [/\bwhisky\b/, 'Wine'],
    [/\bwhiskey\b/, 'Wine'],
    [/\brum\b/, 'Wine'],
    [/\bvodka\b/, 'Wine'],
    [/\bsake\b/, 'Wine'],
    [/\bdrinks?\b/, 'CupSoda'],
    [/\bbeverages?\b/, 'Coffee'],
    // Desserts / baked goods
    [/\bcake[- ]?slices?\b/, 'CakeSlice'],
    [/\bcakes?\b/, 'Cake'],
    [/\bpies?\b/, 'Cake'],
    [/\bcroissants?\b/, 'Croissant'],
    [/\bbreads?\b/, 'Croissant'],
    [/\bdoughnut\b/, 'Donut'],
    [/\bdonuts?\b/, 'Donut'],
    [/\bcandy[- ]?canes?\b/, 'CandyCane'],
    [/\bcandies\b/, 'Candy'],
    [/\bcandy\b/, 'Candy'],
    [/\blollipops?\b/, 'Lollipop'],
    [/\bchocolates?\b/, 'Candy'],
    [/\bcookies?\b/, 'Cookie'],
    [/\bpopcorn\b/, 'Popcorn'],
    [/\bpopsicles?\b/, 'Popsicle'],
    [/\bdesserts?\b/, 'Dessert'],
    // Proteins / ingredients
    [/\bshrimps?\b/, 'Shrimp'],
    [/\bseafood\b/, 'Fish'],
    [/\bfishes?\b/, 'Fish'],
    [/\bfish\b/, 'Fish'],
    [/\bgrill(ed|ing)?\b/, 'CookingPot'],
    [/\bbarbecue\b/, 'CookingPot'],
    [/\bbbq\b/, 'CookingPot'],
    [/\b(fry|fried)\b/, 'CookingPot'],
    [/\broast(ed|ing)?\b/, 'CookingPot'],
    [/\bchickens?\b/, 'Drumstick'],
    [/\bpoultry\b/, 'Drumstick'],
    [/\bsteaks?\b/, 'Beef'],
    [/\bbeef\b/, 'Beef'],
    [/\bpork\b/, 'Beef'],
    [/\bmeats?\b/, 'Beef'],
    [/\beggs?\b/, 'EggFried'],
    [/\bomelettes?\b/, 'EggFried'],
    [/\bnuts?\b/, 'Nut'],
    // Produce
    [/\bgrapes?\b/, 'Grape'],
    [/\bcherries\b/, 'Cherry'],
    [/\bcherry\b/, 'Cherry'],
    [/\bapples?\b/, 'Apple'],
    [/\bbananas?\b/, 'Banana'],
    [/\bcitrus\b/, 'Citrus'],
    [/\blemons?\b/, 'Citrus'],
    [/\boranges?\b/, 'Citrus'],
    [/\bcarrots?\b/, 'Carrot'],
    [/\bvegetables?\b/, 'LeafyGreen'],
    [/\bbroccoli\b/, 'LeafyGreen'],
    [/\bleafy[- ]?greens?\b/, 'LeafyGreen'],
    [/\bfruits?\b/, 'Apple'],
    [/\bvegan\b/, 'Vegan'],
    // Service / course descriptors
    [/\badd[- ]?ons?\b/, 'Cookie'],
    [/\baddon\b/, 'Cookie'],
    [/\bpaper[- ]?bags?\b/, 'ShoppingBag'],
    [/\bshopping[- ]?bags?\b/, 'ShoppingBag'],
    [/\bbuffets?\b/, 'HandPlatter'],
    [/\bstarters?\b/, 'EggFried'],
    [/\bmain\b/, 'Utensils'],
    [/\bcourses?\b/, 'Utensils'],
    [/\bseasonal\b/, 'LeafyGreen'],
    [/\bblenders?\b/, 'Blend'],
    [/\bmicrowaves?\b/, 'Microwave'],
    [/\brefrigerators?\b/, 'Refrigerator'],
    [/\bcooking[- ]?pots?\b/, 'CookingPot'],
  ];

  for (const [pattern, iconName] of rules) {
    if (matches(pattern) && iconName) {
      return iconName;
    }
  }

  return undefined;
}

/** The icon to show for a course: its own, else one guessed from its name. */
export function resolveCourseIcon(name?: string | null, courseName?: string): LucideIcon {
  const own = name?.trim();
  if (own && COURSE_ICONS[own]) return COURSE_ICONS[own];
  const guessed = fuzzyMatchIcon(courseName);
  return (guessed && COURSE_ICONS[guessed]) || UtensilsCrossed;
}

export interface CourseIconProps {
  /** Lucide icon name stored on the course. */
  name?: string | null;
  /** Course name, used to guess an icon when none is set. */
  courseName?: string;
  className?: string;
}

export function CourseIcon({ name, courseName, className }: CourseIconProps) {
  const Icon = resolveCourseIcon(name, courseName);
  return <Icon className={className} aria-hidden="true" />;
}

export interface ParsedMenuRow {
  name: string;
  course: string;
  price: number;
}

/** Splits a single CSV line into raw cell values, honoring double-quoted fields (with "" escapes). */
function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (inQuotes) {
      if (char === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        current += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === ',') {
      cells.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  cells.push(current);
  return cells.map((cell) => cell.trim());
}

/**
 * Parses the menu CSV template (matches trevo/public/files/menu_template.csv):
 *   "Bulk Edit Items"
 *   "Item","Item Name","Rate","Special Dish","Disabled","Course Icon","Course"
 *   "item","item_name","rate","special_dish","disabled","course_icon","course"
 *   ...instructions / separator rows...
 *   "CB","Chicken Biriyani",250,1,0,"","Main Courses"
 *
 * Falls back to a plain name,course,price layout if the template's "Item Name"
 * header isn't found, so a simpler hand-written CSV still imports.
 */
export function parseMenuCsv(text: string): ParsedMenuRow[] {
  const lines = text.split(/\r\n|\r|\n/).filter((line) => line.trim().length > 0);
  if (lines.length === 0) return [];

  let headerIndex = -1;
  let nameIndex = -1;
  let courseIndex = -1;
  let priceIndex = -1;

  for (let i = 0; i < Math.min(lines.length, 5); i++) {
    const cells = parseCsvLine(lines[i]);
    const foundNameIndex = cells.findIndex((cell) => cell.toLowerCase() === 'item name');
    if (foundNameIndex !== -1) {
      headerIndex = i;
      nameIndex = foundNameIndex;
      courseIndex = cells.findIndex((cell) => cell.toLowerCase() === 'course');
      priceIndex = cells.findIndex((cell) => cell.toLowerCase() === 'rate');
      break;
    }
  }

  if (headerIndex === -1) {
    // Fall back to a simple name,course,price CSV with a header row.
    headerIndex = 0;
    nameIndex = 0;
    courseIndex = 1;
    priceIndex = 2;
  }

  const rows: ParsedMenuRow[] = [];
  for (let i = headerIndex + 1; i < lines.length; i++) {
    const cells = parseCsvLine(lines[i]);
    const name = (cells[nameIndex] || '').trim();
    if (!name) continue;
    // Skip the machine-readable field-name row (e.g. "item_name") that follows the label row.
    if (name.toLowerCase() === 'item_name' || name.toLowerCase() === 'item name') continue;

    const course = (cells[courseIndex] || '').trim();
    const price = parseFloat(cells[priceIndex]) || 0;
    rows.push({ name, course, price });
  }

  return rows;
}

export interface SheetDish {
  name: string;
  course: string;
  price: string;
  food_type: string;
  /** Optional column: "No" (or "counter") for a cake or a bottle that does not go to the kitchen. */
  kitchen: string;
}

const HEADS: Record<keyof SheetDish, string[]> = {
  name: ['dish', 'dish name', 'name', 'item', 'item name'],
  course: ['course', 'category', 'group', 'section'],
  price: ['price', 'rate', 'amount', 'rs'],
  food_type: ['food type', 'type', 'veg', 'veg/non-veg'],
  kitchen: ['kitchen', 'needs kitchen', 'goes to kitchen'],
};

/**
 * Reads a dish sheet by its header names (Dish, Course, Price, Food type, Kitchen; common other names work).
 * Everything stays text: the server checks each row and says what is wrong with it.
 * Returns the rows and the columns it could not find, so the screen can say so.
 */
export function parseDishSheet(text: string): { rows: SheetDish[]; missing: string[] } {
  const lines = text.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/).filter((line) => line.trim().length > 0);
  if (lines.length === 0) return { rows: [], missing: [] };
  const header = parseCsvLine(lines[0]).map((cell) => cell.toLowerCase());
  const at = (key: keyof SheetDish) => header.findIndex((cell) => HEADS[key].includes(cell));
  const index = { name: at('name'), course: at('course'), price: at('price'), food_type: at('food_type'), kitchen: at('kitchen') };
  const missing = (['name', 'price'] as const).filter((key) => index[key] === -1).map((key) => (key === 'name' ? 'Dish' : 'Price'));
  if (missing.length) return { rows: [], missing };
  const cell = (cells: string[], i: number) => (i === -1 ? '' : (cells[i] ?? '').trim());
  const rows = lines.slice(1).map((line) => {
    const cells = parseCsvLine(line);
    return {
      name: cell(cells, index.name),
      course: cell(cells, index.course),
      price: cell(cells, index.price),
      food_type: cell(cells, index.food_type),
      kitchen: cell(cells, index.kitchen),
    };
  });
  return { rows, missing: [] };
}

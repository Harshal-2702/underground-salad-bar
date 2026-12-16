/**
 * Server-owned price validation for customer orders and NC entries.
 * Production calls pass the live Kitchen OS menu catalogue; tests retain a
 * deterministic catalogue matching the confirmed final customer menu.
 */
export type MenuPricingMode = "CATEGORY_SCOOP" | "ITEM_SCOOP" | "FIXED_ITEM";
export type MenuSelectionMode = "STANDARD" | "VEGETABLE_MIX" | "HALF_SCOOP_PAIR" | "FIXED_ITEM";

export interface MenuPricingCategory {
  id: string;
  name: string;
  subtitle: string;
  note: string | null;
  pricePerScoop: number;
  pricingMode: MenuPricingMode;
  selectionMode: MenuSelectionMode;
  maxSelections: number | null;
  items: string[];
  itemPrices: Record<string, number>;
}

export interface MenuSignatureBowl {
  id: string;
  name: string;
  tagline: string;
  description: string;
  price: number;
  tag: string;
  tagColor: string;
  accentColor: string;
}

export interface MenuPricingCatalog {
  categories: MenuPricingCategory[];
  signatureBowls: MenuSignatureBowl[];
  deliveryAreas: Array<{ name: string; deliveryCharge: number }>;
}

export const INGREDIENT_PRICING = {
  base: {
    name: "Base",
    subtitle: "Your foundation",
    ingredients: ["Rice", "Brown Rice", "Lettuce", "Wrap", "Sub", "Pasta", "Quinoa", "Hummus", "Mashed Potato"],
    itemPrices: {
      Rice: 35,
      "Brown Rice": 45,
      Lettuce: 50,
      Wrap: 35,
      Sub: 40,
      Pasta: 80,
      Quinoa: 80,
      Hummus: 100,
      "Mashed Potato": 100,
    },
  },
  protein: {
    name: "Protein",
    subtitle: "Choose your protein",
    ingredients: ["Garlic Roast Chicken", "Chipotle Chicken", "Garlic Roast Paneer", "Chipotle Paneer"],
    itemPrices: {
      "Garlic Roast Chicken": 40,
      "Chipotle Chicken": 55,
      "Garlic Roast Paneer": 40,
      "Chipotle Paneer": 55,
    },
  },
} as const;

export const SIGNATURE_BOWLS: MenuSignatureBowl[] = [];

export const DELIVERY_CHARGES: Readonly<Record<string, number>> = {
  Shivajinagar: 0, Aundh: 0, Baner: 0, Balewadi: 0, Pashan: 0,
  "Pimple Saudagar": 0, "Pimple Nilakh": 0, Bopodi: 0, "Pune University": 0,
  Camp: 50, "Sus Road": 50, Wakad: 50, Khadki: 50, Wakdewadi: 50, Other: 60,
};

const CATEGORY_META: Record<string, { name: string; subtitle: string; note: string | null; selectionMode: MenuSelectionMode; maxSelections: number | null }> = {
  base: { name: "Base", subtitle: "Your foundation", note: null, selectionMode: "STANDARD", maxSelections: null },
  protein: { name: "Protein", subtitle: "Choose your protein", note: null, selectionMode: "STANDARD", maxSelections: null },
};

export const DEFAULT_MENU_CATALOG: MenuPricingCatalog = {
  categories: Object.entries(INGREDIENT_PRICING).map(([id, category]) => ({
    id,
    name: category.name,
    subtitle: category.subtitle,
    note: null,
    selectionMode: "STANDARD",
    maxSelections: null,
    pricePerScoop: 0,
    pricingMode: "ITEM_SCOOP",
    items: [...category.ingredients],
    itemPrices: { ...category.itemPrices },
  })),
  signatureBowls: [],
  deliveryAreas: Object.entries(DELIVERY_CHARGES).map(([name, deliveryCharge]) => ({ name, deliveryCharge })),
};

/** Kept for unit tests and legacy imports. Live HTTP reads use menu.service.ts. */
export function getPublicMenuCatalog() {
  return {
    signatureBowls: DEFAULT_MENU_CATALOG.signatureBowls.map((bowl) => ({ ...bowl })),
    categories: DEFAULT_MENU_CATALOG.categories.map((category) => ({
      ...category,
      items: [...category.items],
      itemPrices: { ...category.itemPrices },
    })),
    deliveryAreas: DEFAULT_MENU_CATALOG.deliveryAreas.map((area) => ({ ...area })),
  };
}

export class PricingValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PricingValidationError";
  }
}

export interface PricedBowl {
  bowlName: string;
  quantity: 1;
  price: number;
  details: string;
}

export interface OrderPricing {
  bowls: PricedBowl[];
  itemsSubtotal: number;
  deliveryCharge: number;
  total: number;
}

export interface PricedNcMenuItem {
  category: string;
  categoryNameSnapshot: string;
  itemName: string;
  scoops: number;
  unitPrice: number;
  lineValue: number;
  selectedOptions: string[] | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function money(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function getCategory(catalogue: MenuPricingCatalog, id: string): MenuPricingCategory | undefined {
  return catalogue.categories.find((category) => category.id === id);
}

function getSignature(catalogue: MenuPricingCatalog, name: string): MenuSignatureBowl | undefined {
  return catalogue.signatureBowls.find((bowl) => bowl.name === name);
}

function itemUnitPrice(category: MenuPricingCategory, itemName: string): number {
  if (category.pricingMode !== "CATEGORY_SCOOP") {
    const price = category.itemPrices[itemName];
    if (typeof price !== "number" || !Number.isFinite(price) || price < 0) {
      throw new PricingValidationError("The price for \"" + itemName + "\" is not configured. Please contact the kitchen.");
    }
    return price;
  }
  if (category.selectionMode === "VEGETABLE_MIX" || category.pricingMode === "CATEGORY_SCOOP") {
    if (typeof category.pricePerScoop !== "number" || !Number.isFinite(category.pricePerScoop) || category.pricePerScoop < 0) {
      throw new PricingValidationError("The price for " + category.name + " is not configured.");
    }
    return category.pricePerScoop;
  }
  throw new PricingValidationError("The price for " + itemName + " is not configured.");
}

function validateScoops(category: MenuPricingCategory, scoopsInput: unknown, itemName: string): number {
  if (typeof scoopsInput !== "number" || !Number.isFinite(scoopsInput) || scoopsInput <= 0 || scoopsInput > 50) {
    throw new PricingValidationError("Invalid scoop quantity for " + itemName + ".");
  }
  if (category.selectionMode === "HALF_SCOOP_PAIR") {
    if (!Number.isInteger(scoopsInput * 2)) {
      throw new PricingValidationError("Bean scoops must use whole or half-scoop quantities.");
    }
  } else if (!Number.isInteger(scoopsInput)) {
    throw new PricingValidationError("Only whole scoops are allowed for " + itemName + ".");
  }
  return scoopsInput;
}

function priceOneBowl(input: unknown, index: number, catalogue: MenuPricingCatalog): PricedBowl {
  if (!isRecord(input) || !Array.isArray(input.items) || input.items.length === 0 || input.items.length > 30) {
    throw new PricingValidationError("Bowl " + (index + 1) + " has invalid or missing ingredient selections.");
  }

  const hasSignature = input.items.some((rawItem) => isRecord(rawItem) && rawItem.category === "signature");
  if (hasSignature && input.items.length !== 1) {
    throw new PricingValidationError("A signature bowl must be ordered as its own bowl.");
  }

  const seenItems = new Set<string>();
  const categoryCounts = new Map<string, number>();
  let bowlTotal = 0;
  let bowlName = "Build Your Own Bowl";
  const details: string[] = [];
  const baseScoops: number[] = [];

  for (const rawItem of input.items) {
    if (!isRecord(rawItem)) {
      throw new PricingValidationError("Bowl " + (index + 1) + " contains an invalid ingredient.");
    }

    const { name, category, veggieSelection } = rawItem;
    if (typeof category !== "string" || (category !== "signature" && !getCategory(catalogue, category))) {
      throw new PricingValidationError("An ingredient has an unknown or unavailable category.");
    }
    if (typeof name !== "string" || name.trim().length === 0 || name.length > 120) {
      throw new PricingValidationError("An ingredient has an invalid name.");
    }

    const isSignature = category === "signature";
    const signature = isSignature ? getSignature(catalogue, name) : undefined;
    const categoryConfig = isSignature ? undefined : getCategory(catalogue, category);
    if (isSignature && !signature) {
      throw new PricingValidationError("\"" + name + "\" is not an available signature bowl.");
    }
    const isVeggieScoop = categoryConfig?.selectionMode === "VEGETABLE_MIX";
    const expectedName = isVeggieScoop ? "Veggie Scoop" : name;

    if (isSignature) {
      if (veggieSelection !== undefined) {
        throw new PricingValidationError("Signature bowls cannot include custom veggie selections.");
      }
      const quantity = rawItem.scoops;
      if (typeof quantity !== "number" || !Number.isInteger(quantity) || quantity < 1 || quantity > 20) {
        throw new PricingValidationError("Signature bowl quantity must be between 1 and 20.");
      }
      bowlName = signature!.name;
    } else if (isVeggieScoop) {
      const options = categoryConfig!.items;
      if (name !== "Veggie Scoop" || !Array.isArray(veggieSelection) || veggieSelection.length === 0 || veggieSelection.length > options.length) {
        throw new PricingValidationError("A veggie scoop must include at least one valid vegetable.");
      }
      const selected = new Set<string>();
      for (const veggie of veggieSelection) {
        if (typeof veggie !== "string" || !options.includes(veggie) || selected.has(veggie)) {
          throw new PricingValidationError("A veggie scoop contains an unknown or repeated vegetable.");
        }
        selected.add(veggie);
      }
    } else {
      if (!categoryConfig!.items.includes(name)) {
        throw new PricingValidationError("\"" + name + "\" is not a valid " + category + " menu item.");
      }
      if (veggieSelection !== undefined && (!Array.isArray(veggieSelection) || veggieSelection.length > 0)) {
        throw new PricingValidationError("Vegetable selections are only valid on a veggie scoop.");
      }
    }

    const scoops = isSignature
      ? rawItem.scoops as number
      : validateScoops(categoryConfig!, rawItem.scoops, expectedName);
    if (category === "base" && categoryConfig?.selectionMode === "HALF_SCOOP_PAIR") baseScoops.push(scoops);
    const uniqueKey = category + ":" + expectedName;
    if (seenItems.has(uniqueKey)) {
      throw new PricingValidationError("Repeated ingredient selection: " + expectedName + ".");
    }
    seenItems.add(uniqueKey);

    if (!isSignature && categoryConfig!.maxSelections !== null) {
      const count = (categoryCounts.get(category) ?? 0) + 1;
      categoryCounts.set(category, count);
      if (count > categoryConfig!.maxSelections!) {
        throw new PricingValidationError("A bowl can contain no more than " + categoryConfig!.maxSelections + " selections from " + categoryConfig!.name + ".");
      }
    }

    const unitPrice = isSignature ? signature!.price : itemUnitPrice(categoryConfig!, expectedName);
    const lineTotal = money(unitPrice * scoops);
    bowlTotal = money(bowlTotal + lineTotal);

    const scoopLabel = category === "base"
      ? " × " + scoops + (scoops === 1 ? " scoop" : " scoops")
      : scoops === 1 ? "" : " x" + scoops;
    const veggieLabel = isVeggieScoop ? " (" + (veggieSelection as string[]).join(", ") + ")" : "";
    details.push(category.toUpperCase() + ": " + expectedName + scoopLabel + veggieLabel);
  }

  if (baseScoops.length > 2) {
    throw new PricingValidationError("A bowl can include no more than 2 different bases.");
  }
  if (baseScoops.length === 1 && baseScoops[0] !== 1 && baseScoops[0] !== 2) {
    throw new PricingValidationError("Choose either 1 or 2 whole scoops when selecting one base.");
  }
  if (baseScoops.length === 2) {
    const validPairQuantities = baseScoops.every((quantity) => quantity === 0.5 || quantity === 1.5);
    const totalBaseScoops = baseScoops.reduce((sum, quantity) => sum + quantity, 0);
    if (!validPairQuantities || totalBaseScoops > 2) {
      throw new PricingValidationError("Two bases must start at ½ scoop each, with no more than 2 base scoops combined.");
    }
  }

  return { bowlName, quantity: 1, price: bowlTotal, details: details.join("\n") };
}

/** Validate customer selections and calculate every amount on the server. */
export function calculateOrderPricing(
  bowlsInput: unknown,
  areaInput: unknown,
  catalogue: MenuPricingCatalog = DEFAULT_MENU_CATALOG,
): OrderPricing {
  if (!Array.isArray(bowlsInput) || bowlsInput.length === 0 || bowlsInput.length > 20) {
    throw new PricingValidationError("Select between 1 and 20 bowls.");
  }
  if (typeof areaInput !== "string") throw new PricingValidationError("Please select a valid delivery area.");
  const area = catalogue.deliveryAreas.find((entry) => entry.name === areaInput.trim());
  if (!area) throw new PricingValidationError("Please select a valid delivery area.");

  const bowls = bowlsInput.map((bowl, index) => priceOneBowl(bowl, index, catalogue));
  const itemsSubtotal = money(bowls.reduce((sum, bowl) => sum + bowl.price, 0));
  const deliveryCharge = area.deliveryCharge;

  return {
    bowls,
    itemsSubtotal,
    deliveryCharge,
    total: money(itemsSubtotal + deliveryCharge),
  };
}

/** NC validation and valuation uses the exact same live menu rules as checkout. */
export function calculateNcMenuPricing(
  itemsInput: unknown,
  catalogue: MenuPricingCatalog = DEFAULT_MENU_CATALOG,
): { items: PricedNcMenuItem[]; totalMenuValue: number } {
  if (!Array.isArray(itemsInput) || itemsInput.length === 0 || itemsInput.length > 30) {
    throw new PricingValidationError("Select between 1 and 30 NC menu items.");
  }

  const regularItems = itemsInput.filter((rawItem) => !isRecord(rawItem) || rawItem.category !== "signature");
  const signatureItems = itemsInput.filter((rawItem) => isRecord(rawItem) && rawItem.category === "signature");
  if (regularItems.length > 0) priceOneBowl({ items: regularItems }, 0, catalogue);
  signatureItems.forEach((item, index) => priceOneBowl({ items: [item] }, index, catalogue));

  const items = itemsInput.map((rawItem) => {
    if (!isRecord(rawItem) || typeof rawItem.category !== "string" || typeof rawItem.name !== "string") {
      throw new PricingValidationError("An NC menu item is invalid.");
    }
    const category = rawItem.category;
    const isSignature = category === "signature";
    const categoryConfig = isSignature ? undefined : getCategory(catalogue, category);
    const isVeggie = categoryConfig?.selectionMode === "VEGETABLE_MIX";
    const itemName = isVeggie ? "Veggie Scoop" : rawItem.name;
    const scoops = rawItem.scoops as number;
    const signature = isSignature ? getSignature(catalogue, itemName) : undefined;
    const unitPrice = isSignature ? signature?.price : itemUnitPrice(categoryConfig!, itemName);
    if (unitPrice === undefined) throw new PricingValidationError("The selected menu item is no longer available.");
    const selectedOptions = isVeggie ? [...(rawItem.veggieSelection as string[])] : null;
    const categoryNameSnapshot = isSignature ? "Signature bowls" : categoryConfig?.name ?? category;
    const lineValue = money(unitPrice * scoops);
    return { category, categoryNameSnapshot, itemName, scoops, unitPrice, lineValue, selectedOptions };
  });

  return {
    items,
    totalMenuValue: money(items.reduce((sum, item) => sum + item.lineValue, 0)),
  };
}

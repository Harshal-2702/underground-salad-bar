import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateOrderPricing,
  calculateNcMenuPricing,
  getPublicMenuCatalog,
  DEFAULT_MENU_CATALOG,
  PricingValidationError,
  type MenuPricingCatalog,
} from "./pricing.js";

const bowl = (items: unknown[]) => [{ items }];
const basePairCatalogue: MenuPricingCatalog = {
  ...DEFAULT_MENU_CATALOG,
  categories: DEFAULT_MENU_CATALOG.categories.map((category) =>
    category.id === "base"
      ? {
          ...category,
          selectionMode: "HALF_SCOOP_PAIR",
          maxSelections: 2,
          itemPrices: { ...category.itemPrices, Rice: 45, Wrap: 45, "Brown Rice": 45 },
        }
      : category,
  ),
};

test("allows one base at one or two scoops with server-calculated pricing", () => {
  const oneScoop = calculateOrderPricing(
    bowl([{ name: "Rice", category: "base", scoops: 1 }]),
    "Aundh",
    basePairCatalogue,
  );
  const twoScoops = calculateOrderPricing(
    bowl([{ name: "Rice", category: "base", scoops: 2 }]),
    "Aundh",
    basePairCatalogue,
  );

  assert.equal(oneScoop.itemsSubtotal, 45);
  assert.equal(twoScoops.itemsSubtotal, 90);
  assert.match(twoScoops.bowls[0].details, /Rice × 2 scoops/);
});

test("allows two bases at half scoop each and one extra scoop allocated to either base", () => {
  const halfAndHalf = calculateOrderPricing(
    bowl([
      { name: "Rice", category: "base", scoops: 0.5 },
      { name: "Wrap", category: "base", scoops: 0.5 },
    ]),
    "Aundh",
    basePairCatalogue,
  );
  const extraRice = calculateOrderPricing(
    bowl([
      { name: "Rice", category: "base", scoops: 1.5 },
      { name: "Wrap", category: "base", scoops: 0.5 },
    ]),
    "Aundh",
    basePairCatalogue,
  );
  const extraWrap = calculateOrderPricing(
    bowl([
      { name: "Rice", category: "base", scoops: 0.5 },
      { name: "Wrap", category: "base", scoops: 1.5 },
    ]),
    "Aundh",
    basePairCatalogue,
  );

  assert.equal(halfAndHalf.itemsSubtotal, 45);
  assert.equal(extraRice.itemsSubtotal, 90);
  assert.equal(extraWrap.itemsSubtotal, 90);
  assert.match(extraRice.bowls[0].details, /Rice × 1.5 scoops/);
  assert.match(extraRice.bowls[0].details, /Wrap × 0.5 scoops/);
  assert.match(extraWrap.bowls[0].details, /Rice × 0.5 scoops/);
  assert.match(extraWrap.bowls[0].details, /Wrap × 1.5 scoops/);
});

test("rejects base allocations above two scoops or outside the supported scoop steps", () => {
  const invalidAllocations = [
    [{ name: "Rice", category: "base", scoops: 0.5 }],
    [{ name: "Rice", category: "base", scoops: 2.5 }],
    [
      { name: "Rice", category: "base", scoops: 1 },
      { name: "Wrap", category: "base", scoops: 1 },
    ],
    [
      { name: "Rice", category: "base", scoops: 1.5 },
      { name: "Wrap", category: "base", scoops: 1.5 },
    ],
    [
      { name: "Rice", category: "base", scoops: 1 },
      { name: "Wrap", category: "base", scoops: 0.5 },
    ],
    [
      { name: "Rice", category: "base", scoops: 0.5 },
      { name: "Wrap", category: "base", scoops: 0.5 },
      { name: "Brown Rice", category: "base", scoops: 0.5 },
    ],
  ];

  for (const allocation of invalidAllocations) {
    assert.throws(
      () => calculateOrderPricing(bowl(allocation), "Aundh", basePairCatalogue),
      PricingValidationError,
    );
  }
});

const basePairCatalogue: MenuPricingCatalog = {
  ...DEFAULT_MENU_CATALOG,
  categories: DEFAULT_MENU_CATALOG.categories.map((category) =>
    category.id === "base"
      ? {
          ...category,
          selectionMode: "HALF_SCOOP_PAIR",
          maxSelections: 2,
          itemPrices: { ...category.itemPrices, Rice: 45, Wrap: 45, "Brown Rice": 45 },
        }
      : category,
  ),
};

test("allows one base at one or two scoops with server-calculated pricing", () => {
  const oneScoop = calculateOrderPricing(
    bowl([{ name: "Rice", category: "base", scoops: 1 }]),
    "Aundh",
    basePairCatalogue,
  );
  const twoScoops = calculateOrderPricing(
    bowl([{ name: "Rice", category: "base", scoops: 2 }]),
    "Aundh",
    basePairCatalogue,
  );

  assert.equal(oneScoop.itemsSubtotal, 45);
  assert.equal(twoScoops.itemsSubtotal, 90);
  assert.match(twoScoops.bowls[0].details, /Rice × 2 scoops/);
});

test("allows two bases at half scoop each and one extra scoop allocated to either base", () => {
  const halfAndHalf = calculateOrderPricing(
    bowl([
      { name: "Rice", category: "base", scoops: 0.5 },
      { name: "Wrap", category: "base", scoops: 0.5 },
    ]),
    "Aundh",
    basePairCatalogue,
  );
  const extraRice = calculateOrderPricing(
    bowl([
      { name: "Rice", category: "base", scoops: 1.5 },
      { name: "Wrap", category: "base", scoops: 0.5 },
    ]),
    "Aundh",
    basePairCatalogue,
  );
  const extraWrap = calculateOrderPricing(
    bowl([
      { name: "Rice", category: "base", scoops: 0.5 },
      { name: "Wrap", category: "base", scoops: 1.5 },
    ]),
    "Aundh",
    basePairCatalogue,
  );

  assert.equal(halfAndHalf.itemsSubtotal, 45);
  assert.equal(extraRice.itemsSubtotal, 90);
  assert.equal(extraWrap.itemsSubtotal, 90);
  assert.match(extraRice.bowls[0].details, /Rice × 1.5 scoops/);
  assert.match(extraRice.bowls[0].details, /Wrap × 0.5 scoops/);
  assert.match(extraWrap.bowls[0].details, /Rice × 0.5 scoops/);
  assert.match(extraWrap.bowls[0].details, /Wrap × 1.5 scoops/);
});

test("rejects base allocations above two scoops or outside the supported scoop steps", () => {
  const invalidAllocations = [
    [{ name: "Rice", category: "base", scoops: 0.5 }],
    [{ name: "Rice", category: "base", scoops: 2.5 }],
    [
      { name: "Rice", category: "base", scoops: 1 },
      { name: "Wrap", category: "base", scoops: 1 },
    ],
    [
      { name: "Rice", category: "base", scoops: 1.5 },
      { name: "Wrap", category: "base", scoops: 1.5 },
    ],
    [
      { name: "Rice", category: "base", scoops: 1 },
      { name: "Wrap", category: "base", scoops: 0.5 },
    ],
    [
      { name: "Rice", category: "base", scoops: 0.5 },
      { name: "Wrap", category: "base", scoops: 0.5 },
      { name: "Brown Rice", category: "base", scoops: 0.5 },
    ],
  ];

  for (const allocation of invalidAllocations) {
    assert.throws(
      () => calculateOrderPricing(bowl(allocation), "Aundh", basePairCatalogue),
      PricingValidationError,
    );
  }
});


test("prices every final Base item individually and ignores client-submitted prices", () => {
  const expected = {
    Rice: 35,
    "Brown Rice": 45,
    Lettuce: 50,
    Wrap: 35,
    Sub: 40,
    Pasta: 80,
    Quinoa: 80,
    Hummus: 100,
    "Mashed Potato": 100,
  };

  for (const [name, price] of Object.entries(expected)) {
    const result = calculateOrderPricing(
      bowl([{ name, category: "base", scoops: 1, price: 0 }]),
      "Aundh",
    );
    assert.equal(result.itemsSubtotal, price, name);
    assert.equal(result.total, price, name);
  }
});

test("prices every final Protein item individually", () => {
  const expected = {
    "Garlic Roast Chicken": 40,
    "Chipotle Chicken": 55,
    "Garlic Roast Paneer": 40,
    "Chipotle Paneer": 55,
  };

  for (const [name, price] of Object.entries(expected)) {
    const result = calculateOrderPricing(
      bowl([{ name, category: "protein", scoops: 1, price: 9999 }]),
      "Aundh",
    );
    assert.equal(result.itemsSubtotal, price, name);
    assert.equal(result.total, price, name);
  }
});

test("calculates a mixed bowl with item-level prices and applies delivery once", () => {
  const result = calculateOrderPricing(
    bowl([
      { name: "Brown Rice", category: "base", scoops: 1 },
      { name: "Garlic Roast Chicken", category: "protein", scoops: 1 },
      { name: "Chipotle Paneer", category: "protein", scoops: 1 },
      { name: "Quinoa", category: "base", scoops: 1 },
    ]),
    "Camp",
  );

  assert.equal(result.itemsSubtotal, 220);
  assert.equal(result.deliveryCharge, 50);
  assert.equal(result.total, 270);
});

test("rejects old, unknown and invalid menu selections", () => {
  assert.throws(
    () => calculateOrderPricing(bowl([{ name: "Soya Chunks", category: "protein", scoops: 1 }]), "Aundh"),
    PricingValidationError,
  );
  assert.throws(
    () => calculateOrderPricing(bowl([{ name: "Continental Bowl", category: "signature", scoops: 1 }]), "Aundh"),
    PricingValidationError,
  );
  assert.throws(
    () => calculateOrderPricing(bowl([{ name: "Rice", category: "unknown", scoops: 1 }]), "Aundh"),
    PricingValidationError,
  );
  assert.throws(
    () => calculateOrderPricing(bowl([{ name: "Rice", category: "base", scoops: 0.5 }]), "Aundh"),
    PricingValidationError,
  );
});

test("rejects unavailable or unpriced item selections", () => {
  const unavailableCatalogue: MenuPricingCatalog = {
    ...DEFAULT_MENU_CATALOG,
    categories: DEFAULT_MENU_CATALOG.categories.map((category) =>
      category.id === "protein"
        ? { ...category, items: ["Chipotle Paneer"], itemPrices: { "Chipotle Paneer": 55 } }
        : category,
    ),
  };

  assert.throws(
    () => calculateOrderPricing(bowl([{ name: "Garlic Roast Chicken", category: "protein", scoops: 1 }]), "Aundh", unavailableCatalogue),
    PricingValidationError,
  );

  const unpricedCatalogue: MenuPricingCatalog = {
    ...DEFAULT_MENU_CATALOG,
    categories: DEFAULT_MENU_CATALOG.categories.map((category) =>
      category.id === "base"
        ? { ...category, itemPrices: { ...category.itemPrices, Rice: Number.NaN } }
        : category,
    ),
  };
  assert.throws(
    () => calculateOrderPricing(bowl([{ name: "Rice", category: "base", scoops: 1 }]), "Aundh", unpricedCatalogue),
    PricingValidationError,
  );
});

test("preserves the configured delivery fees and rejects unsupported areas", () => {
  const freeAreas = [
    "Shivajinagar", "Aundh", "Baner", "Balewadi", "Pashan",
    "Pimple Saudagar", "Pimple Nilakh", "Bopodi", "Pune University",
  ];
  const fiftyRupeeAreas = ["Camp", "Sus Road", "Wakad", "Khadki", "Wakdewadi"];

  for (const area of freeAreas) {
    assert.equal(calculateOrderPricing(bowl([{ name: "Rice", category: "base", scoops: 1 }]), area).deliveryCharge, 0);
  }
  for (const area of fiftyRupeeAreas) {
    assert.equal(calculateOrderPricing(bowl([{ name: "Rice", category: "base", scoops: 1 }]), area).deliveryCharge, 50);
  }
  assert.equal(calculateOrderPricing(bowl([{ name: "Rice", category: "base", scoops: 1 }]), "Other").deliveryCharge, 60);
  assert.throws(
    () => calculateOrderPricing(bowl([{ name: "Rice", category: "base", scoops: 1 }]), "Mumbai"),
    PricingValidationError,
  );
});

test("shared fallback catalogue matches the confirmed final menu exactly", () => {
  const catalogue = getPublicMenuCatalog();
  assert.deepEqual(catalogue.categories.map((category) => category.id), ["base", "protein"]);
  assert.deepEqual(catalogue.categories[0].items, [
    "Rice", "Brown Rice", "Lettuce", "Wrap", "Sub", "Pasta", "Quinoa", "Hummus", "Mashed Potato",
  ]);
  assert.deepEqual(catalogue.categories[0].itemPrices, {
    Rice: 35, "Brown Rice": 45, Lettuce: 50, Wrap: 35, Sub: 40, Pasta: 80, Quinoa: 80, Hummus: 100, "Mashed Potato": 100,
  });
  assert.deepEqual(catalogue.categories[1].items, [
    "Garlic Roast Chicken", "Chipotle Chicken", "Garlic Roast Paneer", "Chipotle Paneer",
  ]);
  assert.deepEqual(catalogue.categories[1].itemPrices, {
    "Garlic Roast Chicken": 40, "Chipotle Chicken": 55, "Garlic Roast Paneer": 40, "Chipotle Paneer": 55,
  });
  assert.equal(catalogue.signatureBowls.length, 0);
});

test("NC valuation uses the same item prices and saves menu snapshots", () => {
  const result = calculateNcMenuPricing([
    { name: "Brown Rice", category: "base", scoops: 1 },
    { name: "Garlic Roast Chicken", category: "protein", scoops: 2 },
    { name: "Chipotle Paneer", category: "protein", scoops: 1 },
  ]);

  assert.equal(result.totalMenuValue, 180);
  assert.equal(result.items[0].unitPrice, 45);
  assert.equal(result.items[1].unitPrice, 40);
  assert.equal(result.items[1].lineValue, 80);
  assert.equal(result.items[2].unitPrice, 55);
  assert.equal(result.items[2].categoryNameSnapshot, "Protein");
});

test("NC valuation rejects removed or invalid selections", () => {
  assert.throws(
    () => calculateNcMenuPricing([{ name: "Chicken", category: "protein", scoops: 1 }]),
    PricingValidationError,
  );
  assert.throws(
    () => calculateNcMenuPricing([{ name: "Rice", category: "base", scoops: 0.5 }]),
    PricingValidationError,
  );
});

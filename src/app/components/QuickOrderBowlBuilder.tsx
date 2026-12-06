import { useMemo, useState } from "react";
import { Check, Minus, Plus, RotateCcw, Sparkles } from "lucide-react";
import type { BowlItem } from "./BowlBuilder";
import "./QuickOrderBowlBuilder.css";

type MenuCategory = {
  id: string;
  name: string;
  subtitle: string;
  pricePerScoop: number;
  pricingMode?: "CATEGORY_SCOOP" | "ITEM_SCOOP" | "FIXED_ITEM";
  selectionMode?: "STANDARD" | "VEGETABLE_MIX" | "HALF_SCOOP_PAIR" | "FIXED_ITEM";
  itemPrices?: Record<string, number>;
  itemImages?: Record<string, string>;
  maxSelections?: number | null;
  items: readonly string[];
  note?: string | null;
};

type Props = {
  categories: readonly MenuCategory[];
  draftItems: BowlItem[];
  selectedVeggies: string[];
  veggieScoops: number;
  total: number;
  editing: boolean;
  onChangeIngredient: (categoryId: string, itemName: string, direction: 1 | -1) => void;
  onChangeVeggieScoops: (direction: 1 | -1) => void;
  onSave: () => void;
  onClear: () => void;
  formatMoney: (value: number) => string;
};

type Pick = { category: string; name: string; scoops: number; price: number };

const FOOD_EMOJI: Record<string, string> = {
  "Rice": "🍚",
  "Brown Rice": "🌾",
  "Lettuce": "🥬",
  "Wrap": "🌯",
  "Sub": "🥖",
  "Pasta": "🍝",
  "Quinoa": "🌱",
  "Hummus": "🧆",
  "Mashed Potato": "🥔",
  "Garlic Roast Chicken": "🍗",
  "Chipotle Chicken": "🌶️",
  "Garlic Roast Paneer": "🧀",
  "Chipotle Paneer": "🌶️",
};

const FOOD_COLOR: Record<string, string> = {
  "Rice": "#f3e8c9",
  "Brown Rice": "#b68b58",
  "Lettuce": "#78a85c",
  "Wrap": "#d5ad72",
  "Sub": "#c99250",
  "Pasta": "#e4bd70",
  "Quinoa": "#d7c9a4",
  "Hummus": "#d8bd82",
  "Mashed Potato": "#f1e0b7",
  "Garlic Roast Chicken": "#b9683e",
  "Chipotle Chicken": "#c64e2d",
  "Garlic Roast Paneer": "#e9d8a7",
  "Chipotle Paneer": "#d47b42",
};

const INGREDIENT_SPRITE = "/quick-order-ingredient-sprite.webp";
const SPRITE_TILE = 70;
const SPRITE_MAP: Record<string, [number, number]> = {
  "Rice": [0, 0],
  "Brown Rice": [1, 0],
  "Lettuce": [2, 0],
  "Wrap": [0, 1],
  "Pasta": [1, 1],
  "Garlic Roast Chicken": [2, 1],
  "Chipotle Chicken": [0, 2],
  "Garlic Roast Paneer": [1, 2],
  "Chipotle Paneer": [2, 2],
};
const FOOD_POSITIONS = [
  [203, 129], [280, 111], [356, 133], [226, 180], [319, 178],
  [165, 158], [390, 165], [264, 207], [344, 210], [197, 213],
  [280, 204], [239, 94], [337, 96],
];

function itemEmoji(name: string) {
  return FOOD_EMOJI[name] ?? "🥗";
}

function itemColor(name: string, fallback: string) {
  return FOOD_COLOR[name] ?? fallback;
}

function ItemCard({
  category, item, quantity, price, disabled, onAdd, onRemove, onDragStart,
}: {
  category: MenuCategory;
  item: string;
  quantity: number;
  price: number;
  disabled: boolean;
  onAdd: () => void;
  onRemove: () => void;
  onDragStart: (event: React.DragEvent<HTMLElement>) => void;
}) {
  const isFixed = category.pricingMode === "FIXED_ITEM";
  return (
    <article
      className={"qob-item-card " + (quantity > 0 ? "is-selected" : "") + (disabled ? " is-disabled" : "")}
      draggable={!disabled}
      onDragStart={onDragStart}
      onDragEnd={(event) => event.currentTarget.classList.remove("is-dragging")}
      onDrag={(event) => { if (event.currentTarget.classList.contains("is-dragging")) return; event.currentTarget.classList.add("is-dragging"); }}
      title="Drag this ingredient into the bowl, or use Add"
    >
      <div className={"qob-item-art " + (category.itemImages?.[item] || SPRITE_MAP[item] ? "has-photo" : "")} aria-hidden="true">
        {category.itemImages?.[item] ? (
          <img className="qob-item-image" src={category.itemImages[item]} alt="" style={{ objectFit: category.id === "dressing" ? "contain" : "cover" }}/>
        ) : SPRITE_MAP[item] ? (
          <span className="qob-item-photo" style={{
            backgroundImage: "url(" + INGREDIENT_SPRITE + ")",
            backgroundPosition: (SPRITE_MAP[item][0] * 50) + "% " + (SPRITE_MAP[item][1] * 50) + "%",
          }}/>
        ) : <span className="qob-item-emoji">{itemEmoji(item)}</span>}
        <span className="qob-item-art-shine"/>
        {quantity > 0 && <span className="qob-item-selected"><Check size={12}/></span>}
      </div>
      <div className="qob-item-copy">
        <strong>{item}</strong>
        <small>{price > 0 ? "₹" + price + (isFixed ? " / item" : " / scoop") : "Price not set"}</small>
      </div>
      <div className="qob-item-action">
        {quantity > 0 ? (
          <div className="qob-quantity" aria-label={item + " quantity"}>
            <button type="button" onClick={onRemove} aria-label={"Remove one " + item}><Minus size={13}/></button>
            <b>{quantity}</b>
            <button type="button" onClick={onAdd} aria-label={"Add one " + item}><Plus size={13}/></button>
          </div>
        ) : (
          <button type="button" className="qob-add" onClick={onAdd} disabled={disabled}><Plus size={13}/> Add</button>
        )}
      </div>
    </article>
  );
}

export default function QuickOrderBowlBuilder({
  categories, draftItems, selectedVeggies, veggieScoops, total, editing,
  onChangeIngredient, onChangeVeggieScoops, onSave, onClear, formatMoney,
}: Props) {
  const [isOverBowl, setIsOverBowl] = useState(false);
  const [howOpen, setHowOpen] = useState(false);

  const picks = useMemo<Pick[]>(() => {
    const standard = draftItems.map((item) => ({
      category: item.category, name: item.name, scoops: item.scoops, price: item.price,
    }));
    const vegCategory = categories.find((category) => category.selectionMode === "VEGETABLE_MIX");
    const veg = vegCategory && selectedVeggies.length > 0 && veggieScoops > 0
      ? selectedVeggies.map((name) => ({
          category: vegCategory.id, name, scoops: veggieScoops / selectedVeggies.length,
          price: vegCategory.pricePerScoop,
        }))
      : [];
    return [...standard, ...veg];
  }, [categories, draftItems, selectedVeggies, veggieScoops]);

  const scoopCount = draftItems.reduce((sum, item) => sum + item.scoops, 0) + veggieScoops;
  const pickCount = draftItems.length + (selectedVeggies.length ? 1 : 0);
  const baseCategory = categories.find((category) => category.id === "base") ?? categories[0];
  const proteinCategory = categories.find((category) => category.id === "protein") ?? categories[1];
  const sideCategories = categories.filter((category) => category.id !== baseCategory?.id && category.id !== proteinCategory?.id);

  const quantityFor = (category: MenuCategory, item: string) => {
    if (category.selectionMode === "VEGETABLE_MIX") return selectedVeggies.includes(item) ? veggieScoops : 0;
    return draftItems.find((entry) => entry.category === category.id && entry.name === item)?.scoops ?? 0;
  };

  const priceFor = (category: MenuCategory, item: string) => {
    if (category.pricingMode === "CATEGORY_SCOOP" || category.selectionMode === "VEGETABLE_MIX") {
      return category.pricePerScoop ?? 0;
    }
    return category.itemPrices?.[item] ?? 0;
  };

  const addItem = (category: MenuCategory, item: string) => onChangeIngredient(category.id, item, 1);
  const removeItem = (category: MenuCategory, item: string) => onChangeIngredient(category.id, item, -1);

  const dragItem = (category: MenuCategory, item: string) => (event: React.DragEvent<HTMLElement>) => {
    event.dataTransfer.effectAllowed = "copy";
    event.dataTransfer.setData("application/x-underground-menu", JSON.stringify({ categoryId: category.id, name: item }));
    event.dataTransfer.setData("text/plain", item);
    event.currentTarget.classList.add("is-dragging");
  };

  const acceptDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsOverBowl(false);
    const raw = event.dataTransfer.getData("application/x-underground-menu");
    if (!raw) return;
    try {
      const payload = JSON.parse(raw) as { categoryId?: string; name?: string };
      const category = categories.find((entry) => entry.id === payload.categoryId);
      if (category && typeof payload.name === "string" && category.items.includes(payload.name)) {
        addItem(category, payload.name);
      }
    } catch {
      // Ignore malformed drag payloads; the regular Add control remains available.
    }
  };

  const renderCategory = (category: MenuCategory, index: number, side: "left" | "right" | "extra") => (
    <section className={"qob-category qob-category-" + side} key={category.id}>
      <header className="qob-category-head">
        <div className="qob-category-count">{String(index + 1).padStart(2, "0")}</div>
        <div>
          <span>THE INGREDIENT STATION</span>
          <h3>{category.name}</h3>
          <p>{category.subtitle || "Choose what goes into your bowl."}</p>
        </div>
      </header>
      <div className="qob-items-grid">
        {category.items.map((item) => {
          const quantity = quantityFor(category, item);
          const pairCount = draftItems.filter((entry) => entry.category === category.id).length;
          const disabled = category.selectionMode === "HALF_SCOOP_PAIR" &&
            quantity === 0 && pairCount >= (category.maxSelections ?? 2);
          return (
            <ItemCard
              key={category.id + ":" + item}
              category={category}
              item={item}
              quantity={quantity}
              price={priceFor(category, item)}
              disabled={disabled}
              onAdd={() => addItem(category, item)}
              onRemove={() => removeItem(category, item)}
              onDragStart={dragItem(category, item)}
            />
          );
        })}
      </div>
      {category.selectionMode === "VEGETABLE_MIX" && selectedVeggies.length > 0 && (
        <div className="qob-veggie-scoops">
          <span>{selectedVeggies.length} varieties · {formatMoney(category.pricePerScoop)} per scoop</span>
          <div>
            <button type="button" onClick={() => onChangeVeggieScoops(-1)} aria-label="Remove a veggie scoop"><Minus size={13}/></button>
            <b>{veggieScoops} scoops</b>
            <button type="button" onClick={() => onChangeVeggieScoops(1)} aria-label="Add a veggie scoop"><Plus size={13}/></button>
          </div>
        </div>
      )}
    </section>
  );

  return (
    <div className="qob-counter">
      <div className="qob-counter-head">
        <div>
          <span className="qob-eyebrow"><i/> THE UNDERGROUND PREP COUNTER</span>
          <h2>Build it <em>your way.</em></h2>
          <p>Drag a pick into the bowl, or tap Add. Watch your bowl take shape as you build it.</p>
        </div>
        <div className="qob-how-wrap">
          <button type="button" className="qob-how" onClick={() => setHowOpen((open) => !open)} aria-expanded={howOpen}>
            <span>How it works</span><b>?</b>
          </button>
          {howOpen && (
            <div className="qob-how-pop">
              <strong>Make it yours in two moves</strong>
              <ol><li>Drag or tap ingredients to add them.</li><li>Use + / − to adjust scoops.</li><li>Use the selected ingredient chips under the bowl to remove a pick.</li></ol>
            </div>
          )}
        </div>
      </div>

      <div className="qob-counter-grid">
        {baseCategory && renderCategory(baseCategory, 0, "left")}

        <div
          className={"qob-bowl-stage " + (isOverBowl ? "is-drop-target" : "")}
          onDragOver={(event) => { event.preventDefault(); event.dataTransfer.dropEffect = "copy"; setIsOverBowl(true); }}
          onDragEnter={(event) => { event.preventDefault(); setIsOverBowl(true); }}
          onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setIsOverBowl(false); }}
          onDrop={acceptDrop}
          role="region"
          aria-label="Your bowl. Drop ingredients here."
        >
          <div className="qob-bowl-note">
            <span>YOUR BOWL</span>
            <strong>{picks.length ? picks.map((pick) => pick.name).join(" · ") : "Fresh ingredients. Built by you."}</strong>
          </div>
          <div className="qob-bowl-visual" style={{ ["--qob-growth" as string]: Math.min(scoopCount, 8) }}>
            <svg viewBox="0 0 560 360" role="img" aria-label={picks.length ? "Bowl with " + picks.map((pick) => pick.name).join(", ") : "Empty bowl waiting for ingredients"}>
              <defs>
                <linearGradient id="qob-shell" x1="0" y1="0" x2="0.2" y2="1">
                  <stop offset="0%" stopColor="#ff9b80"/>
                  <stop offset="48%" stopColor="#f26c54"/>
                  <stop offset="100%" stopColor="#c64c3c"/>
                </linearGradient>
                <linearGradient id="qob-rim" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#fffdf4"/>
                  <stop offset="55%" stopColor="#ead9bc"/>
                  <stop offset="100%" stopColor="#c8aa80"/>
                </linearGradient>
                <radialGradient id="qob-food-bed" cx="48%" cy="38%" r="75%">
                  <stop offset="0%" stopColor="#fff8df"/>
                  <stop offset="100%" stopColor="#d9c59b"/>
                </radialGradient>
                <clipPath id="qob-bowl-clip"><ellipse cx="280" cy="142" rx="194" ry="91"/></clipPath>
                <filter id="qob-shadow" x="-30%" y="-30%" width="160%" height="180%">
                  <feGaussianBlur stdDeviation="12"/>
                </filter>
              </defs>
              <ellipse cx="280" cy="306" rx="185" ry="25" fill="#46311d" opacity=".18" filter="url(#qob-shadow)"/>
              <path d="M59 142 C74 254 157 319 280 319 C403 319 486 254 501 142 Z" fill="url(#qob-shell)" stroke="#ad493b" strokeWidth="5"/>
              <path d="M91 154 C123 247 189 286 280 286 C371 286 437 247 469 154" fill="none" stroke="#ffd0ba" strokeWidth="4" opacity=".8"/>
              <ellipse cx="280" cy="142" rx="220" ry="111" fill="url(#qob-rim)" stroke="#ba9a6b" strokeWidth="7"/>
              <ellipse cx="280" cy="142" rx="199" ry="97" fill="#f3ead7"/>
              <g clipPath="url(#qob-bowl-clip)">
                <ellipse cx="280" cy="142" rx="194" ry="91" fill="url(#qob-food-bed)"/>
                {picks.length === 0 ? (
                  <g className="qob-empty-hint">
                    <text x="280" y="137" textAnchor="middle">DROP YOUR FIRST PICK</text>
                    <text x="280" y="160" textAnchor="middle">RIGHT HERE</text>
                  </g>
                ) : picks.map((pick, index) => {
                  const center = FOOD_POSITIONS[index % FOOD_POSITIONS.length];
                  const color = itemColor(pick.name, pick.category === "protein" ? "#bb7047" : "#d9c59b");
                  const sprite = SPRITE_MAP[pick.name];
                  if (sprite) {
                    const layers = Math.max(1, Math.min(3, Math.ceil(pick.scoops)));
                    return (
                      <g className="qob-food-arrive" key={pick.category + ":" + pick.name} style={{ animationDelay: (index * 55) + "ms" }} transform={"translate(" + center[0] + " " + center[1] + ")"}>
                        {Array.from({ length: layers }, (_, layer) => {
                          const dx = (layer - (layers - 1) / 2) * 11;
                          const dy = Math.abs(layer - (layers - 1) / 2) * 3;
                          return (
                            <g key={layer}>
                              <defs>
                                <clipPath id={"qob-photo-clip-" + index + "-" + layer}>
                                  <ellipse cx="0" cy="0" rx={27 + (layer === 0 ? 2 : 0)} ry={22 + (layer === 0 ? 2 : 0)}/>
                                </clipPath>
                              </defs>
                              <image
                                href={INGREDIENT_SPRITE}
                                x={-35 - sprite[0] * SPRITE_TILE + dx}
                                y={-35 - sprite[1] * SPRITE_TILE - dy}
                                width={SPRITE_TILE * 3}
                                height={SPRITE_TILE * 3}
                                preserveAspectRatio="none"
                                clipPath={"url(#qob-photo-clip-" + index + "-" + layer + ")"}
                              />
                            </g>
                          );
                        })}
                        <ellipse cx="0" cy="0" rx="30" ry="21" fill="none" stroke="#fff6df" strokeWidth="1.1" opacity=".6"/>
                      </g>
                    );
                  }
                  const pieces = Array.from({ length: 7 }, (_, piece) => {
                    const x = ((piece * 37 + index * 17) % 76) - 38;
                    const y = ((piece * 23 + index * 11) % 38) - 19;
                    const width = 9 + ((piece + index) % 4) * 3;
                    return { x, y, width, height: width * (pick.category === "protein" ? .68 : .52), rotate: (piece * 29 + index * 13) % 90 - 45 };
                  });
                  return (
                    <g className="qob-food-arrive" key={pick.category + ":" + pick.name} style={{ animationDelay: (index * 45) + "ms" }} transform={"translate(" + center[0] + " " + center[1] + ")"}>
                      {pieces.map((piece, pieceIndex) => (
                        <rect key={pieceIndex} x={piece.x - piece.width / 2} y={piece.y - piece.height / 2}
                          width={piece.width} height={piece.height} rx={piece.height / 2}
                          fill={color} stroke="#6b4b2d" strokeOpacity=".16" strokeWidth="1"
                          transform={"rotate(" + piece.rotate + " " + piece.x + " " + piece.y + ")"}/>
                      ))}
                      <circle cx="0" cy="0" r="4" fill="#fff6d8" opacity=".45"/>
                    </g>
                  );
                })}
              </g>
              <ellipse cx="280" cy="142" rx="220" ry="111" fill="none" stroke="#fffdf3" strokeWidth="5" opacity=".8"/>
            </svg>
            <div className="qob-bowl-badge">{picks.length ? picks.length + " picks in the mix" : "Waiting for good things"}</div>
          </div>
          <div className="qob-bowl-caption">
            <span className="qob-caption-dot"/>
            {isOverBowl ? "Let go — add it to your bowl" : picks.length ? "A little more good stuff?" : "Drag an ingredient here to get started"}
          </div>
          <div className="qob-selection-list">
            {picks.length ? picks.map((pick) => (
              <button
                type="button"
                key={pick.category + ":" + pick.name}
                onClick={() => onChangeIngredient(pick.category, pick.name, -1)}
                title={"Remove " + pick.name}
              >
                <span>{itemEmoji(pick.name)} {pick.name}</span>
                <small>{pick.scoops % 1 === 0 ? pick.scoops : pick.scoops.toFixed(1)} × {formatMoney(pick.price)}</small>
                <strong>{formatMoney(pick.scoops * pick.price)}</strong>
                <b>×</b>
              </button>
            )) : <span className="qob-selection-empty">Your picks will show up here.</span>}
          </div>
        </div>

        {proteinCategory && proteinCategory.id !== baseCategory?.id && renderCategory(proteinCategory, 1, "right")}
      </div>

      {sideCategories.length > 0 && (
        <div className="qob-extra-categories">
          {sideCategories.map((category, index) => renderCategory(category, index + 2, "extra"))}
        </div>
      )}

      <div className="qob-builder-bar">
        <div className="qob-builder-progress">
          <span className={baseCategory && picks.some((pick) => pick.category === baseCategory.id) ? "is-done" : ""}><b>01</b> Choose base</span>
          <i/>
          <span className={proteinCategory && picks.some((pick) => pick.category === proteinCategory.id) ? "is-done" : ""}><b>02</b> Add protein</span>
        </div>
        <div className="qob-builder-total">
          <small>{pickCount} pick{pickCount === 1 ? "" : "s"} · {scoopCount} scoop{scoopCount === 1 ? "" : "s"}</small>
          <strong>{formatMoney(total)}</strong>
        </div>
        <div className="qob-builder-actions">
          <button type="button" className="qob-reset" onClick={onClear} disabled={pickCount === 0}><RotateCcw size={14}/> Reset</button>
          <button type="button" className="qob-save" onClick={onSave} disabled={pickCount === 0}>{editing ? "Save changes" : "Add bowl to order"} <Sparkles size={15}/></button>
        </div>
      </div>
      <p className="qob-counter-footnote">Live menu prices · final amount is recalculated securely by the kitchen when you place your order.</p>
    </div>
  );
}

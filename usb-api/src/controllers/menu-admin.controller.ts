import { Prisma, MenuPricingMode, MenuSelectionMode } from "@prisma/client";
import type { Request, RequestHandler } from "express";
import {
  createMenuCategory,
  createMenuDeliveryArea,
  createMenuItem,
  getAdminMenuCatalog,
  updateMenuCategory,
  updateMenuDeliveryArea,
  updateMenuItem,
} from "../services/menu.service.js";

class MenuAdminError extends Error {
  constructor(message: string, public readonly statusCode: 400 | 404 | 409 = 400) {
    super(message);
    this.name = "MenuAdminError";
  }
}

type JsonObject = Record<string, unknown>;

function bodyObject(req: Request): JsonObject {
  const value: unknown = req.body;
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new MenuAdminError("Request body must be a JSON object.");
  }
  return value as JsonObject;
}

function requiredString(body: JsonObject, field: string, maxLength: number): string {
  const value = body[field];
  if (typeof value !== "string" || !value.trim() || value.trim().length > maxLength) {
    throw new MenuAdminError(field + " must contain between 1 and " + maxLength + " characters.");
  }
  return value.trim();
}

function optionalString(body: JsonObject, field: string, maxLength: number, nullable = false): string | null | undefined {
  const value = body[field];
  if (value === undefined) return undefined;
  if (value === null && nullable) return null;
  if (typeof value !== "string" || value.length > maxLength) throw new MenuAdminError(field + " must be text.");
  return value.trim() || (nullable ? null : "");
}

function optionalMenuImageUrl(body: JsonObject): string | null | undefined {
  const value = body.imageUrl;
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  if (typeof value !== "string" || value.length > 2048) throw new MenuAdminError("Choose a valid menu photo.");
  const normalized = value.trim();
  if (/^data:image\/webp;base64,[A-Za-z0-9+/]+={0,2}$/.test(normalized)) return normalized;
  let parsed: URL;
  try { parsed = new URL(normalized); } catch { throw new MenuAdminError("Choose a valid menu photo URL."); }
  const supabaseUrl = process.env.SUPABASE_URL;
  if (!supabaseUrl || parsed.protocol !== "https:" || parsed.host !== new URL(supabaseUrl).host ||
      !parsed.pathname.startsWith("/storage/v1/object/public/menu-images/") || parsed.search || parsed.hash) {
    throw new MenuAdminError("Menu photos must come from the Underground menu image library.");
  }
  return parsed.toString();
}

function optionalBoolean(body: JsonObject, field: string): boolean | undefined {
  const value = body[field];
  if (value === undefined) return undefined;
  if (typeof value !== "boolean") throw new MenuAdminError(field + " must be true or false.");
  return value;
}

function optionalInteger(body: JsonObject, field: string, min = 0): number | undefined {
  const value = body[field];
  if (value === undefined) return undefined;
  if (!Number.isInteger(value) || Number(value) < min || Number(value) > 1000000) {
    throw new MenuAdminError(field + " must be a whole number.");
  }
  return Number(value);
}

function optionalNullableInteger(body: JsonObject, field: string, min = 1): number | null | undefined {
  const value = body[field];
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  if (!Number.isInteger(value) || Number(value) < min || Number(value) > 1000000) {
    throw new MenuAdminError(field + " must be a whole number.");
  }
  return Number(value);
}

function optionalPrice(body: JsonObject, field: string, nullable = true): string | null | undefined {
  const value = body[field];
  if (value === undefined) return undefined;
  if (value === null && nullable) return null;
  const numberValue = typeof value === "string" && value.trim() ? Number(value) : value;
  if (typeof numberValue !== "number" || !Number.isFinite(numberValue) || numberValue < 0 || numberValue > 1000000) {
    throw new MenuAdminError(field + " must be a valid non-negative amount.");
  }
  return numberValue.toFixed(2);
}

function enumValue<T extends Record<string, string>>(value: unknown, values: T, field: string): T[keyof T] {
  if (typeof value !== "string" || !Object.values(values).includes(value)) {
    throw new MenuAdminError("Choose a valid " + field + ".");
  }
  return value as T[keyof T];
}

function pathId(req: Request, name: string): string {
  const value = req.params[name];
  if (typeof value !== "string" || !value.trim()) throw new MenuAdminError("Missing record ID.");
  return value.trim();
}

function controller(action: (req: Request) => Promise<unknown>, successStatus = 200): RequestHandler {
  return async (req, res) => {
    try {
      res.status(successStatus).json(await action(req));
    } catch (error) {
      if (error instanceof MenuAdminError) {
        res.status(error.statusCode).json({ error: error.message });
        return;
      }
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === "P2002") {
          res.status(409).json({ error: "A menu record with that name or code already exists." });
          return;
        }
        if (error.code === "P2025") {
          res.status(404).json({ error: "The requested menu record was not found." });
          return;
        }
        if (error.code === "P2003" || error.code === "P2014") {
          res.status(409).json({ error: "This menu change conflicts with an existing record." });
          return;
        }
      }
      console.error("Menu manager request failed", {
        name: (error as { name?: string })?.name,
        code: (error as { code?: string })?.code,
      });
      res.status(500).json({ error: "Unable to save the menu change. Please try again." });
    }
  };
}

export const getAdminMenu = controller(async () => getAdminMenuCatalog());

function validateCategoryPricing(selectionMode: MenuSelectionMode, pricingMode: MenuPricingMode, pricePerScoop: string | number | null | undefined) {
  if (selectionMode === MenuSelectionMode.VEGETABLE_MIX && (pricingMode !== MenuPricingMode.CATEGORY_SCOOP || pricePerScoop === null || pricePerScoop === undefined)) {
    throw new MenuAdminError("Vegetable mix categories must use a category price per scoop.");
  }
}

export const postMenuCategory = controller(async (req) => {
  const body = bodyObject(req);
  const code = requiredString(body, "code", 40).toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-|-$/g, "");
  if (!code || code === "signature") throw new MenuAdminError("Choose a different category code.");
  const pricingMode = body.pricingMode === undefined ? MenuPricingMode.CATEGORY_SCOOP : enumValue(body.pricingMode, MenuPricingMode, "pricing mode");
  const selectionMode = body.selectionMode === undefined ? MenuSelectionMode.STANDARD : enumValue(body.selectionMode, MenuSelectionMode, "selection mode");
  const pricePerScoop = optionalPrice(body, "pricePerScoop") as string | null | undefined;
  validateCategoryPricing(selectionMode, pricingMode, pricePerScoop);
  if (selectionMode === MenuSelectionMode.VEGETABLE_MIX && (body.isActive ?? true)) {
    const catalogue = await getAdminMenuCatalog();
    if (catalogue.categories.some((category) => category.isActive && category.selectionMode === MenuSelectionMode.VEGETABLE_MIX)) {
      throw new MenuAdminError("Only one active category can use the vegetable-mix scoop rule.", 409);
    }
  }
  return createMenuCategory({
    code,
    name: requiredString(body, "name", 100),
    subtitle: optionalString(body, "subtitle", 180) ?? "",
    note: optionalString(body, "note", 255, true),
    pricingMode,
    selectionMode,
    pricePerScoop,
    maxSelections: optionalNullableInteger(body, "maxSelections", 1),
    isActive: optionalBoolean(body, "isActive"),
    sortOrder: optionalInteger(body, "sortOrder"),
  });
}, 201);

export const patchMenuCategory = controller(async (req) => {
  const body = bodyObject(req);
  const id = pathId(req, "id");
  const existing = (await getAdminMenuCatalog()).categories.find((category) => category.id === id);
  if (!existing) throw new MenuAdminError("The requested menu category was not found.", 404);
  const pricingMode = body.pricingMode === undefined ? existing.pricingMode : enumValue(body.pricingMode, MenuPricingMode, "pricing mode");
  const selectionMode = body.selectionMode === undefined ? existing.selectionMode : enumValue(body.selectionMode, MenuSelectionMode, "selection mode");
  const pricePerScoop = body.pricePerScoop === undefined ? existing.pricePerScoop : optionalPrice(body, "pricePerScoop") as string | null;
  validateCategoryPricing(selectionMode, pricingMode, pricePerScoop);
  if (selectionMode === MenuSelectionMode.VEGETABLE_MIX && (body.isActive ?? existing.isActive)) {
    const catalogue = await getAdminMenuCatalog();
    if (catalogue.categories.some((category) => category.id !== id && category.isActive && category.selectionMode === MenuSelectionMode.VEGETABLE_MIX)) {
      throw new MenuAdminError("Only one active category can use the vegetable-mix scoop rule.", 409);
    }
  }
  return updateMenuCategory(id, {
    ...(body.name !== undefined ? { name: requiredString(body, "name", 100) } : {}),
    ...(body.subtitle !== undefined ? { subtitle: optionalString(body, "subtitle", 180) ?? "" } : {}),
    ...(body.note !== undefined ? { note: optionalString(body, "note", 255, true) } : {}),
    pricingMode,
    selectionMode,
    ...(body.pricePerScoop !== undefined ? { pricePerScoop: pricePerScoop as string | null } : {}),
    ...(body.maxSelections !== undefined ? { maxSelections: optionalNullableInteger(body, "maxSelections", 1) ?? null } : {}),
    ...(body.isActive !== undefined ? { isActive: optionalBoolean(body, "isActive") } : {}),
    ...(body.sortOrder !== undefined ? { sortOrder: optionalInteger(body, "sortOrder") } : {}),
  });
});

export const postMenuItem = controller(async (req) => {
  const body = bodyObject(req);
  return createMenuItem(pathId(req, "categoryId"), {
    name: requiredString(body, "name", 120),
    price: optionalPrice(body, "price"),
    tagline: optionalString(body, "tagline", 180, true),
    description: optionalString(body, "description", 10000, true),
    tag: optionalString(body, "tag", 60, true),
    tagColor: optionalString(body, "tagColor", 20, true),
    accentColor: optionalString(body, "accentColor", 20, true),
    imageUrl: optionalMenuImageUrl(body),
    isActive: optionalBoolean(body, "isActive"),
    sortOrder: optionalInteger(body, "sortOrder"),
  });
}, 201);

export const patchMenuItem = controller(async (req) => {
  const body = bodyObject(req);
  return updateMenuItem(pathId(req, "id"), {
    ...(body.name !== undefined ? { name: requiredString(body, "name", 120) } : {}),
    ...(body.price !== undefined ? { price: optionalPrice(body, "price") as string | null } : {}),
    ...(body.tagline !== undefined ? { tagline: optionalString(body, "tagline", 180, true) } : {}),
    ...(body.description !== undefined ? { description: optionalString(body, "description", 10000, true) } : {}),
    ...(body.tag !== undefined ? { tag: optionalString(body, "tag", 60, true) } : {}),
    ...(body.tagColor !== undefined ? { tagColor: optionalString(body, "tagColor", 20, true) } : {}),
    ...(body.accentColor !== undefined ? { accentColor: optionalString(body, "accentColor", 20, true) } : {}),
    ...(body.imageUrl !== undefined ? { imageUrl: optionalMenuImageUrl(body) } : {}),
    ...(body.isActive !== undefined ? { isActive: optionalBoolean(body, "isActive") } : {}),
    ...(body.sortOrder !== undefined ? { sortOrder: optionalInteger(body, "sortOrder") } : {}),
  });
});

export const postMenuDeliveryArea = controller(async (req) => {
  const body = bodyObject(req);
  return createMenuDeliveryArea({
    name: requiredString(body, "name", 100),
    deliveryCharge: optionalPrice(body, "deliveryCharge", false) as string,
    isActive: optionalBoolean(body, "isActive"),
    sortOrder: optionalInteger(body, "sortOrder"),
  });
}, 201);

export const patchMenuDeliveryArea = controller(async (req) => {
  const body = bodyObject(req);
  return updateMenuDeliveryArea(pathId(req, "id"), {
    ...(body.name !== undefined ? { name: requiredString(body, "name", 100) } : {}),
    ...(body.deliveryCharge !== undefined ? { deliveryCharge: optionalPrice(body, "deliveryCharge", false) as string } : {}),
    ...(body.isActive !== undefined ? { isActive: optionalBoolean(body, "isActive") } : {}),
    ...(body.sortOrder !== undefined ? { sortOrder: optionalInteger(body, "sortOrder") } : {}),
  });
});

import { Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma.js";

function amount(value: Prisma.Decimal | number | null | undefined): number {
  return value === null || value === undefined ? 0 : Number(value);
}

function signatureId(name: string): string {
  if (name === "Continental Bowl") return "continental";
  if (name === "Burrito Bowl") return "mexican";
  if (name === "Kimchi Rice") return "kimchi";
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

const categoryInclude = {
  items: { orderBy: [{ sortOrder: "asc" as const }, { name: "asc" as const }] },
};

export async function getAdminMenuCatalog() {
  const [categories, deliveryAreas] = await Promise.all([
    prisma.menuCategory.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], include: categoryInclude }),
    prisma.menuDeliveryArea.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }),
  ]);

  return {
    categories: categories.map((category) => ({
      id: category.id,
      code: category.code,
      name: category.name,
      subtitle: category.subtitle,
      note: category.note,
      pricingMode: category.pricingMode,
      selectionMode: category.selectionMode,
      pricePerScoop: category.pricePerScoop === null ? null : amount(category.pricePerScoop),
      maxSelections: category.maxSelections,
      isActive: category.isActive,
      sortOrder: category.sortOrder,
      items: category.items.map((item) => ({
        id: item.id,
        name: item.name,
        price: item.price === null ? null : amount(item.price),
        tagline: item.tagline,
        description: item.description,
        tag: item.tag,
        tagColor: item.tagColor,
        accentColor: item.accentColor,
        imageUrl: item.imageUrl,
        isActive: item.isActive,
        isOrderable: item.isActive && (category.pricingMode === "CATEGORY_SCOOP" ? category.pricePerScoop !== null : item.price !== null),
        sortOrder: item.sortOrder,
      })),
    })),
    deliveryAreas: deliveryAreas.map((area) => ({
      id: area.id,
      name: area.name,
      deliveryCharge: amount(area.deliveryCharge),
      isActive: area.isActive,
      sortOrder: area.sortOrder,
    })),
  };
}

/** Shared live catalogue read by the main site, Quick Order, and NC entry. */
export async function getPublicMenuCatalog() {
  const admin = await getAdminMenuCatalog();
  const signature = admin.categories.find((category) => category.code === "signature");

  return {
    categories: admin.categories
      .filter((category) => category.isActive && category.code !== "signature" && category.items.some((item) => item.isActive && (category.pricingMode === "CATEGORY_SCOOP" ? category.pricePerScoop !== null : item.price !== null)))
      .map((category) => ({
        id: category.code,
        name: category.name,
        subtitle: category.subtitle,
        note: category.note,
        pricePerScoop: category.pricePerScoop ?? 0,
        pricingMode: category.pricingMode,
        selectionMode: category.selectionMode,
        maxSelections: category.maxSelections,
        items: category.items.filter((item) => item.isActive && (category.pricingMode === "CATEGORY_SCOOP" ? category.pricePerScoop !== null : item.price !== null)).map((item) => item.name),
        itemPrices: Object.fromEntries(
          category.items
            .filter((item) => item.isActive && item.price !== null)
            .map((item) => [item.name, item.price as number]),
        ),
        itemImages: Object.fromEntries(
          category.items
            .filter((item) => item.isActive && item.imageUrl)
            .map((item) => [item.name, item.imageUrl as string]),
        ),
      })),
    signatureBowls: (signature?.isActive ? signature.items.filter((item) => item.isActive && item.price !== null) : []).map((item) => ({
      id: signatureId(item.name),
      name: item.name,
      tagline: item.tagline ?? "",
      description: item.description ?? "",
      price: item.price ?? 0,
      tag: item.tag ?? "",
      tagColor: item.tagColor ?? "#1F3D2B",
      accentColor: item.accentColor ?? "#1F3D2B",
    })),
    deliveryAreas: admin.deliveryAreas
      .filter((area) => area.isActive)
      .map((area) => ({ name: area.name, deliveryCharge: area.deliveryCharge })),
  };
}

export async function createMenuCategory(data: Prisma.MenuCategoryUncheckedCreateInput) {
  return prisma.menuCategory.create({ data });
}

export async function updateMenuCategory(id: string, data: Prisma.MenuCategoryUpdateInput) {
  return prisma.menuCategory.update({ where: { id }, data });
}

export async function createMenuItem(categoryId: string, data: Omit<Prisma.MenuItemUncheckedCreateInput, "categoryId">) {
  return prisma.menuItem.create({ data: { ...data, categoryId } });
}

export async function updateMenuItem(id: string, data: Prisma.MenuItemUpdateInput) {
  return prisma.menuItem.update({ where: { id }, data });
}

export async function createMenuDeliveryArea(data: Prisma.MenuDeliveryAreaCreateInput) {
  return prisma.menuDeliveryArea.create({ data });
}

export async function updateMenuDeliveryArea(id: string, data: Prisma.MenuDeliveryAreaUpdateInput) {
  return prisma.menuDeliveryArea.update({ where: { id }, data });
}

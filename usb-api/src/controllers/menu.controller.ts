import type { RequestHandler } from "express";
import { getPublicMenuCatalog } from "../services/menu.service.js";

export const getMenu: RequestHandler = async (_req, res) => {
  try {
    const catalogue = await getPublicMenuCatalog();
    res.setHeader("Cache-Control", "no-store");
    res.status(200).json(catalogue);
  } catch (error) {
    console.error("Public menu could not be loaded", {
      name: (error as { name?: string })?.name,
      code: (error as { code?: string })?.code,
    });
    res.status(503).json({ error: "The current menu is temporarily unavailable. Please try again." });
  }
};

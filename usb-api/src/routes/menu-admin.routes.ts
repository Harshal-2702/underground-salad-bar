import { Router } from "express";
import { requireAdmin } from "../middleware/requireAdmin.js";
import {
  getAdminMenu,
  patchMenuCategory,
  patchMenuDeliveryArea,
  patchMenuItem,
  postMenuCategory,
  postMenuDeliveryArea,
  postMenuItem,
} from "../controllers/menu-admin.controller.js";

const menuAdminRouter = Router();
menuAdminRouter.use(requireAdmin);

menuAdminRouter.get("/", getAdminMenu);
menuAdminRouter.post("/categories", postMenuCategory);
menuAdminRouter.patch("/categories/:id", patchMenuCategory);
menuAdminRouter.post("/categories/:categoryId/items", postMenuItem);
menuAdminRouter.patch("/items/:id", patchMenuItem);
menuAdminRouter.post("/delivery-areas", postMenuDeliveryArea);
menuAdminRouter.patch("/delivery-areas/:id", patchMenuDeliveryArea);

export default menuAdminRouter;

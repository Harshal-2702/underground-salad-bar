-- Central, editable customer menu. Inventory Ingredients remain a separate stock master.
BEGIN;

CREATE TYPE "MenuPricingMode" AS ENUM ('CATEGORY_SCOOP', 'ITEM_SCOOP', 'FIXED_ITEM');
CREATE TYPE "MenuSelectionMode" AS ENUM ('STANDARD', 'VEGETABLE_MIX', 'HALF_SCOOP_PAIR', 'FIXED_ITEM');

CREATE TABLE "MenuCategory" (
  "id" TEXT NOT NULL,
  "code" VARCHAR(40) NOT NULL,
  "name" VARCHAR(100) NOT NULL,
  "subtitle" VARCHAR(180) NOT NULL DEFAULT '',
  "note" VARCHAR(255),
  "pricingMode" "MenuPricingMode" NOT NULL DEFAULT 'CATEGORY_SCOOP',
  "selectionMode" "MenuSelectionMode" NOT NULL DEFAULT 'STANDARD',
  "pricePerScoop" DECIMAL(10,2),
  "maxSelections" INTEGER,
  "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "MenuCategory_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "MenuItem" (
  "id" TEXT NOT NULL,
  "categoryId" TEXT NOT NULL,
  "name" VARCHAR(120) NOT NULL,
  "price" DECIMAL(10,2),
  "tagline" VARCHAR(180),
  "description" TEXT,
  "tag" VARCHAR(60),
  "tagColor" VARCHAR(20),
  "accentColor" VARCHAR(20),
  "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "MenuItem_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "MenuItem_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "MenuCategory"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "MenuDeliveryArea" (
  "id" TEXT NOT NULL,
  "name" VARCHAR(100) NOT NULL,
  "deliveryCharge" DECIMAL(10,2) NOT NULL,
  "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "MenuDeliveryArea_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "MenuCategory_code_key" ON "MenuCategory"("code");
CREATE INDEX "MenuCategory_isActive_sortOrder_idx" ON "MenuCategory"("isActive", "sortOrder");
CREATE UNIQUE INDEX "MenuItem_categoryId_name_key" ON "MenuItem"("categoryId", "name");
CREATE INDEX "MenuItem_categoryId_isActive_sortOrder_idx" ON "MenuItem"("categoryId", "isActive", "sortOrder");
CREATE UNIQUE INDEX "MenuDeliveryArea_name_key" ON "MenuDeliveryArea"("name");
CREATE INDEX "MenuDeliveryArea_isActive_sortOrder_idx" ON "MenuDeliveryArea"("isActive", "sortOrder");

-- Seed the confirmed final customer menu. Every item has its own scoop price.
INSERT INTO "MenuCategory"
  ("id","code","name","subtitle","note","pricingMode","selectionMode","pricePerScoop","maxSelections","sortOrder","updatedAt")
VALUES
  ('menu-cat-base','base','Base','Your foundation',NULL,'ITEM_SCOOP','STANDARD',NULL,NULL,10,CURRENT_TIMESTAMP),
  ('menu-cat-protein','protein','Protein','Choose your protein',NULL,'ITEM_SCOOP','STANDARD',NULL,NULL,20,CURRENT_TIMESTAMP);

INSERT INTO "MenuItem" ("id","categoryId","name","price","sortOrder","updatedAt") VALUES
  ('menu-item-base-rice','menu-cat-base','Rice',35,10,CURRENT_TIMESTAMP),
  ('menu-item-base-brown-rice','menu-cat-base','Brown Rice',45,20,CURRENT_TIMESTAMP),
  ('menu-item-base-lettuce','menu-cat-base','Lettuce',50,30,CURRENT_TIMESTAMP),
  ('menu-item-base-wrap','menu-cat-base','Wrap',35,40,CURRENT_TIMESTAMP),
  ('menu-item-base-sub','menu-cat-base','Sub',40,50,CURRENT_TIMESTAMP),
  ('menu-item-base-pasta','menu-cat-base','Pasta',80,60,CURRENT_TIMESTAMP),
  ('menu-item-base-quinoa','menu-cat-base','Quinoa',80,70,CURRENT_TIMESTAMP),
  ('menu-item-base-hummus','menu-cat-base','Hummus',100,80,CURRENT_TIMESTAMP),
  ('menu-item-base-mashed-potato','menu-cat-base','Mashed Potato',100,90,CURRENT_TIMESTAMP),
  ('menu-item-protein-garlic-roast-chicken','menu-cat-protein','Garlic Roast Chicken',40,10,CURRENT_TIMESTAMP),
  ('menu-item-protein-chipotle-chicken','menu-cat-protein','Chipotle Chicken',55,20,CURRENT_TIMESTAMP),
  ('menu-item-protein-garlic-roast-paneer','menu-cat-protein','Garlic Roast Paneer',40,30,CURRENT_TIMESTAMP),
  ('menu-item-protein-chipotle-paneer','menu-cat-protein','Chipotle Paneer',55,40,CURRENT_TIMESTAMP);

INSERT INTO "MenuDeliveryArea" ("id","name","deliveryCharge","sortOrder","updatedAt") VALUES
  ('menu-area-shivajinagar','Shivajinagar',0,10,CURRENT_TIMESTAMP),
  ('menu-area-aundh','Aundh',0,20,CURRENT_TIMESTAMP),
  ('menu-area-baner','Baner',0,30,CURRENT_TIMESTAMP),
  ('menu-area-balewadi','Balewadi',0,40,CURRENT_TIMESTAMP),
  ('menu-area-pashan','Pashan',0,50,CURRENT_TIMESTAMP),
  ('menu-area-pimple-saudagar','Pimple Saudagar',0,60,CURRENT_TIMESTAMP),
  ('menu-area-pimple-nilakh','Pimple Nilakh',0,70,CURRENT_TIMESTAMP),
  ('menu-area-bopodi','Bopodi',0,80,CURRENT_TIMESTAMP),
  ('menu-area-pune-university','Pune University',0,90,CURRENT_TIMESTAMP),
  ('menu-area-camp','Camp',50,100,CURRENT_TIMESTAMP),
  ('menu-area-sus-road','Sus Road',50,110,CURRENT_TIMESTAMP),
  ('menu-area-wakad','Wakad',50,120,CURRENT_TIMESTAMP),
  ('menu-area-khadki','Khadki',50,130,CURRENT_TIMESTAMP),
  ('menu-area-wakdewadi','Wakdewadi',50,140,CURRENT_TIMESTAMP),
  ('menu-area-other','Other',60,150,CURRENT_TIMESTAMP);

-- These tables are accessed only by the trusted Kitchen API, not browser Supabase roles.
ALTER TABLE "MenuCategory" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "MenuItem" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "MenuDeliveryArea" ENABLE ROW LEVEL SECURITY;

COMMIT;

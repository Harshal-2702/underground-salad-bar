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

-- Preserve the exact live catalogue and price rules that customers currently see.
INSERT INTO "MenuCategory"
  ("id","code","name","subtitle","note","pricingMode","selectionMode","pricePerScoop","maxSelections","sortOrder","updatedAt")
VALUES
  ('menu-cat-base','base','Base','Your foundation',NULL,'CATEGORY_SCOOP','STANDARD',40,NULL,10,CURRENT_TIMESTAMP),
  ('menu-cat-protein','protein','Protein','Fresh-grilled daily',NULL,'CATEGORY_SCOOP','STANDARD',59,NULL,20,CURRENT_TIMESTAMP),
  ('menu-cat-veggies','veggies','Veggies','Pick as many as you like','Unlimited variety per scoop','CATEGORY_SCOOP','VEGETABLE_MIX',40,NULL,30,CURRENT_TIMESTAMP),
  ('menu-cat-beans','beans','Beans','Extra protein & fibre',NULL,'CATEGORY_SCOOP','HALF_SCOOP_PAIR',30,2,40,CURRENT_TIMESTAMP),
  ('menu-cat-dressing','dressing','Dressing','The magic touch',NULL,'CATEGORY_SCOOP','STANDARD',50,NULL,50,CURRENT_TIMESTAMP),
  ('menu-cat-signature','signature','Signature Bowls','Chef-curated favourites',NULL,'FIXED_ITEM','FIXED_ITEM',NULL,NULL,60,CURRENT_TIMESTAMP);

INSERT INTO "MenuItem" ("id","categoryId","name","sortOrder","updatedAt") VALUES
  ('menu-item-base-rice','menu-cat-base','Rice',10,CURRENT_TIMESTAMP),
  ('menu-item-base-wrap','menu-cat-base','Wrap',20,CURRENT_TIMESTAMP),
  ('menu-item-protein-chicken','menu-cat-protein','Chicken',10,CURRENT_TIMESTAMP),
  ('menu-item-protein-paneer','menu-cat-protein','Paneer',20,CURRENT_TIMESTAMP),
  ('menu-item-protein-soya-chunks','menu-cat-protein','Soya Chunks',30,CURRENT_TIMESTAMP),
  ('menu-item-veggies-carrot','menu-cat-veggies','Carrot',10,CURRENT_TIMESTAMP),
  ('menu-item-veggies-beetroot','menu-cat-veggies','Beetroot',20,CURRENT_TIMESTAMP),
  ('menu-item-veggies-baby-potato','menu-cat-veggies','Baby Potato',30,CURRENT_TIMESTAMP),
  ('menu-item-veggies-broccoli','menu-cat-veggies','Broccoli',40,CURRENT_TIMESTAMP),
  ('menu-item-veggies-bell-pepper','menu-cat-veggies','Bell Pepper',50,CURRENT_TIMESTAMP),
  ('menu-item-veggies-lettuce','menu-cat-veggies','Lettuce',60,CURRENT_TIMESTAMP),
  ('menu-item-veggies-onion','menu-cat-veggies','Onion',70,CURRENT_TIMESTAMP),
  ('menu-item-veggies-corn','menu-cat-veggies','Corn',80,CURRENT_TIMESTAMP),
  ('menu-item-beans-chickpeas','menu-cat-beans','Chickpeas',10,CURRENT_TIMESTAMP),
  ('menu-item-beans-kidney-beans','menu-cat-beans','Kidney Beans',20,CURRENT_TIMESTAMP),
  ('menu-item-dressing-makhni','menu-cat-dressing','Makhni',10,CURRENT_TIMESTAMP),
  ('menu-item-dressing-spinach','menu-cat-dressing','Spinach',20,CURRENT_TIMESTAMP),
  ('menu-item-dressing-hung-curd-garlic','menu-cat-dressing','Hung Curd Garlic',30,CURRENT_TIMESTAMP),
  ('menu-item-dressing-pesto','menu-cat-dressing','Pesto',40,CURRENT_TIMESTAMP),
  ('menu-item-dressing-paprika','menu-cat-dressing','Paprika',50,CURRENT_TIMESTAMP),
  ('menu-item-dressing-chipotle','menu-cat-dressing','Chipotle',60,CURRENT_TIMESTAMP);

INSERT INTO "MenuItem"
  ("id","categoryId","name","price","tagline","description","tag","tagColor","accentColor","sortOrder","updatedAt")
VALUES
  ('menu-item-signature-continental','menu-cat-signature','Continental Bowl',289,
   'Light. Fresh. Balanced.',
   'Continental protein bowl featuring cilantro rice, herb-grilled chicken / paneer, and exotic sautéed vegetables, served with your choice of one signature sauce — Wild mushroom sauce, Smoky BBQ, or Korean chilli sauce (additional sauces available as optional add-ons).',
   'Best Seller','#1F3D2B','#1F3D2B',10,CURRENT_TIMESTAMP),
  ('menu-item-signature-burrito','menu-cat-signature','Burrito Bowl',339,
   'Bold. Smoky. Satisfying.',
   'A loaded Mexican burrito bowl with cilantro lime rice, black beans, grilled chicken / paneer, bell peppers, guacamole, sour cream, corn salsa, pico de gallo, jalapeños, olives, cheese, and crunchy nachos for the perfect balance of fresh and bold flavors.',
   'Fan Favourite','#B36235','#B36235',20,CURRENT_TIMESTAMP),
  ('menu-item-signature-kimchi','menu-cat-signature','Kimchi Rice',279,
   'Spicy. Fermented. Alive.',
   'A hearty Korean rice bowl with juicy gochujang chicken / Paneer, fermented kimchi, crisp vegetables, and steamed rice, all mixed together for bold, authentic flavors & top up with runny sunny side up.',
   'New','#E98A15','#E98A15',30,CURRENT_TIMESTAMP);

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

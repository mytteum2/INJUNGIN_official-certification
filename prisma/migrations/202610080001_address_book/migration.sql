ALTER TABLE "Address"
ADD COLUMN "deliveryRequest" TEXT NOT NULL DEFAULT '',
ADD COLUMN "isDefault" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

WITH ranked_addresses AS (
  SELECT "id", ROW_NUMBER() OVER (PARTITION BY "userId" ORDER BY "id") AS position
  FROM "Address"
)
UPDATE "Address"
SET "isDefault" = true
WHERE "id" IN (SELECT "id" FROM ranked_addresses WHERE position = 1);

CREATE INDEX "Address_userId_isDefault_idx" ON "Address"("userId", "isDefault");
CREATE UNIQUE INDEX "Address_one_default_per_user_idx" ON "Address"("userId") WHERE "isDefault" = true;

ALTER TABLE "Order"
ADD COLUMN "deliveryRequest" TEXT NOT NULL DEFAULT '';

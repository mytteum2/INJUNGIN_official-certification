CREATE TABLE "AccountingShippingPolicy" (
    "id" TEXT NOT NULL,
    "baseFee" INTEGER NOT NULL DEFAULT 3500,
    "freeThreshold" INTEGER NOT NULL DEFAULT 50000,
    "jejuSurcharge" INTEGER NOT NULL DEFAULT 0,
    "remoteSurcharge" INTEGER NOT NULL DEFAULT 0,
    "returnFee" INTEGER NOT NULL DEFAULT 0,
    "exchangeFee" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "AccountingShippingPolicy_pkey" PRIMARY KEY ("id")
);

INSERT INTO "AccountingShippingPolicy" ("id", "baseFee", "freeThreshold", "updatedAt")
VALUES ('default', 3500, 50000, CURRENT_TIMESTAMP);

ALTER TABLE "Order"
ADD COLUMN "freeShippingThresholdSnapshot" INTEGER NOT NULL DEFAULT 50000;

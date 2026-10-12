CREATE TYPE "AccountingSettlementStatus" AS ENUM ('EXPECTED', 'SETTLED', 'MISMATCH');
CREATE TYPE "AccountingExpenseKind" AS ENUM ('FIXED', 'VARIABLE');
CREATE TYPE "AccountingExpenseCategory" AS ENUM (
    'ADVERTISING',
    'LABOR',
    'RENT',
    'SERVER',
    'SOFTWARE',
    'PACKAGING',
    'LOGISTICS',
    'PHOTOGRAPHY',
    'DESIGN',
    'OUTSOURCING',
    'OTHER'
);

ALTER TABLE "Product"
    ADD COLUMN "purchaseCost" INTEGER,
    ADD COLUMN "manufacturingCost" INTEGER,
    ADD COLUMN "packagingCost" INTEGER,
    ADD COLUMN "additionalCost" INTEGER,
    ADD COLUMN "costEffectiveAt" TIMESTAMP(3);

ALTER TABLE "Variant"
    ADD COLUMN "purchaseCost" INTEGER,
    ADD COLUMN "manufacturingCost" INTEGER,
    ADD COLUMN "packagingCost" INTEGER,
    ADD COLUMN "additionalCost" INTEGER,
    ADD COLUMN "costEffectiveAt" TIMESTAMP(3);

ALTER TABLE "Order"
    ADD COLUMN "discountAmount" INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN "couponAmount" INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN "pointUsed" INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN "costSnapshotComplete" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "OrderItem"
    ADD COLUMN "purchaseCostSnapshot" INTEGER,
    ADD COLUMN "manufacturingCostSnapshot" INTEGER,
    ADD COLUMN "packagingCostSnapshot" INTEGER,
    ADD COLUMN "additionalCostSnapshot" INTEGER,
    ADD COLUMN "costEffectiveAtSnapshot" TIMESTAMP(3),
    ADD COLUMN "categoryNameSnapshot" TEXT;

ALTER TABLE "Payment"
    ADD COLUMN "estimatedFee" INTEGER,
    ADD COLUMN "actualFee" INTEGER,
    ADD COLUMN "estimatedSettlementAmount" INTEGER,
    ADD COLUMN "actualSettlementAmount" INTEGER,
    ADD COLUMN "settledAt" TIMESTAMP(3),
    ADD COLUMN "settlementStatus" "AccountingSettlementStatus" NOT NULL DEFAULT 'EXPECTED';

CREATE TABLE "OrderAccounting" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "actualShippingCost" INTEGER,
    "jejuShippingCost" INTEGER NOT NULL DEFAULT 0,
    "remoteShippingCost" INTEGER NOT NULL DEFAULT 0,
    "returnShippingCost" INTEGER NOT NULL DEFAULT 0,
    "exchangeShippingCost" INTEGER NOT NULL DEFAULT 0,
    "platformFee" INTEGER NOT NULL DEFAULT 0,
    "otherVariableCost" INTEGER NOT NULL DEFAULT 0,
    "refundedAmount" INTEGER NOT NULL DEFAULT 0,
    "refundCostReturned" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "OrderAccounting_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AccountingExpense" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" "AccountingExpenseCategory" NOT NULL,
    "kind" "AccountingExpenseKind" NOT NULL,
    "amount" INTEGER NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "recurring" BOOLEAN NOT NULL DEFAULT false,
    "memo" TEXT NOT NULL DEFAULT '',
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AccountingExpense_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AccountingAuditLog" (
    "id" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "field" TEXT NOT NULL,
    "oldValue" INTEGER,
    "newValue" INTEGER,
    "reason" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AccountingAuditLog_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PaymentFeeRule" (
    "id" TEXT NOT NULL,
    "method" TEXT NOT NULL,
    "rateBasisPoints" INTEGER NOT NULL,
    "fixedFee" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PaymentFeeRule_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "OrderAccounting_orderId_key" ON "OrderAccounting"("orderId");
CREATE INDEX "AccountingExpense_occurredAt_category_idx" ON "AccountingExpense"("occurredAt", "category");
CREATE INDEX "AccountingAuditLog_entityType_entityId_createdAt_idx" ON "AccountingAuditLog"("entityType", "entityId", "createdAt");
CREATE UNIQUE INDEX "PaymentFeeRule_method_key" ON "PaymentFeeRule"("method");
CREATE INDEX "Order_createdAt_status_idx" ON "Order"("createdAt", "status");
CREATE INDEX "OrderItem_variantId_orderId_idx" ON "OrderItem"("variantId", "orderId");

ALTER TABLE "OrderAccounting"
    ADD CONSTRAINT "OrderAccounting_orderId_fkey"
    FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AccountingExpense"
    ADD CONSTRAINT "AccountingExpense_createdById_fkey"
    FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AccountingAuditLog"
    ADD CONSTRAINT "AccountingAuditLog_actorId_fkey"
    FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

INSERT INTO "PaymentFeeRule" ("id", "method", "rateBasisPoints", "fixedFee", "updatedAt")
VALUES ('fee-rule-default', 'DEFAULT', 280, 0, CURRENT_TIMESTAMP);

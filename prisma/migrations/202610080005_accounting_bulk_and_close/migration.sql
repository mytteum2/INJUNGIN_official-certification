CREATE TYPE "AccountingPeriodStatus" AS ENUM ('EXPECTED', 'IN_PROGRESS', 'CLOSED');

CREATE TABLE "AccountingBulkChange" (
    "id" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PREVIEW',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "appliedAt" TIMESTAMP(3),
    "revertedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AccountingBulkChange_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AccountingPeriodClose" (
    "id" TEXT NOT NULL,
    "month" TEXT NOT NULL,
    "status" "AccountingPeriodStatus" NOT NULL DEFAULT 'EXPECTED',
    "snapshot" JSONB,
    "closedById" TEXT,
    "closedAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "AccountingPeriodClose_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AccountingPeriodClose_month_key" ON "AccountingPeriodClose"("month");
CREATE INDEX "AccountingBulkChange_createdAt_idx" ON "AccountingBulkChange"("createdAt");
CREATE INDEX "AccountingBulkChange_actorId_createdAt_idx" ON "AccountingBulkChange"("actorId", "createdAt");

ALTER TABLE "AccountingBulkChange"
ADD CONSTRAINT "AccountingBulkChange_actorId_fkey"
FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "AccountingPeriodClose"
ADD CONSTRAINT "AccountingPeriodClose_closedById_fkey"
FOREIGN KEY ("closedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

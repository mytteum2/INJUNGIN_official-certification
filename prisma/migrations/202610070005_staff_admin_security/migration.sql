ALTER TYPE "Role" ADD VALUE 'STAFF';

CREATE TYPE "AdminProductChangeKind" AS ENUM ('CATEGORY', 'PRODUCT', 'VARIANT', 'DELETE_PRODUCT');
CREATE TYPE "AdminProductChangeStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

CREATE TABLE "AdminAllowedIp" (
    "id" TEXT NOT NULL,
    "ip" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdById" TEXT NOT NULL,
    CONSTRAINT "AdminAllowedIp_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "AdminAllowedIp_ip_key" ON "AdminAllowedIp"("ip");
ALTER TABLE "AdminAllowedIp"
    ADD CONSTRAINT "AdminAllowedIp_createdById_fkey"
    FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "AdminProductChange" (
    "id" TEXT NOT NULL,
    "kind" "AdminProductChangeKind" NOT NULL,
    "payload" JSONB NOT NULL,
    "status" "AdminProductChangeStatus" NOT NULL DEFAULT 'PENDING',
    "requestedById" TEXT NOT NULL,
    "reviewedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedAt" TIMESTAMP(3),
    CONSTRAINT "AdminProductChange_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "AdminProductChange_status_createdAt_idx" ON "AdminProductChange"("status", "createdAt");
CREATE INDEX "AdminProductChange_requestedById_createdAt_idx" ON "AdminProductChange"("requestedById", "createdAt");
ALTER TABLE "AdminProductChange"
    ADD CONSTRAINT "AdminProductChange_requestedById_fkey"
    FOREIGN KEY ("requestedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AdminProductChange"
    ADD CONSTRAINT "AdminProductChange_reviewedById_fkey"
    FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TYPE "VerificationPurpose" ADD VALUE 'ADMIN_LOGIN';

ALTER TABLE "User"
ADD COLUMN "adminLoginOtpSkip" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "AdminLoginHistory" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "ip" TEXT,
    "userAgent" TEXT NOT NULL,
    "environment" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AdminLoginHistory_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "AdminLoginHistory_createdAt_idx" ON "AdminLoginHistory"("createdAt");
CREATE INDEX "AdminLoginHistory_userId_createdAt_idx" ON "AdminLoginHistory"("userId", "createdAt");

ALTER TABLE "AdminLoginHistory"
ADD CONSTRAINT "AdminLoginHistory_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

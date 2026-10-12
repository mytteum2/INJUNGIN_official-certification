-- Additive account fields keep existing users and administrator accounts intact.
ALTER TABLE "User" ALTER COLUMN "email" DROP NOT NULL;
ALTER TABLE "User" ADD COLUMN "phone" TEXT,
ADD COLUMN "accountId" TEXT,
ADD COLUMN "emailVerifiedAt" TIMESTAMP(3),
ADD COLUMN "phoneVerifiedAt" TIMESTAMP(3),
ADD COLUMN "termsAcceptedAt" TIMESTAMP(3),
ADD COLUMN "privacyAcceptedAt" TIMESTAMP(3),
ADD COLUMN "age14AttestedAt" TIMESTAMP(3),
ADD COLUMN "marketingConsent" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "emailConsent" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "smsConsent" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "pushConsent" BOOLEAN NOT NULL DEFAULT false;

CREATE UNIQUE INDEX "User_phone_key" ON "User"("phone");
CREATE UNIQUE INDEX "User_accountId_key" ON "User"("accountId");

CREATE TYPE "VerificationPurpose" AS ENUM ('SIGNUP', 'ACCOUNT_RECOVERY', 'PASSWORD_RESET');
CREATE TABLE "VerificationCode" (
    "id" TEXT NOT NULL,
    "contactHash" TEXT NOT NULL,
    "purpose" "VerificationPurpose" NOT NULL,
    "codeHash" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "VerificationCode_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "VerificationCode_contactHash_purpose_createdAt_idx"
    ON "VerificationCode"("contactHash", "purpose", "createdAt");
CREATE INDEX "VerificationCode_expiresAt_idx" ON "VerificationCode"("expiresAt");

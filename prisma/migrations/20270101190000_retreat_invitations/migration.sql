BEGIN;

-- Backfill existing rows and support inserts from the previous app during rollout.
ALTER TABLE "RetreatRegistration"
    ADD COLUMN "id" TEXT NOT NULL DEFAULT gen_random_uuid()::text,
    ADD COLUMN "guestEmail" TEXT;

ALTER TABLE "RetreatRegistration"
    DROP CONSTRAINT "RetreatRegistration_pkey",
    ALTER COLUMN "userId" DROP NOT NULL,
    ADD CONSTRAINT "RetreatRegistration_pkey" PRIMARY KEY ("id"),
    ADD CONSTRAINT "RetreatRegistration_identity_check"
        CHECK (num_nonnulls("userId", "guestEmail") = 1);

CREATE UNIQUE INDEX "RetreatRegistration_retreatKey_userId_key" ON "RetreatRegistration"("retreatKey", "userId");
CREATE UNIQUE INDEX "RetreatRegistration_retreatKey_guestEmail_key" ON "RetreatRegistration"("retreatKey", "guestEmail");
CREATE INDEX "RetreatRegistration_guestEmail_idx" ON "RetreatRegistration"("guestEmail");

CREATE TABLE "RetreatGuestCode" (
    "retreatKey" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "RetreatGuestCode_pkey" PRIMARY KEY ("retreatKey", "email")
);
CREATE INDEX "RetreatGuestCode_expiresAt_idx" ON "RetreatGuestCode"("expiresAt");

COMMIT;

CREATE TABLE "RetreatRegistration" (
    "retreatKey" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "registeredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RetreatRegistration_pkey" PRIMARY KEY ("retreatKey", "userId")
);

CREATE INDEX "RetreatRegistration_userId_idx" ON "RetreatRegistration"("userId");

ALTER TABLE "RetreatRegistration" ADD CONSTRAINT "RetreatRegistration_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

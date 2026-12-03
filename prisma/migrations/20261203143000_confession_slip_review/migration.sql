ALTER TABLE "StudentSlip"
ADD COLUMN "reviewedAt" TIMESTAMP(3),
ADD COLUMN "reviewedBy" TEXT;

ALTER TABLE "StudentSlip"
ADD CONSTRAINT "StudentSlip_reviewedBy_fkey"
FOREIGN KEY ("reviewedBy") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Existing staff-recorded slips were already accepted. Leave self-uploads pending.
UPDATE "StudentSlip"
SET "reviewedAt" = "createdAt", "reviewedBy" = "uploadedBy"
WHERE "type" = 'CONFESSION' AND "uploadedBy" IS DISTINCT FROM "studentId";

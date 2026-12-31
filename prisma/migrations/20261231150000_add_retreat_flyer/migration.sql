ALTER TABLE "Retreat"
    ADD COLUMN "flyerPhoto" BYTEA,
    ADD COLUMN "flyerContentType" TEXT,
    ADD COLUMN "flyerUpdatedAt" TIMESTAMP(3);

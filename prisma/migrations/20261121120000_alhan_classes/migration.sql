-- CreateEnum
CREATE TYPE "AlhanAuthority" AS ENUM ('SERVANT', 'LEADER');

-- CreateTable
CREATE TABLE "AlhanClass" (
    "id" TEXT NOT NULL,
    "sundaySchoolYearId" TEXT NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "description" TEXT,
    "status" "SundaySchoolRecordStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdById" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "AlhanClass_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AlhanEnrollment" (
    "id" TEXT NOT NULL,
    "classId" TEXT NOT NULL,
    "childId" TEXT NOT NULL,
    "sundaySchoolYearId" TEXT NOT NULL,
    "startedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" TIMESTAMPTZ(3),
    "addedById" TEXT,
    "endedById" TEXT,
    "endReason" TEXT,

    CONSTRAINT "AlhanEnrollment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AlhanServantAssignment" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "sundaySchoolYearId" TEXT NOT NULL,
    "classId" TEXT,
    "authority" "AlhanAuthority" NOT NULL,
    "assignedById" TEXT,
    "assignedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" TIMESTAMPTZ(3),
    "endedById" TEXT,
    "endReason" TEXT,

    CONSTRAINT "AlhanServantAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AlhanClass_sundaySchoolYearId_status_idx" ON "AlhanClass"("sundaySchoolYearId", "status");
-- CreateIndex
CREATE UNIQUE INDEX "AlhanClass_sundaySchoolYearId_name_key" ON "AlhanClass"("sundaySchoolYearId", "name");
-- CreateIndex
CREATE UNIQUE INDEX "AlhanClass_id_sundaySchoolYearId_key" ON "AlhanClass"("id", "sundaySchoolYearId");
-- CreateIndex
CREATE INDEX "AlhanEnrollment_classId_endedAt_idx" ON "AlhanEnrollment"("classId", "endedAt");
-- CreateIndex
CREATE INDEX "AlhanEnrollment_childId_endedAt_idx" ON "AlhanEnrollment"("childId", "endedAt");
-- CreateIndex
CREATE INDEX "AlhanEnrollment_addedById_idx" ON "AlhanEnrollment"("addedById");
-- CreateIndex
CREATE INDEX "AlhanEnrollment_endedById_idx" ON "AlhanEnrollment"("endedById");
-- CreateIndex
CREATE INDEX "AlhanServantAssignment_userId_endedAt_idx" ON "AlhanServantAssignment"("userId", "endedAt");
-- CreateIndex
CREATE INDEX "AlhanServantAssignment_classId_endedAt_idx" ON "AlhanServantAssignment"("classId", "endedAt");
-- CreateIndex
CREATE INDEX "AlhanServantAssignment_sundaySchoolYearId_endedAt_idx" ON "AlhanServantAssignment"("sundaySchoolYearId", "endedAt");
-- CreateIndex
CREATE INDEX "AlhanServantAssignment_assignedById_idx" ON "AlhanServantAssignment"("assignedById");
-- CreateIndex
CREATE INDEX "AlhanServantAssignment_endedById_idx" ON "AlhanServantAssignment"("endedById");
-- AddForeignKey
ALTER TABLE "AlhanClass" ADD CONSTRAINT "AlhanClass_sundaySchoolYearId_fkey" FOREIGN KEY ("sundaySchoolYearId") REFERENCES "SundaySchoolYear"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "AlhanEnrollment" ADD CONSTRAINT "AlhanEnrollment_classId_sundaySchoolYearId_fkey" FOREIGN KEY ("classId", "sundaySchoolYearId") REFERENCES "AlhanClass"("id", "sundaySchoolYearId") ON DELETE RESTRICT ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "AlhanEnrollment" ADD CONSTRAINT "AlhanEnrollment_childId_fkey" FOREIGN KEY ("childId") REFERENCES "SundaySchoolChild"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "AlhanEnrollment" ADD CONSTRAINT "AlhanEnrollment_sundaySchoolYearId_fkey" FOREIGN KEY ("sundaySchoolYearId") REFERENCES "SundaySchoolYear"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "AlhanEnrollment" ADD CONSTRAINT "AlhanEnrollment_addedById_fkey" FOREIGN KEY ("addedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "AlhanEnrollment" ADD CONSTRAINT "AlhanEnrollment_endedById_fkey" FOREIGN KEY ("endedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "AlhanServantAssignment" ADD CONSTRAINT "AlhanServantAssignment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "AlhanServantAssignment" ADD CONSTRAINT "AlhanServantAssignment_sundaySchoolYearId_fkey" FOREIGN KEY ("sundaySchoolYearId") REFERENCES "SundaySchoolYear"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "AlhanServantAssignment" ADD CONSTRAINT "AlhanServantAssignment_classId_sundaySchoolYearId_fkey" FOREIGN KEY ("classId", "sundaySchoolYearId") REFERENCES "AlhanClass"("id", "sundaySchoolYearId") ON DELETE RESTRICT ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "AlhanServantAssignment" ADD CONSTRAINT "AlhanServantAssignment_assignedById_fkey" FOREIGN KEY ("assignedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "AlhanServantAssignment" ADD CONSTRAINT "AlhanServantAssignment_endedById_fkey" FOREIGN KEY ("endedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- A child is in at most one Alhan group per Sunday School year.
CREATE UNIQUE INDEX "AlhanEnrollment_active_child_year_key"
  ON "AlhanEnrollment"("childId", "sundaySchoolYearId")
  WHERE "endedAt" IS NULL;

-- One active assignment per person per scope. COALESCE makes the program-wide
-- (NULL class) row participate, which a plain unique index would not.
CREATE UNIQUE INDEX "AlhanServantAssignment_active_scope_key"
  ON "AlhanServantAssignment"("userId", "sundaySchoolYearId", COALESCE("classId", ''))
  WHERE "endedAt" IS NULL;

-- Only a LEADER may hold the program-wide (no class) scope.
ALTER TABLE "AlhanServantAssignment"
  ADD CONSTRAINT "AlhanServantAssignment_program_scope_leader_check"
  CHECK ("classId" IS NOT NULL OR "authority" = 'LEADER');

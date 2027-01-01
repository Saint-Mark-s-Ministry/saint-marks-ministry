CREATE TABLE "MutedPushCategory" (
    "userId" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    CONSTRAINT "MutedPushCategory_pkey" PRIMARY KEY ("userId", "category"),
    CONSTRAINT "MutedPushCategory_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "PrepAttendanceNotice" (
    "lessonId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    CONSTRAINT "PrepAttendanceNotice_pkey" PRIMARY KEY ("lessonId", "userId"),
    CONSTRAINT "PrepAttendanceNotice_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES "Lesson"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "PrepAttendanceNotice_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "PrepAttendanceNotice_userId_idx" ON "PrepAttendanceNotice"("userId");

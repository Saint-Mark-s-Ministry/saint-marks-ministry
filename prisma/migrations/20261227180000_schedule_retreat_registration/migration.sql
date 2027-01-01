CREATE TABLE "Retreat" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "location" TEXT,
    "startsOn" DATE,
    "endsOn" DATE,
    "opensOn" DATE,
    "closesOn" DATE,
    CONSTRAINT "Retreat_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Retreat_schedule_check" CHECK (
        num_nonnulls("startsOn", "endsOn", "opensOn", "closesOn") = 0
        OR (
            num_nonnulls("startsOn", "endsOn", "opensOn", "closesOn") = 4
            AND "opensOn" <= "closesOn"
            AND "closesOn" <= "startsOn"
            AND "startsOn" <= "endsOn"
        )
    )
);

CREATE INDEX "Retreat_startsOn_idx" ON "Retreat"("startsOn");

-- Retain earlier signups without publishing an event with unconfirmed dates.
INSERT INTO "Retreat" ("id", "title")
SELECT DISTINCT "retreatKey", 'Servants Prep Retreat'
FROM "RetreatRegistration";

ALTER TABLE "RetreatRegistration" ADD CONSTRAINT "RetreatRegistration_retreatKey_fkey"
    FOREIGN KEY ("retreatKey") REFERENCES "Retreat"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

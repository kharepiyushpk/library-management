-- GiST indexes on uuid columns (for the exclusion constraints below) need btree_gist.
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- CreateEnum
CREATE TYPE "StudentStatus" AS ENUM ('ACTIVE', 'LEFT', 'BLOCKED');

-- CreateEnum
CREATE TYPE "IdProofType" AS ENUM ('AADHAAR', 'PAN', 'VOTER_ID', 'DRIVING_LICENCE', 'PASSPORT', 'COLLEGE_ID', 'OTHER');

-- CreateEnum
CREATE TYPE "BookingStatus" AS ENUM ('ACTIVE', 'ENDED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "BookingEndReason" AS ENUM ('SEAT_CHANGE', 'SWAP', 'LEFT', 'ENDED_EARLY', 'CANCELLED');

-- CreateTable
CREATE TABLE "students" (
    "id" UUID NOT NULL,
    "library_id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "admission_no" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "whatsapp" TEXT,
    "email" TEXT,
    "address" TEXT,
    "guardian_name" TEXT,
    "guardian_phone" TEXT,
    "exam_goal" TEXT,
    "date_of_birth" DATE,
    "id_proof_type" "IdProofType",
    "id_proof_last4" TEXT,
    "photo_key" TEXT,
    "id_proof_key" TEXT,
    "notes" TEXT,
    "status" "StudentStatus" NOT NULL DEFAULT 'ACTIVE',
    "joined_on" DATE NOT NULL,
    "created_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "students_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bookings" (
    "id" UUID NOT NULL,
    "library_id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "seat_id" UUID NOT NULL,
    "shift_id" UUID NOT NULL,
    "plan_id" UUID NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "start_minute" INTEGER NOT NULL,
    "end_minute" INTEGER NOT NULL,
    "status" "BookingStatus" NOT NULL DEFAULT 'ACTIVE',
    "ended_reason" "BookingEndReason",
    "previous_booking_id" UUID,
    "created_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    -- Generated: the booked days, both ends included.
    "period" daterange GENERATED ALWAYS AS (daterange("start_date", "end_date", '[]')) STORED,
    -- Generated: the shift's minutes of the day; a shift past midnight is two pieces, start = end is all day.
    "time_slots" int4multirange GENERATED ALWAYS AS (
        CASE
            WHEN "end_minute" = "start_minute" THEN int4multirange(int4range(0, 1440))
            WHEN "end_minute" > "start_minute" THEN int4multirange(int4range("start_minute", "end_minute"))
            ELSE int4multirange(int4range("start_minute", 1440), int4range(0, "end_minute"))
        END
    ) STORED,

    CONSTRAINT "bookings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "students_branch_id_idx" ON "students"("branch_id");

-- CreateIndex
CREATE UNIQUE INDEX "students_library_id_admission_no_key" ON "students"("library_id", "admission_no");

-- CreateIndex
CREATE UNIQUE INDEX "students_library_id_phone_key" ON "students"("library_id", "phone");

-- CreateIndex
CREATE INDEX "bookings_student_id_idx" ON "bookings"("student_id");

-- CreateIndex
CREATE INDEX "bookings_seat_id_idx" ON "bookings"("seat_id");

-- CreateIndex
CREATE INDEX "bookings_branch_id_start_date_end_date_idx" ON "bookings"("branch_id", "start_date", "end_date");

-- AddForeignKey
ALTER TABLE "students" ADD CONSTRAINT "students_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_seat_id_fkey" FOREIGN KEY ("seat_id") REFERENCES "seats"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_shift_id_fkey" FOREIGN KEY ("shift_id") REFERENCES "shifts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "plans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_previous_booking_id_fkey" FOREIGN KEY ("previous_booking_id") REFERENCES "bookings"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Sanity checks.
ALTER TABLE "bookings"
  ADD CONSTRAINT "bookings_dates_check" CHECK ("end_date" >= "start_date"),
  ADD CONSTRAINT "bookings_minutes_check" CHECK ("start_minute" BETWEEN 0 AND 1439 AND "end_minute" BETWEEN 0 AND 1439);

-- The clash rule, enforced by the database: no two ACTIVE bookings of the same seat, or of the same
-- student, may share a day AND a minute of the day. Deferrable so a seat swap can move both bookings
-- inside one transaction.
ALTER TABLE "bookings"
  ADD CONSTRAINT "bookings_no_seat_clash" EXCLUDE USING gist (
    "seat_id" WITH =, "period" WITH &&, "time_slots" WITH &&
  ) WHERE ("status" = 'ACTIVE') DEFERRABLE INITIALLY IMMEDIATE,
  ADD CONSTRAINT "bookings_no_student_clash" EXCLUDE USING gist (
    "student_id" WITH =, "period" WITH &&, "time_slots" WITH &&
  ) WHERE ("status" = 'ACTIVE') DEFERRABLE INITIALLY IMMEDIATE;

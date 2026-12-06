-- CreateEnum
CREATE TYPE "MessageChannel" AS ENUM ('WHATSAPP', 'SMS');

-- CreateEnum
CREATE TYPE "MessageLanguage" AS ENUM ('EN', 'HI');

-- CreateEnum
CREATE TYPE "MessageKind" AS ENUM ('FEE_DUE_SOON', 'FEE_DUE_TODAY', 'FEE_OVERDUE', 'PLAN_EXPIRY', 'WELCOME', 'RECEIPT', 'NOTICE');

-- CreateEnum
CREATE TYPE "MessageStatus" AS ENUM ('QUEUED', 'SENT', 'FAILED', 'SKIPPED');

-- CreateEnum
CREATE TYPE "AttendanceMethod" AS ENUM ('MANUAL', 'QR');

-- AlterTable
ALTER TABLE "students" ADD COLUMN     "messages_off" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "messaging_settings" (
    "library_id" UUID NOT NULL,
    "reminders_on" BOOLEAN NOT NULL DEFAULT true,
    "language" "MessageLanguage" NOT NULL DEFAULT 'EN',
    "send_hour" INTEGER NOT NULL DEFAULT 9,
    "fee_days_before" INTEGER[] DEFAULT ARRAY[3, 1, 0]::INTEGER[],
    "fee_days_after" INTEGER[] DEFAULT ARRAY[1, 3, 7]::INTEGER[],
    "expiry_days_before" INTEGER[] DEFAULT ARRAY[3, 1]::INTEGER[],
    "welcome_on" BOOLEAN NOT NULL DEFAULT true,
    "receipt_on" BOOLEAN NOT NULL DEFAULT true,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "messaging_settings_pkey" PRIMARY KEY ("library_id")
);

-- CreateTable
CREATE TABLE "messages" (
    "id" UUID NOT NULL,
    "library_id" UUID NOT NULL,
    "branch_id" UUID,
    "student_id" UUID,
    "kind" "MessageKind" NOT NULL,
    "channel" "MessageChannel" NOT NULL DEFAULT 'WHATSAPP',
    "language" "MessageLanguage" NOT NULL,
    "to" TEXT NOT NULL,
    "template" TEXT NOT NULL,
    "params" JSONB NOT NULL,
    "body" TEXT NOT NULL,
    "status" "MessageStatus" NOT NULL DEFAULT 'QUEUED',
    "dedupe_key" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "provider_message_id" TEXT,
    "error" TEXT,
    "sent_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sent_at" TIMESTAMP(3),

    CONSTRAINT "messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance" (
    "id" UUID NOT NULL,
    "library_id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "check_in_at" TIMESTAMP(3) NOT NULL,
    "check_out_at" TIMESTAMP(3),
    "auto_closed" BOOLEAN NOT NULL DEFAULT false,
    "method" "AttendanceMethod" NOT NULL DEFAULT 'MANUAL',
    "checked_in_by_id" UUID,
    "checked_out_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "attendance_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "messages_library_id_created_at_idx" ON "messages"("library_id", "created_at");

-- CreateIndex
CREATE INDEX "messages_status_created_at_idx" ON "messages"("status", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "messages_library_id_dedupe_key_key" ON "messages"("library_id", "dedupe_key");

-- CreateIndex
CREATE INDEX "attendance_branch_id_date_idx" ON "attendance"("branch_id", "date");

-- CreateIndex
CREATE INDEX "attendance_student_id_date_idx" ON "attendance"("student_id", "date");

-- AddForeignKey
ALTER TABLE "messaging_settings" ADD CONSTRAINT "messaging_settings_library_id_fkey" FOREIGN KEY ("library_id") REFERENCES "libraries"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "messages_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance" ADD CONSTRAINT "attendance_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- A student can be inside only once at a time: at most one open visit (no check-out yet).
-- (An exclusion constraint, like the booking clash rules; btree_gist is installed in Sprint 3.)
ALTER TABLE "attendance"
  ADD CONSTRAINT "attendance_one_open_visit" EXCLUDE USING gist ("student_id" WITH =) WHERE ("check_out_at" IS NULL);

ALTER TABLE "attendance"
  ADD CONSTRAINT "attendance_times_check" CHECK ("check_out_at" IS NULL OR "check_out_at" >= "check_in_at");

ALTER TABLE "messaging_settings"
  ADD CONSTRAINT "messaging_settings_hour_check" CHECK ("send_hour" BETWEEN 0 AND 23);

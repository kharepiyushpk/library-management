-- A booking shortened by a seat change, swap or early end (status ENDED) still holds its seat for
-- the days it kept, so the clash rule covers every booking that is not CANCELLED.
ALTER TABLE "bookings" DROP CONSTRAINT "bookings_no_seat_clash", DROP CONSTRAINT "bookings_no_student_clash";

ALTER TABLE "bookings"
  ADD CONSTRAINT "bookings_no_seat_clash" EXCLUDE USING gist (
    "seat_id" WITH =, "period" WITH &&, "time_slots" WITH &&
  ) WHERE ("status" <> 'CANCELLED') DEFERRABLE INITIALLY IMMEDIATE,
  ADD CONSTRAINT "bookings_no_student_clash" EXCLUDE USING gist (
    "student_id" WITH =, "period" WITH &&, "time_slots" WITH &&
  ) WHERE ("status" <> 'CANCELLED') DEFERRABLE INITIALLY IMMEDIATE;

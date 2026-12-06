-- Guards the database against values the API should never write.
ALTER TABLE "branches"
  ADD CONSTRAINT "branches_open_minute_check" CHECK ("open_minute" IS NULL OR "open_minute" BETWEEN 0 AND 1439),
  ADD CONSTRAINT "branches_close_minute_check" CHECK ("close_minute" IS NULL OR "close_minute" BETWEEN 0 AND 1439);

ALTER TABLE "floors"
  ADD CONSTRAINT "floors_rows_check" CHECK ("rows" BETWEEN 1 AND 50),
  ADD CONSTRAINT "floors_cols_check" CHECK ("cols" BETWEEN 1 AND 50);

ALTER TABLE "seats"
  ADD CONSTRAINT "seats_position_check" CHECK ("row" >= 0 AND "col" >= 0);

ALTER TABLE "shifts"
  ADD CONSTRAINT "shifts_start_minute_check" CHECK ("start_minute" BETWEEN 0 AND 1439),
  ADD CONSTRAINT "shifts_end_minute_check" CHECK ("end_minute" BETWEEN 0 AND 1439);

ALTER TABLE "plans"
  ADD CONSTRAINT "plans_duration_count_check" CHECK ("duration_count" >= 1),
  ADD CONSTRAINT "plans_money_check" CHECK (
    "price_paise" >= 0 AND "admission_fee_paise" >= 0 AND "security_deposit_paise" >= 0 AND "locker_fee_paise" >= 0
  );

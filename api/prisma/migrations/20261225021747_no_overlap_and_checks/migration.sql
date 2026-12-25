-- Enable btree_gist for combining integer equality (=) with tstzrange overlap (&&)
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- Prevent overlapping non-cancelled appointments for the same dentist (half-open [starts_at, ends_at))
ALTER TABLE "appointments"
  ADD CONSTRAINT "appointments_no_overlap"
  EXCLUDE USING gist (
    "dentist_id" WITH =,
    tstzrange("starts_at", "ends_at", '[)') WITH &&
  )
  WHERE ("status" <> 'CANCELLED');

-- Appointment integrity checks
ALTER TABLE "appointments"
  ADD CONSTRAINT "appointments_ends_after_starts"
  CHECK ("ends_at" > "starts_at");

ALTER TABLE "appointments"
  ADD CONSTRAINT "appointments_duration_positive"
  CHECK ("duration_minutes_snapshot" > 0);

ALTER TABLE "appointments"
  ADD CONSTRAINT "appointments_cancel_reason_required"
  CHECK (
    "status" <> 'CANCELLED'
    OR ("cancellation_reason" IS NOT NULL AND length(btrim("cancellation_reason")) > 0)
  );

-- Treatment integrity check
ALTER TABLE "treatments"
  ADD CONSTRAINT "treatments_duration_positive"
  CHECK ("duration_minutes" > 0);

-- Working hours integrity checks (same-day HH:mm scope)
ALTER TABLE "working_hours"
  ADD CONSTRAINT "working_hours_valid_weekday"
  CHECK ("weekday" >= 0 AND "weekday" <= 6);

ALTER TABLE "working_hours"
  ADD CONSTRAINT "working_hours_valid_range"
  CHECK (
    "start_local" ~ '^[0-2][0-9]:[0-5][0-9]$'
    AND "end_local" ~ '^[0-2][0-9]:[0-5][0-9]$'
    AND "start_local" < "end_local"
  );

ALTER TABLE "working_hours"
  ADD CONSTRAINT "working_hours_valid_break"
  CHECK (
    ("break_start_local" IS NULL AND "break_end_local" IS NULL)
    OR (
      "break_start_local" IS NOT NULL
      AND "break_end_local" IS NOT NULL
      AND "break_start_local" ~ '^[0-2][0-9]:[0-5][0-9]$'
      AND "break_end_local" ~ '^[0-2][0-9]:[0-5][0-9]$'
      AND "break_start_local" < "break_end_local"
      AND "break_start_local" >= "start_local"
      AND "break_end_local" <= "end_local"
    )
  );

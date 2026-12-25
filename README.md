# Noor Dental Studio — Appointment & Clinic Diary System

A full-stack dental clinic scheduling application replacing a paper diary for a clinic with multiple dentists and a front desk.

- **Receptionist:** Manages patients (create, edit, search by name/phone, view past & upcoming history), dentist working hours/breaks, and all appointments (book from free slots, reschedule, cancel with reason, update status).
- **Dentist:** Views only their own schedule and working hours, and updates the status of only their own appointments.

---

## Live Demo & API

- **Frontend (Web):** https://web-8885.vercel.app
- **Backend (API):** https://dental-clinic-appointment.onrender.com

---

## Demo Test Accounts (Synthetic Data Only)

All seeded accounts share the password: `DemoPass123!`

| Role | Email | Password | Access Scope |
|---|---|---|---|
| Receptionist | `frontdesk@noordental.test` | `DemoPass123!` | Patients, all dentists' schedules, booking, reschedule, working hours |
| Dentist | `dr.ayesha@noordental.test` | `DemoPass123!` | Own schedule & own appointment status updates only |
| Dentist | `dr.tanvir@noordental.test` | `DemoPass123!` | Own schedule & own appointment status updates only |
| Dentist | `dr.farhana@noordental.test` | `DemoPass123!` | Own schedule & own appointment status updates only |

---

## Tech Stack

- **Frontend (`web/`):** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4
- **Backend (`api/`):** NestJS 12 (ESM), TypeScript, `class-validator`, Passport JWT, `bcryptjs`, Vitest + Supertest
- **Database:** PostgreSQL 17 (managed via Supabase) with Prisma 7 (`@prisma/adapter-pg`) and committed SQL migrations

---

## Database Design & Concurrency Decisions

### Tables
- `users`: `id`, `email` (unique), `password_hash`, `role` (`RECEPTIONIST | DENTIST`), `dentist_id` (nullable unique FK)
- `dentists`: `id`, `display_name`, `specialty`, `active`
- `working_hours`: `id`, `dentist_id` (FK), `weekday` (`0..6`), `start_local`, `end_local`, `break_start_local`, `break_end_local`, `UNIQUE(dentist_id, weekday)`
- `patients`: `id`, `full_name`, `phone` (indexed), `notes`, `created_at`, `updated_at`
- `treatments`: `id`, `name` (unique), `duration_minutes` (positive int)
- `appointments`: `id`, `patient_id` (FK), `dentist_id` (FK), `treatment_id` (FK), `starts_at` (`TIMESTAMPTZ`), `ends_at` (`TIMESTAMPTZ`), `duration_minutes_snapshot`, `status`, `cancellation_reason`, `created_at`, `updated_at`

### Key Design Decisions
1. **Race-Safe Double-Booking Prevention (Two Layers):**
   - **PostgreSQL Exclusion Constraint (`20261225021747_no_overlap_and_checks`):** Uses `btree_gist` with `EXCLUDE USING gist (dentist_id WITH =, tstzrange(starts_at, ends_at, '[)') WITH &&) WHERE (status <> 'CANCELLED')`. Half-open `[)` allows exact back-to-back bookings (e.g., `10:00–10:30` followed by `10:30–11:00`) while rejecting `10:15`. Cancelled appointments do not block the slot.
   - **Transactional Dentist Row Lock:** Every schedule mutation (`create`, `reschedule`, `status`, `working-hours`) runs inside `prisma.$transaction` with `SELECT id FROM dentists WHERE id = $1 FOR UPDATE`, re-reading current state after acquiring the lock. PostgreSQL `23P01` exclusion violations map to HTTP `409 Conflict` (`SLOT_CONFLICT`).
2. **Clinic Timezone (`Asia/Dhaka`, UTC+6):**
   - All timestamps are stored in UTC (`TIMESTAMPTZ`). Working hours, breaks, day boundaries, and 15-minute candidate slot generation are computed explicitly in `Asia/Dhaka` (`+06:00`) rather than relying on server or browser default timezones.
3. **Immutable Treatment Duration Snapshot:**
   - `duration_minutes_snapshot` is copied from `treatments.duration_minutes` on creation so historical and rescheduled appointments retain their booked length even if treatment catalog durations change later.
4. **Strict Status State Machine:**
   - Allowed transitions: `BOOKED -> CHECKED_IN -> COMPLETED`, or `BOOKED -> CANCELLED | NO_SHOW`. Cancellation requires a non-empty `cancellationReason` (enforced in both service and SQL `CHECK` constraint).
5. **API-Enforced Security:**
   - Global `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })` strips/rejects unknown fields.
   - `JwtAuthGuard` + `RolesGuard` + dentist ownership checks ensure a dentist calling `/patients` or another dentist's `/appointments` or `/working-hours` receives `403 Forbidden`.

---

## Local Setup

### 1. Environment Variables
Copy the example files and fill in your PostgreSQL connection string and JWT secret:
- `api/.env` (from `api/.env.example`):
  ```dotenv
  DATABASE_URL="postgresql://USER:PASSWORD@HOST:5432/DB?schema=public"
  JWT_SECRET="replace-with-strong-random-secret"
  JWT_EXPIRES_IN="12h"
  PORT=4000
  APP_ORIGIN="http://localhost:3000"
  CLINIC_TIMEZONE="Asia/Dhaka"
  ```
- `web/.env.local` (from `web/.env.example`):
  ```dotenv
  NEXT_PUBLIC_API_BASE_URL="http://localhost:4000"
  ```

### 2. Backend (`api/`)
```bash
cd api
npm install
npx prisma migrate deploy
npx prisma generate
npx prisma db seed
npm run start:dev
```
Backend runs on `http://localhost:4000`.

### 3. Frontend (`web/`)
```bash
cd web
npm install
npm run dev
```
Frontend runs on `http://localhost:3000`.

---

## Automated Tests

Run the full backend E2E suite against PostgreSQL:
```bash
cd api
npm run test:e2e
```

Verified test suites (**5 files, 19 tests passing**):
- `test/auth.e2e-spec.ts` — 401 unauthenticated/invalid login, 400 unknown DTO fields, receptionist & dentist login.
- `test/patients.e2e-spec.ts` — 403 dentist denial on `/patients`, search by name/phone, past/upcoming history.
- `test/dentists.e2e-spec.ts` — treatments list, dentist-scoped `/dentists`, 403 on foreign working hours/edits, 409 when working hours conflict with future appointments.
- `test/appointments.e2e-spec.ts` — `10:00–10:30` rejecting `10:15` (409) and accepting `10:30` (201), **simultaneous `Promise.all` race test creating exactly one `201` and one `409`**, 403 on foreign dentist schedule, break/working-hours/past-time rejection, status transitions, and cancellation slot release.

---

## Deployment Notes
1. **Database:** Run `npx prisma migrate deploy` and `npx prisma db seed` once against the production PostgreSQL database.
2. **Backend (`api/`):** Deploy to Render/Railway with root directory `api`, build command `npm install && npx prisma generate && npm run build`, start command `npm run start:prod`, and `APP_ORIGIN` set to the deployed frontend URL.
3. **Frontend (`web/`):** Deploy to Vercel with root directory `web` and `NEXT_PUBLIC_API_BASE_URL` set to the deployed backend URL.

---

## Unfinished / Optional Items
- **Optional Bonus Implemented:** Weekly View (`Week View` tab) with 7-day schedule overview and dentist filter.
- **Optional Items Skipped:** Drag-and-drop rescheduling and Docker were omitted to prioritize core booking reliability and test coverage.
- **Docker:** Omitted (marked optional in requirements).

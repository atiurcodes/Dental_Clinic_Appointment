export type UserRole = 'RECEPTIONIST' | 'DENTIST';

export type AppointmentStatus =
  | 'BOOKED'
  | 'CHECKED_IN'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'NO_SHOW';

export interface AuthUser {
  id: number;
  email: string;
  role: UserRole;
  dentistId: number | null;
  dentistName: string | null;
}

export interface WorkingHour {
  id: number;
  dentistId: number;
  weekday: number;
  startLocal: string;
  endLocal: string;
  breakStartLocal: string | null;
  breakEndLocal: string | null;
}

export interface Dentist {
  id: number;
  displayName: string;
  specialty: string;
  active: boolean;
  workingHours: WorkingHour[];
}

export interface Treatment {
  id: number;
  name: string;
  durationMinutes: number;
}

export interface Patient {
  id: number;
  fullName: string;
  phone: string;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Appointment {
  id: number;
  patientId: number;
  dentistId: number;
  treatmentId: number;
  startsAt: string;
  endsAt: string;
  durationMinutesSnapshot: number;
  status: AppointmentStatus;
  cancellationReason: string | null;
  patient: { id: number; fullName: string; phone: string };
  dentist: { id: number; displayName: string };
  treatment: { id: number; name: string; durationMinutes?: number };
}

export interface AvailabilitySlot {
  startLocal: string;
  endLocal: string;
  startsAt: string;
  endsAt: string;
}

export interface AvailabilityResponse {
  date: string;
  timezone: string;
  dentistId: number;
  treatment: Treatment;
  workingHour: WorkingHour | null;
  slots: AvailabilitySlot[];
}

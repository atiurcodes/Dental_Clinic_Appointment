import { IsInt, Matches, Min } from 'class-validator';

export class CreateAppointmentDto {
  @IsInt()
  @Min(1)
  patientId!: number;

  @IsInt()
  @Min(1)
  dentistId!: number;

  @IsInt()
  @Min(1)
  treatmentId!: number;

  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'date must be YYYY-MM-DD' })
  date!: string;

  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { message: 'startLocal must be HH:mm' })
  startLocal!: string;
}

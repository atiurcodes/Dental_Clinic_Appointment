import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  IsOptional,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

const HHMM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

export class WorkingHourDayDto {
  @IsInt()
  @Min(0)
  @Max(6)
  weekday!: number;

  @Matches(HHMM_REGEX, { message: 'startLocal must be in HH:mm format' })
  startLocal!: string;

  @Matches(HHMM_REGEX, { message: 'endLocal must be in HH:mm format' })
  endLocal!: string;

  @IsOptional()
  @Matches(HHMM_REGEX, { message: 'breakStartLocal must be in HH:mm format' })
  breakStartLocal?: string | null;

  @IsOptional()
  @Matches(HHMM_REGEX, { message: 'breakEndLocal must be in HH:mm format' })
  breakEndLocal?: string | null;
}

export class UpdateWorkingHoursDto {
  @IsArray()
  @ArrayMaxSize(7)
  @ValidateNested({ each: true })
  @Type(() => WorkingHourDayDto)
  days!: WorkingHourDayDto[];
}

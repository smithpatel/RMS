import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  EMPLOYMENT_TYPES,
  JOB_STATUSES,
  SALARY_PERIODS,
  WORK_MODES,
  type EmploymentType,
  type JobStatus,
  type SalaryPeriod,
  type WorkMode,
} from '@rms/shared';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
  ValidationArguments,
  Validate,
  ValidatorConstraint,
  type ValidatorConstraintInterface,
} from 'class-validator';

import { PageQueryDto } from '../../../common/validation';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/**
 * Cross-field rules.
 *
 * These mirror ck_jobs_salary_range and ck_jobs_experience_range so the user
 * gets a field-level message instead of a 500 from a CHECK violation. The
 * database remains the authority; this is a usability layer.
 */
@ValidatorConstraint({ name: 'notGreaterThan', async: false })
class NotGreaterThanConstraint implements ValidatorConstraintInterface {
  validate(value: unknown, args: ValidationArguments): boolean {
    const [otherField] = args.constraints as [string];
    const other = (args.object as Record<string, unknown>)[otherField];
    if (value === undefined || value === null || other === undefined || other === null) return true;
    return Number(value) <= Number(other);
  }

  defaultMessage(args: ValidationArguments): string {
    const [, label] = args.constraints as [string, string];
    return `Must not be greater than ${label}`;
  }
}

export class JobSkillDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  @Transform(trim)
  skillName!: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isMandatory?: boolean;

  @ApiPropertyOptional({ minimum: 0, maximum: 60 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(60)
  minYears?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 10, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10)
  weight?: number;
}

export class JobSalaryPermissionsDto {
  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  panelCanViewSalary?: boolean;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  panelCanUpdateSalary?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  hrCanViewSalary?: boolean;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  hrCanUpdateSalary?: boolean;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  recruiterCanViewSalary?: boolean;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  recruiterCanUpdateSalary?: boolean;
}

export class CreateJobDto {
  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  @Transform(trim)
  jobTitle!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  @Transform(trim)
  department?: string;

  @ApiPropertyOptional({ description: 'Lookup entry id from the TECHNOLOGY list.' })
  @IsOptional()
  @IsUUID()
  technologyEntryId?: string;

  @ApiPropertyOptional({ description: 'Lookup entry id from the EXPERIENCE_LEVEL list.' })
  @IsOptional()
  @IsUUID()
  experienceLevelEntryId?: string;

  @ApiProperty({ enum: EMPLOYMENT_TYPES, default: 'FULL_TIME' })
  @IsIn(EMPLOYMENT_TYPES)
  employmentType!: EmploymentType;

  @ApiProperty({ enum: WORK_MODES, default: 'OFFICE' })
  @IsIn(WORK_MODES)
  workMode!: WorkMode;

  @ApiProperty({ minimum: 0, maximum: 60 })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(60)
  @Validate(NotGreaterThanConstraint, ['maxExperienceYears', 'maximum experience'])
  minExperienceYears!: number;

  @ApiPropertyOptional({ minimum: 0, maximum: 60 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(60)
  maxExperienceYears?: number;

  @ApiProperty()
  @IsString()
  @MinLength(20, { message: 'Give the candidate a meaningful description' })
  @MaxLength(20_000)
  @Transform(trim)
  description!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(20_000)
  @Transform(trim)
  responsibilities?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(20_000)
  @Transform(trim)
  qualifications?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  @Transform(trim)
  locationCity?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  @Transform(trim)
  locationState?: string;

  @ApiPropertyOptional({ example: 'IN' })
  @IsOptional()
  @Matches(/^[A-Z]{2}$/)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  locationCountryCode?: string;

  @ApiProperty({ minimum: 1, default: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000)
  numberOfPositions!: number;

  @ApiPropertyOptional({ description: 'Required together with maxSalary and salaryCurrencyCode.' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Validate(NotGreaterThanConstraint, ['maxSalary', 'maximum salary'])
  minSalary?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  maxSalary?: number;

  @ApiPropertyOptional({ example: 'INR' })
  @IsOptional()
  @Matches(/^[A-Z]{3}$/)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  salaryCurrencyCode?: string;

  @ApiPropertyOptional({ enum: SALARY_PERIODS, default: 'ANNUAL' })
  @IsOptional()
  @IsIn(SALARY_PERIODS)
  salaryPeriod?: SalaryPeriod;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  openingDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  closingDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  hiringManagerUserId?: string;

  @ApiPropertyOptional({ type: [String], description: 'Users holding RECRUITER in this company.' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ArrayUnique()
  @IsUUID('4', { each: true })
  recruiterUserIds?: string[];

  @ApiPropertyOptional({ type: [String], description: 'Users holding INTERVIEW_PANEL in this company.' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ArrayUnique()
  @IsUUID('4', { each: true })
  interviewPanelUserIds?: string[];

  @ApiPropertyOptional({ type: [String], description: 'Users holding HR in this company.' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ArrayUnique()
  @IsUUID('4', { each: true })
  hrUserIds?: string[];

  @ApiPropertyOptional({ type: [JobSkillDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => JobSkillDto)
  requiredSkills?: JobSkillDto[];

  @ApiPropertyOptional({ type: JobSalaryPermissionsDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => JobSalaryPermissionsDto)
  salaryPermissions?: JobSalaryPermissionsDto;
}

export class UpdateJobDto extends CreateJobDto {
  @ApiProperty({ description: 'Optimistic concurrency token from the last read.' })
  @Type(() => Number)
  @IsInt()
  version!: number;
}

export class ChangeJobStatusDto {
  @ApiProperty({ enum: JOB_STATUSES })
  @IsIn(JOB_STATUSES)
  jobStatus!: JobStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  @Transform(trim)
  reason?: string;
}

export class JobListQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ enum: JOB_STATUSES })
  @IsOptional()
  @IsIn(JOB_STATUSES)
  jobStatus?: JobStatus;

  @ApiPropertyOptional({ enum: WORK_MODES })
  @IsOptional()
  @IsIn(WORK_MODES)
  workMode?: WorkMode;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  technologyEntryId?: string;

  @ApiPropertyOptional({ description: 'Only jobs the caller is assigned to.' })
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  assignedToMe?: boolean;
}

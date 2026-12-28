import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import {
  APPLICATION_STAGES,
  APPLICATION_STATUSES,
  CANDIDATE_STATUSES,
  DOCUMENT_TYPES,
  PROFICIENCY_LEVELS,
  type ApplicationStage,
  type ApplicationStatus,
  type CandidateStatus,
  type DocumentType,
  type ProficiencyLevel,
} from "@rms/shared";
import { Transform, Type } from "class-transformer";
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEmail,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  IsUrl,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from "class-validator";

import { PageQueryDto } from "../../../common/validation";

const trim = ({ value }: { value: unknown }) =>
  typeof value === "string" ? value.trim() : value;
const blankToUndefined = ({ value }: { value: unknown }) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;
const upperOptional = ({ value }: { value: unknown }) => {
  if (typeof value !== "string") return value;
  const normalized = value.trim().toUpperCase();
  return normalized || undefined;
};
const lower = ({ value }: { value: unknown }) =>
  typeof value === "string" ? value.trim().toLowerCase() : value;

export class CandidateSkillDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  @Transform(trim)
  skillName!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  technologyEntryId?: string;

  @ApiPropertyOptional({ minimum: 0, maximum: 60 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(60)
  experienceYears?: number;

  @ApiPropertyOptional({ enum: PROFICIENCY_LEVELS })
  @IsOptional()
  @IsIn(PROFICIENCY_LEVELS)
  proficiencyLevel?: ProficiencyLevel;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isPrimary?: boolean;

  @ApiPropertyOptional({ minimum: 1990, maximum: 2100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1990)
  @Max(2100)
  lastUsedYear?: number;
}

export class CreateCandidateDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  @Transform(trim)
  firstName!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  @Transform(trim)
  middleName?: string;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  @Transform(trim)
  lastName!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  @Transform(blankToUndefined)
  dateOfBirth?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(20)
  @Transform(trim)
  bloodGroup?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  @Transform(trim)
  address?: string;

  @ApiProperty()
  @IsEmail()
  @MaxLength(320)
  @Transform(lower)
  email!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  @MaxLength(320)
  @Transform(lower)
  alternateEmail?: string;

  @ApiProperty({ example: "+919876543210" })
  @Matches(/^[0-9+\-\s()]{6,20}$/, { message: "Enter a valid mobile number" })
  @Transform(trim)
  mobileNumber!: string;

  @ApiPropertyOptional({ example: "+91" })
  @IsOptional()
  @Matches(/^\+[0-9]{1,4}$/)
  @Transform(trim)
  mobileCountryCode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  @Transform(trim)
  employeeId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  @Transform(trim)
  laptopSerialNumber?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  @Transform(trim)
  emergencyContactName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  @Transform(trim)
  emergencyContactRelationship?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^[0-9+\-\s()]{6,20}$/, {
    message: "Enter a valid emergency contact number",
  })
  @Transform(trim)
  @Transform(blankToUndefined)
  emergencyContactNumber?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  @Transform(trim)
  bankAccountHolderName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  @Transform(trim)
  bankName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  @Transform(trim)
  bankBranchName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  @Transform(trim)
  bankAccountNumber?: string;

  @ApiPropertyOptional({ example: "HDFC0000357" })
  @IsOptional()
  @Matches(/^[A-Z]{4}0[A-Z0-9]{6}$/i, { message: "Enter a valid IFSC code" })
  @Transform(upperOptional)
  bankIfscCode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  @Transform(trim)
  employeeSignature?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  @Transform(blankToUndefined)
  employeeDeclarationDate?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  employeeInformationConfirmed?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  @Transform(trim)
  currentCompany?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  @Transform(trim)
  currentPosition?: string;

  @ApiPropertyOptional({
    description: "Requires salary.update; silently ignored otherwise.",
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  currentCtc?: number;

  @ApiPropertyOptional({
    description: "Requires salary.update; silently ignored otherwise.",
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  expectedCtc?: number;

  @ApiPropertyOptional({ example: "INR" })
  @IsOptional()
  @Matches(/^[A-Z]{3}$/)
  @Transform(({ value }) =>
    typeof value === "string" ? value.trim().toUpperCase() : value,
  )
  ctcCurrencyCode?: string;

  @ApiProperty({ minimum: 0, maximum: 60 })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(60)
  totalExperienceYears!: number;

  @ApiProperty({ minimum: 0, maximum: 60 })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(60)
  relevantExperienceYears!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  noticePeriodEntryId?: string;

  @ApiPropertyOptional({ minimum: 0, maximum: 365 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(365)
  noticePeriodDays?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  lastWorkingDate?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  readyToRelocate?: boolean;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ArrayUnique()
  @IsString({ each: true })
  @MaxLength(100, { each: true })
  preferredLocations?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  @Transform(trim)
  highestQualification?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUrl({ require_protocol: true, protocols: ["https"] })
  @MaxLength(500)
  linkedinUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUrl({ require_protocol: true, protocols: ["https"] })
  @MaxLength(500)
  portfolioUrl?: string;

  @ApiPropertyOptional({
    description: "Lookup entry code from the CANDIDATE_SOURCE list.",
  })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  @Transform(trim)
  source?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  @Transform(trim)
  sourceDetails?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  referredByUserId?: string;

  @ApiPropertyOptional({ description: "Defaults to the creating user." })
  @IsOptional()
  @IsUUID()
  ownerUserId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  @Transform(trim)
  recruiterNotes?: string;

  @ApiProperty({
    description:
      "The candidate has agreed to their data being processed. Required before any interview invitation is sent.",
  })
  @IsBoolean()
  consentGiven!: boolean;

  @ApiPropertyOptional({ type: [CandidateSkillDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => CandidateSkillDto)
  skills?: CandidateSkillDto[];
}

export class UpdateCandidateDto extends CreateCandidateDto {
  @ApiProperty({
    description: "Optimistic concurrency token from the last read.",
  })
  @Type(() => Number)
  @IsInt()
  version!: number;
}

export class ChangeCandidateStatusDto {
  @ApiProperty({ enum: CANDIDATE_STATUSES })
  @IsIn(CANDIDATE_STATUSES)
  candidateStatus!: CandidateStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  @Transform(trim)
  reason?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  @Transform(trim)
  comments?: string;
}

export class ApplyToJobDto {
  @ApiProperty()
  @IsUUID()
  jobRequirementId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  assignedRecruiterUserId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  assignedHrUserId?: string;

  @ApiPropertyOptional({ description: "Requires salary.update for this job." })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  expectedCtcOverride?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  @Transform(trim)
  recruiterNotes?: string;
}

export class UpdateApplicationDto {
  @ApiPropertyOptional({ enum: APPLICATION_STATUSES })
  @IsOptional()
  @IsIn(APPLICATION_STATUSES)
  applicationStatus?: ApplicationStatus;

  @ApiPropertyOptional({ enum: APPLICATION_STAGES })
  @IsOptional()
  @IsIn(APPLICATION_STAGES)
  currentStage?: ApplicationStage;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  assignedRecruiterUserId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  assignedHrUserId?: string;

  @ApiPropertyOptional({ description: "Required when moving to REJECTED." })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  @Transform(trim)
  rejectionReason?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  @Transform(trim)
  recruiterNotes?: string;

  @ApiProperty({
    description: "Optimistic concurrency token from the last read.",
  })
  @Type(() => Number)
  @IsInt()
  version!: number;
}

export class AttachDocumentDto {
  @ApiProperty({
    description: "Id of a file asset already uploaded and confirmed.",
  })
  @IsUUID()
  fileAssetId!: string;

  @ApiProperty({ enum: DOCUMENT_TYPES })
  @IsIn(DOCUMENT_TYPES)
  documentType!: DocumentType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  @Transform(trim)
  title?: string;
}

export class CandidateListQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ enum: CANDIDATE_STATUSES })
  @IsOptional()
  @IsIn(CANDIDATE_STATUSES)
  candidateStatus?: CandidateStatus;

  @ApiPropertyOptional({
    description: "Restrict to candidates who applied to this job.",
  })
  @IsOptional()
  @IsUUID()
  jobRequirementId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  ownerUserId?: string;

  @ApiPropertyOptional({ minimum: 0, maximum: 60 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(60)
  minExperienceYears?: number;

  @ApiPropertyOptional({
    description: "Candidates having all of these skills.",
    type: [String],
  })
  @IsOptional()
  @Transform(({ value }) =>
    typeof value === "string"
      ? value
          .split(",")
          .map((part) => part.trim())
          .filter(Boolean)
      : value,
  )
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  skills?: string[];
}

export class DuplicateCheckQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  @Transform(lower)
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^[0-9+\-\s()]{6,20}$/)
  @Transform(trim)
  mobileNumber?: string;
}

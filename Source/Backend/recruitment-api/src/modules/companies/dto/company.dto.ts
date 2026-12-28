import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PLAN_CODES, type PlanCode } from '@rms/shared';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  Length,
  Matches,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';

import { PageQueryDto } from '../../../common/validation';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const upper = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toUpperCase() : value;

/**
 * Super Admin DTOs.
 *
 * Every field the client may set is declared here. The global ValidationPipe
 * runs with `whitelist` and `forbidNonWhitelisted`, so a payload carrying
 * anything else - tenant_id, is_deleted, status, version - is rejected outright
 * rather than silently ignored. That is the mass-assignment defence.
 */

export class CompanyAdminInputDto {
  @ApiProperty({ example: 'admin@acme.example.com' })
  @IsEmail({}, { message: 'Enter a valid email address' })
  @MaxLength(254)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  email!: string;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  @Transform(trim)
  firstName!: string;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  @Transform(trim)
  lastName!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(150)
  @Transform(trim)
  jobTitle?: string;

  @ApiPropertyOptional({ description: 'E.164 or local format; digits are normalised for duplicate checks.' })
  @IsOptional()
  @IsString()
  @MaxLength(25)
  @Transform(trim)
  mobileNumber?: string;
}

export class CreateCompanyDto {
  @ApiProperty({ example: 'ACME', description: 'Unique across the platform. Upper case letters, digits and hyphen.' })
  @IsString()
  @Length(2, 20)
  @Matches(/^[A-Z0-9][A-Z0-9-]*$/, { message: 'Use upper case letters, digits and hyphens only' })
  @Transform(upper)
  companyCode!: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  @Transform(trim)
  legalName!: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  @Transform(trim)
  displayName!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  @Transform(trim)
  industry?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  @MaxLength(2048)
  websiteUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  @Transform(trim)
  addressLine1?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  @Transform(trim)
  addressLine2?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  @Transform(trim)
  city?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  @Transform(trim)
  stateProvince?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(20)
  @Transform(trim)
  postalCode?: string;

  @ApiPropertyOptional({ example: 'IN' })
  @IsOptional()
  @Matches(/^[A-Z]{2}$/, { message: 'Use a 2 letter ISO country code' })
  @Transform(upper)
  countryCode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(150)
  @Transform(trim)
  primaryContactName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  @MaxLength(254)
  primaryContactEmail?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(25)
  @Transform(trim)
  primaryContactPhone?: string;

  @ApiPropertyOptional({ example: 'INR', default: 'INR' })
  @IsOptional()
  @Matches(/^[A-Z]{3}$/, { message: 'Use a 3 letter ISO currency code' })
  @Transform(upper)
  defaultCurrencyCode?: string;

  @ApiPropertyOptional({ example: 'Asia/Kolkata', default: 'Asia/Kolkata' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  @Transform(trim)
  defaultTimezone?: string;

  @ApiProperty({ enum: PLAN_CODES })
  @IsIn(PLAN_CODES)
  planCode!: PlanCode;

  @ApiProperty({
    type: CompanyAdminInputDto,
    description:
      'The first Company Admin. A Cognito identity is provisioned and Cognito sends the invitation; no password passes through this API.',
  })
  @ValidateNested()
  @Type(() => CompanyAdminInputDto)
  companyAdmin!: CompanyAdminInputDto;
}

/** Everything a Super Admin may change after creation. Company code is immutable. */
export class UpdateCompanyDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  @Transform(trim)
  legalName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  @Transform(trim)
  displayName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  @Transform(trim)
  industry?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  @MaxLength(2048)
  websiteUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  @Transform(trim)
  addressLine1?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  @Transform(trim)
  addressLine2?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  @Transform(trim)
  city?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  @Transform(trim)
  stateProvince?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(20)
  @Transform(trim)
  postalCode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^[A-Z]{2}$/)
  @Transform(upper)
  countryCode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(150)
  @Transform(trim)
  primaryContactName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  @MaxLength(254)
  primaryContactEmail?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(25)
  @Transform(trim)
  primaryContactPhone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  @MaxLength(254)
  billingContactEmail?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^[A-Z]{3}$/)
  @Transform(upper)
  defaultCurrencyCode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(64)
  @Transform(trim)
  defaultTimezone?: string;

  @ApiProperty({ description: 'Optimistic concurrency token from the last read. A mismatch returns 409.' })
  @Type(() => Number)
  @IsInt()
  version!: number;
}

export class ToggleCompanyLoginDto {
  @ApiProperty()
  @IsBoolean()
  loginEnabled!: boolean;

  @ApiPropertyOptional({ description: 'Shown to the Super Admin in the audit trail, never to tenant users.' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  @Transform(trim)
  reason?: string;
}

export class SoftDeleteCompanyDto {
  @ApiProperty({ description: 'Mandatory so the audit trail records why a tenant was removed.' })
  @IsString()
  @MinLength(10)
  @MaxLength(500)
  @Transform(trim)
  reason!: string;
}

export class AssignPlanDto {
  @ApiProperty({ enum: PLAN_CODES })
  @IsIn(PLAN_CODES)
  planCode!: PlanCode;

  @ApiPropertyOptional({ description: 'Overrides the plan default. Omit to use the plan trial length.' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  trialDays?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  @Transform(trim)
  notes?: string;
}

export class CompanyListQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ enum: ['ACTIVE', 'SUSPENDED', 'CLOSED'] })
  @IsOptional()
  @IsIn(['ACTIVE', 'SUSPENDED', 'CLOSED'])
  status?: string;

  @ApiPropertyOptional({ enum: PLAN_CODES })
  @IsOptional()
  @IsIn(PLAN_CODES)
  planCode?: PlanCode;

  @ApiPropertyOptional({ description: 'Include soft-deleted companies. Requires company.restore.' })
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  includeDeleted?: boolean;
}

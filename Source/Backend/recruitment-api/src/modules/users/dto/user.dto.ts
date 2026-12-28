import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { type RoleCode, USER_STATUSES } from '@rms/shared';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

import { PageQueryDto } from '../../../common/validation';

/**
 * Roles a Company Admin may grant.
 *
 * SUPER_ADMIN is excluded so a tenant can never escalate to platform
 * administration. CANDIDATE is excluded because it is assigned implicitly by
 * the interview flow, never by a person - granting it by hand would create a
 * staff account with candidate semantics.
 */
export const ASSIGNABLE_ROLES: readonly RoleCode[] = [
  'COMPANY_ADMIN',
  'RECRUITER',
  'INTERVIEW_PANEL',
  'HR',
];

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const normalizeEmail = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

export class CreateUserDto {
  @ApiProperty()
  @IsEmail({}, { message: 'Enter a valid email address' })
  @MaxLength(254)
  @Transform(normalizeEmail)
  email!: string;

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
  @IsString()
  @MaxLength(50)
  @Matches(/^[A-Za-z0-9][A-Za-z0-9._/-]*$/, { message: 'Employee ID may contain letters, numbers, dots, underscores, hyphens and slashes.' })
  @Transform(trim)
  employeeId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(25)
  @Matches(/^\+?[0-9][0-9\s().-]{6,24}$/, { message: 'Enter a valid mobile number.' })
  @Transform(trim)
  mobileNumber?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(150)
  @Transform(trim)
  jobTitle?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  @Transform(trim)
  department?: string;

  @ApiProperty({ enum: ASSIGNABLE_ROLES, isArray: true, example: ['RECRUITER'] })
  @IsArray()
  @ArrayMinSize(1, { message: 'Select at least one role' })
  @ArrayMaxSize(4)
  @ArrayUnique()
  @IsIn(ASSIGNABLE_ROLES, { each: true, message: 'That role cannot be assigned' })
  roleCodes!: RoleCode[];
}

export class UpdateUserDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail({}, { message: 'Enter a valid email address' })
  @MaxLength(254)
  @Transform(normalizeEmail)
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  @Transform(trim)
  firstName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  @Transform(trim)
  middleName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  @Transform(trim)
  lastName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(50)
  @Matches(/^[A-Za-z0-9][A-Za-z0-9._/-]*$/, { message: 'Employee ID may contain letters, numbers, dots, underscores, hyphens and slashes.' })
  @Transform(trim)
  employeeId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(25)
  @Matches(/^\+?[0-9][0-9\s().-]{6,24}$/, { message: 'Enter a valid mobile number.' })
  @Transform(trim)
  mobileNumber?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(150)
  @Transform(trim)
  jobTitle?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  @Transform(trim)
  department?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(64)
  @Transform(trim)
  timezone?: string;

  @ApiProperty({ description: 'Optimistic concurrency token from the last read.' })
  @Type(() => Number)
  @IsInt()
  version!: number;
}

export class AssignRolesDto {
  @ApiProperty({ enum: ASSIGNABLE_ROLES, isArray: true })
  @IsArray()
  @ArrayMinSize(1, { message: 'Select at least one role' })
  @ArrayMaxSize(4)
  @ArrayUnique()
  @IsIn(ASSIGNABLE_ROLES, { each: true, message: 'That role cannot be assigned' })
  roleCodes!: RoleCode[];
}

export class SetUserEnabledDto {
  @ApiProperty()
  @IsBoolean()
  isEnabled!: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  @Transform(trim)
  reason?: string;
}

export class UserListQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ enum: ASSIGNABLE_ROLES })
  @IsOptional()
  @IsIn(ASSIGNABLE_ROLES)
  roleCode?: RoleCode;

  @ApiPropertyOptional({ enum: USER_STATUSES })
  @IsOptional()
  @IsIn(USER_STATUSES)
  status?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  isEnabled?: boolean;
}

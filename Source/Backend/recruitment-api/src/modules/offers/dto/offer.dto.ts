import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsIn, IsInt, IsNumber, IsOptional, IsString, IsUUID, MaxLength, Min } from 'class-validator';
import { OFFER_STATUSES } from '@rms/shared';

export class CreateOfferDto {
  @ApiProperty() @IsUUID() candidateJobApplicationId!: string;
  @ApiProperty() @IsString() @MaxLength(200) designation!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) department?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) workMode?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) workLocation?: string;
  @ApiProperty() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) annualCtc!: number;
  @ApiProperty() @IsString() currencyCode!: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() proposedJoiningDate?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() offerValidUntil?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) probationMonths?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() renderedSubject?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() renderedBody?: string;
}

export class ChangeOfferStatusDto {
  @ApiProperty({ enum: OFFER_STATUSES }) @IsIn(OFFER_STATUSES) offerStatus!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) note?: string;
}

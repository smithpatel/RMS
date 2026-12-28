import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';

export class SaveAnswerDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100000)
  descriptiveAnswer?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  selectedOptionLabels?: string[];

  @ApiPropertyOptional({ minimum: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  timeSpentSeconds?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  timerExpired?: boolean;
}

export class RequestVideoUploadDto {
  @IsString()
  @MaxLength(255)
  originalFileName!: string;

  @IsString()
  @IsIn(['video/webm', 'video/mp4'])
  contentType!: string;

  @IsInt()
  @Min(1)
  sizeBytes!: number;
}

export class CompleteVideoUploadDto {
  @IsOptional()
  @IsInt()
  @Min(0)
  durationSeconds?: number;
}

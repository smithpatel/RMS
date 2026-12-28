import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  DIFFICULTY_LEVELS,
  NAVIGATION_MODES,
  QUESTION_TYPES,
  RATING_TYPES,
  RECOMMENDATIONS,
  HIRING_DECISIONS,
  DECISION_STAGES,
  type DifficultyLevel,
  type NavigationMode,
  type QuestionType,
  type RatingType,
  type Recommendation,
  type HiringDecision,
  type DecisionStage,
} from '@rms/shared';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

import { PageQueryDto } from '../../../common/validation';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class QuestionOptionDto {
  @ApiProperty({ example: 'A' })
  @IsString()
  @MinLength(1)
  @MaxLength(10)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  optionLabel!: string;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(5000)
  @Transform(trim)
  optionText!: string;

  @ApiProperty({ minimum: 0 })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  displayOrder!: number;
}

export class CreateQuestionDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(50)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  questionCode!: string;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(10_000)
  @Transform(trim)
  questionText!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(20_000)
  questionHtml?: string;

  @ApiProperty({ enum: QUESTION_TYPES })
  @IsIn(QUESTION_TYPES)
  questionType!: QuestionType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  technologyEntryId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  @Transform(trim)
  category?: string;

  @ApiProperty({ enum: DIFFICULTY_LEVELS })
  @IsIn(DIFFICULTY_LEVELS)
  difficultyLevel!: DifficultyLevel;

  @ApiProperty({ enum: RATING_TYPES })
  @IsIn(RATING_TYPES)
  ratingType!: RatingType;

  @ApiProperty({ minimum: 1, maximum: 100 })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(1)
  @Max(100)
  maxScore!: number;

  @ApiPropertyOptional({ minimum: 10, maximum: 7200 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(10)
  @Max(7200)
  timerSeconds?: number;

  @ApiPropertyOptional({ minimum: 10, maximum: 900 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(10)
  @Max(900)
  maxVideoSeconds?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 100000 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100000)
  maxAnswerCharacters?: number;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  autoScored?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(10_000)
  reviewerExplanation?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(10_000)
  modelAnswer?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @ArrayUnique()
  @IsString({ each: true })
  @MaxLength(50, { each: true })
  tags?: string[];

  @ApiPropertyOptional({ type: [QuestionOptionDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => QuestionOptionDto)
  options?: QuestionOptionDto[];

  @ApiPropertyOptional({ type: [String], description: 'Option labels that are correct; never returned to candidates.' })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  correctOptionLabels?: string[];
}

export class UpdateQuestionDto extends CreateQuestionDto {
  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  version!: number;
}

export class CreateQuestionSetDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  @Transform(trim)
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  @Transform(trim)
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  technologyEntryId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  experienceLevelEntryId?: string;
}

export class UpdateQuestionSetDto extends CreateQuestionSetDto {
  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  version!: number;
}

export class CreateVersionDto {
  @ApiPropertyOptional({ minimum: 1, maximum: 600 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(600)
  timeLimitMinutes?: number;

  @ApiPropertyOptional({ minimum: 0, maximum: 10000 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(10000)
  passingScore?: number;

  @ApiPropertyOptional({ enum: NAVIGATION_MODES, default: 'ONE_AT_A_TIME' })
  @IsOptional()
  @IsIn(NAVIGATION_MODES)
  navigationMode?: NavigationMode;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  shuffleQuestions?: boolean;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  shuffleOptions?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  allowResume?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(20_000)
  instructions?: string;
}

export class UpdateVersionDto extends CreateVersionDto {
  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  version!: number;
}

export class AddVersionQuestionDto {
  @ApiProperty()
  @IsUUID()
  questionId!: string;

  @ApiPropertyOptional({ minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(1)
  @Max(100)
  points!: number;

  @ApiProperty({ minimum: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  displayOrder!: number;

  @ApiPropertyOptional({ minimum: 10, maximum: 7200 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(10)
  @Max(7200)
  timerSecondsOverride?: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isMandatory?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  @Transform(trim)
  sectionName?: string;
}

export class UpdateVersionQuestionDto {
  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => CreateQuestionDto)
  question?: CreateQuestionDto;

  @ApiProperty({ minimum: 1, maximum: 100 })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(1)
  @Max(100)
  points!: number;

  @ApiProperty({ minimum: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  displayOrder!: number;

  @ApiPropertyOptional({ minimum: 10, maximum: 7200 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(10)
  @Max(7200)
  timerSecondsOverride?: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isMandatory?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  @Transform(trim)
  sectionName?: string;

  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  version!: number;
}

export class QuestionListQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ enum: QUESTION_TYPES })
  @IsOptional()
  @IsIn(QUESTION_TYPES)
  questionType?: QuestionType;
}

export class QuestionSetListQueryDto extends PageQueryDto {
}

export class QuestionEvaluationDto {
  @ApiProperty()
  @IsUUID()
  interviewAnswerId!: string;

  @ApiProperty({ enum: RATING_TYPES })
  @IsIn(RATING_TYPES)
  ratingType!: RatingType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isCorrect?: boolean;

  @ApiPropertyOptional({ minimum: 1, maximum: 5 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  ratingValue?: number;

  @ApiPropertyOptional({ minimum: 0, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100)
  awardedScore?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  comments?: string;
}

export class CreateEvaluationDto {
  @ApiProperty({ minimum: 1, maximum: 5 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  technicalRating!: number;

  @ApiProperty({ minimum: 1, maximum: 5 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  communicationRating!: number;

  @ApiProperty({ minimum: 1, maximum: 5 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  problemSolvingRating!: number;

  @ApiProperty({ minimum: 1, maximum: 5 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  culturalFitRating!: number;

  @ApiProperty({ minimum: 1, maximum: 5 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  overallRating!: number;

  @ApiProperty({ enum: RECOMMENDATIONS })
  @IsIn(RECOMMENDATIONS)
  recommendation!: Recommendation;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  recommendFurtherInterview?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  strengths?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  weaknesses?: string;

  @ApiProperty({ description: 'Required when submitting an evaluation.' })
  @IsString()
  @Transform(trim)
  @MinLength(1)
  @MaxLength(5000)
  finalComments!: string;

  @ApiPropertyOptional({ type: [QuestionEvaluationDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => QuestionEvaluationDto)
  questionEvaluations?: QuestionEvaluationDto[];
}

export class CreateHiringDecisionDto {
  @ApiProperty({ enum: HIRING_DECISIONS })
  @IsIn(HIRING_DECISIONS)
  decision!: HiringDecision;

  @ApiProperty({ enum: DECISION_STAGES })
  @IsIn(DECISION_STAGES)
  decisionStage!: DecisionStage;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  decisionComment?: string;
}

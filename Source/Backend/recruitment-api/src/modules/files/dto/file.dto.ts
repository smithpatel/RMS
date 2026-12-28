import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsString, IsUUID, MaxLength, Min } from 'class-validator';

export class RequestUploadDto {
  @ApiProperty() @IsString() @MaxLength(40) assetCategory!: string;
  @ApiProperty() @IsString() @MaxLength(80) ownerEntityType!: string;
  @ApiProperty() @IsUUID() ownerEntityId!: string;
  @ApiProperty() @IsString() @MaxLength(255) originalFileName!: string;
  @ApiProperty() @IsString() @MaxLength(150) contentType!: string;
  @ApiProperty() @IsInt() @Min(1) sizeBytes!: number;
}

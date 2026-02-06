import { IsString, IsOptional, IsBoolean, IsDateString } from 'class-validator';

export class UpdateNoteDto {
  @IsOptional()
  @IsString()
  encryptedContent?: string;

  @IsOptional()
  @IsString()
  encryptedTitle?: string;

  @IsOptional()
  @IsString()
  iv?: string;

  @IsOptional()
  @IsString()
  ivTitle?: string;

  @IsOptional()
  @IsString()
  ivContent?: string;

  @IsOptional()
  @IsString()
  color?: string;

  @IsOptional()
  @IsBoolean()
  isPinned?: boolean;

  @IsOptional()
  @IsBoolean()
  isArchived?: boolean;

  @IsOptional()
  @IsDateString()
  scheduledDelete?: string | null;
}

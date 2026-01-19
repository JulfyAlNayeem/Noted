import { IsString, IsOptional, IsBoolean, IsDateString } from 'class-validator';

export class CreateNoteDto {
  @IsString()
  encryptedContent!: string;

  @IsString()
  encryptedTitle!: string;

  @IsOptional()
  @IsString()
  // Legacy single IV (backcompat) - prefer sending ivTitle/ivContent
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
  @IsDateString()
  scheduledDelete?: string;
}

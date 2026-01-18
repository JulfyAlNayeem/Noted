import { IsString, IsOptional, IsBoolean, IsDateString } from 'class-validator';

export class CreateNoteDto {
  @IsString()
  encryptedContent!: string;

  @IsString()
  encryptedTitle!: string;

  @IsString()
  iv!: string;

  @IsOptional()
  @IsString()
  color?: string;

  @IsOptional()
  @IsDateString()
  scheduledDelete?: string;
}

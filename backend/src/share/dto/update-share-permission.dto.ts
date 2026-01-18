import { IsString, IsOptional, IsEnum } from 'class-validator';
import { NotePermission } from '@prisma/client';

export class UpdateSharePermissionDto {
  @IsOptional()
  @IsString()
  userId?: string;

  @IsOptional()
  @IsString()
  userName?: string;

  @IsEnum(NotePermission)
  permission!: NotePermission;
}

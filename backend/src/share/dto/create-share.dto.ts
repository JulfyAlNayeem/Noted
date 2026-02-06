import { IsString, IsBoolean, IsOptional } from 'class-validator';

export class CreateShareDto {
  @IsString()
  encryptedShareKey!: string; // Share key encrypted with owner's key

  @IsString()
  shareKeyVerifier!: string; // Hash of plain share key for verification

  @IsString()
  sharedEncryptedTitle!: string; // Title re-encrypted with share key

  @IsString()
  sharedEncryptedContent!: string; // Content re-encrypted with share key

  @IsOptional()
  @IsString()
  // Legacy single IV (backcompat) - prefer shareIvTitle/shareIvContent
  shareIv?: string; // IV for shared encryption

  @IsOptional()
  @IsString()
  shareIvTitle?: string;

  @IsOptional()
  @IsString()
  shareIvContent?: string;

  @IsBoolean()
  @IsOptional()
  deleteOnView?: boolean; // Delete note after first view
}

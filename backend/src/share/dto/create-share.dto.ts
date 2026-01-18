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

  @IsString()
  shareIv!: string; // IV for shared encryption

  @IsBoolean()
  @IsOptional()
  deleteOnView?: boolean; // Delete note after first view
}

import { IsString } from 'class-validator';

export class VerifyShareKeyDto {
  @IsString()
  keyVerifier!: string;
}

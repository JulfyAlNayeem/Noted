import {
  Controller,
  Get,
  Post,
  Delete,
  Body,
  Param,
  UseGuards,
  Request,
} from '@nestjs/common';
import { ShareService } from './share.service';
import { CreateShareDto } from './dto/create-share.dto';
import { UpdateSharePermissionDto } from './dto/update-share-permission.dto';
import { VerifyShareKeyDto } from './dto/verify-share-key.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

@Controller('share')
export class ShareController {
  constructor(private shareService: ShareService) {}

  // Create share link for a note (requires auth)
  @Post('notes/:noteId')
  @UseGuards(JwtAuthGuard)
  async createShareLink(
    @Request() req: any,
    @Param('noteId') noteId: string,
    @Body() dto: CreateShareDto,
  ) {
    return this.shareService.createShareLink(noteId, req.user.id, dto);
  }

  // Get shared note by share ID (public endpoint)
  @Get('public/:shareId')
  async getSharedNote(@Param('shareId') shareId: string) {
    return this.shareService.getSharedNote(shareId);
  }

  // Verify share key (public endpoint)
  @Post('public/:shareId/verify')
  async verifyShareKey(
    @Param('shareId') shareId: string,
    @Body() dto: VerifyShareKeyDto,
  ) {
    const isValid = await this.shareService.verifyShareKey(
      shareId,
      dto.keyVerifier,
    );
    return { valid: isValid };
  }

  // Grant access to a user (requires auth)
  @Post('notes/:noteId/access')
  @UseGuards(JwtAuthGuard)
  async grantAccess(
    @Request() req: any,
    @Param('noteId') noteId: string,
    @Body() dto: UpdateSharePermissionDto,
  ) {
    return this.shareService.grantAccess(noteId, req.user.id, dto);
  }

  // Revoke access (requires auth)
  @Delete('notes/:noteId/access/:accessId')
  @UseGuards(JwtAuthGuard)
  async revokeAccess(
    @Request() req: any,
    @Param('noteId') noteId: string,
    @Param('accessId') accessId: string,
  ) {
    return this.shareService.revokeAccess(noteId, req.user.id, accessId);
  }

  // Remove share link entirely (requires auth)
  @Delete('notes/:noteId')
  @UseGuards(JwtAuthGuard)
  async removeShareLink(
    @Request() req: any,
    @Param('noteId') noteId: string,
  ) {
    return this.shareService.removeShareLink(noteId, req.user.id);
  }

  // Get notes shared with current user (requires auth)
  @Get('shared-with-me')
  @UseGuards(JwtAuthGuard)
  async getSharedWithMe(@Request() req: any) {
    return this.shareService.getSharedWithMe(req.user.id);
  }
}

import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  UseGuards,
  Request,
  Patch,
} from '@nestjs/common';
import { NotesService } from './notes.service';
import { CreateNoteDto } from './dto/create-note.dto';
import { UpdateNoteDto } from './dto/update-note.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

@Controller('notes')
@UseGuards(JwtAuthGuard)
export class NotesController {
  constructor(private notesService: NotesService) {}

  @Post()
  async create(@Request() req: any, @Body() dto: CreateNoteDto) {
    return this.notesService.create(req.user.id, dto);
  }

  @Get()
  async findAll(@Request() req: any) {
    return this.notesService.findAllByUser(req.user.id);
  }

  @Get('archived')
  async findArchived(@Request() req: any) {
    return this.notesService.findArchivedByUser(req.user.id);
  }

  @Get('deleted')
  async findDeleted(@Request() req: any) { return this.notesService.findDeletedByUser(req.user.id); }

  @Delete('deleted')
  async emptyRecycleBin(@Request() req: any) { return this.notesService.emptyRecycleBin(req.user.id); }

  @Post(':id/restore')
  async restore(@Request() req: any, @Param('id') id: string) { return this.notesService.restore(id, req.user.id); }

  @Delete(':id/permanent')
  async permanentlyDelete(@Request() req: any, @Param('id') id: string) { return this.notesService.permanentlyDelete(id, req.user.id); }

  @Get(':id')
  async findOne(@Request() req: any, @Param('id') id: string) {
    return this.notesService.findOne(id, req.user.id);
  }

  @Put(':id')
  async update(
    @Request() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateNoteDto,
  ) {
    return this.notesService.update(id, req.user.id, dto);
  }

  @Delete(':id')
  async delete(@Request() req: any, @Param('id') id: string) {
    return this.notesService.delete(id, req.user.id);
  }

  @Patch(':id/pin')
  async togglePin(@Request() req: any, @Param('id') id: string) {
    return this.notesService.togglePin(id, req.user.id);
  }

  @Patch(':id/archive')
  async toggleArchive(@Request() req: any, @Param('id') id: string) {
    return this.notesService.toggleArchive(id, req.user.id);
  }
}

import { Module } from '@nestjs/common';
import { NotesGateway } from './notes.gateway';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [AuthModule],
  providers: [NotesGateway],
  exports: [NotesGateway],
})
export class WebsocketModule {}

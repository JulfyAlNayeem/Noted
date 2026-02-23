import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { NotesModule } from './notes/notes.module';
import { ShareModule } from './share/share.module';
import { ScheduledTasksModule } from './scheduled-tasks/scheduled-tasks.module';
import { WebsocketModule } from './websocket/websocket.module';


@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),
    ScheduleModule.forRoot(),
    PrismaModule,
    AuthModule,
    NotesModule,
    ShareModule,
    ScheduledTasksModule,
    WebsocketModule,
  ],
})
export class AppModule {}

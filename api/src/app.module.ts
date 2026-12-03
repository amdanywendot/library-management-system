import { Module } from '@nestjs/common';
import { PrismaModule } from './prisma/prisma.module';
import { SpacesModule } from './spaces/spaces.module';
import { BookingsModule } from './bookings/bookings.module';

// TODO: import AuthModule, BooksModule, GenresModule, BorrowRequestsModule once implemented
@Module({
  imports: [PrismaModule, SpacesModule, BookingsModule],
})
export class AppModule {}

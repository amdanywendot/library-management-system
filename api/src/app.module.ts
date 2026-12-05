import { Module } from '@nestjs/common';
import { PrismaModule } from './prisma/prisma.module';
import { SpacesModule } from './spaces/spaces.module';
import { BookingsModule } from './bookings/bookings.module';
import { BorrowRequestsModule } from './borrow-requests/borrow-requests.module';

// TODO: import AuthModule, BooksModule, GenresModule once implemented
@Module({
  imports: [PrismaModule, SpacesModule, BookingsModule, BorrowRequestsModule],
})
export class AppModule {}

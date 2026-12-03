import { Module } from '@nestjs/common';
import { PrismaModule } from './prisma/prisma.module';

// TODO: import AuthModule, BooksModule, GenresModule, BorrowRequestsModule once implemented
@Module({
  imports: [PrismaModule],
})
export class AppModule {}

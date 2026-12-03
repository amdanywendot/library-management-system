import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { BookingsService } from './bookings.service';
import { CreateBookingDto } from './dto/create-booking.dto';

@Controller('bookings')
export class BookingsController {
  constructor(private readonly bookingsService: BookingsService) {}

  @Post()
  create(@Req() req: any, @Body() createBookingDto: CreateBookingDto) {
    // TODO: replace with real auth guard once auth module merges
    req.user = req.user ?? { id: 1, role: 'member' };
    return this.bookingsService.create(req.user.id, createBookingDto);
  }

  @Get()
  findAll(
    @Req() req: any,
    @Query('userId', new ParseIntPipe({ optional: true })) userId?: number,
    @Query('spaceId', new ParseIntPipe({ optional: true })) spaceId?: number,
  ) {
    if (userId === undefined && spaceId === undefined) {
      // TODO: replace with real auth guard once auth module merges
      req.user = req.user ?? { id: 1, role: 'member' };
      return this.bookingsService.findAll({ userId: req.user.id });
    }

    return this.bookingsService.findAll({ userId, spaceId });
  }

  @Get('me')
  findMyBookings(@Req() req: any) {
    // TODO: replace with real auth guard once auth module merges
    req.user = req.user ?? { id: 1, role: 'member' };
    return this.bookingsService.findAll({ userId: req.user.id });
  }

  @Get('space/:spaceId')
  findBySpace(@Param('spaceId', ParseIntPipe) spaceId: number) {
    return this.bookingsService.findAll({ spaceId });
  }

  @Patch(':id/cancel')
  cancel(@Req() req: any, @Param('id', ParseIntPipe) id: number) {
    // TODO: replace with real auth guard once auth module merges
    req.user = req.user ?? { id: 1, role: 'member' };
    return this.bookingsService.cancel(id, req.user);
  }
}

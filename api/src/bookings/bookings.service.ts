import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateBookingDto } from './dto/create-booking.dto';

export interface BookingFilters {
  userId?: number;
  spaceId?: number;
}

export interface RequestUser {
  id: number;
  role: string;
}

@Injectable()
export class BookingsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Create a new space booking after validating the time window, space existence,
   * and checking for overlapping confirmed bookings on the same space.
   */
  async create(userId: number, dto: CreateBookingDto) {
    const start = new Date(dto.startTime);
    const end = new Date(dto.endTime);

    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      throw new BadRequestException('Invalid startTime or endTime');
    }

    if (end <= start) {
      throw new BadRequestException('endTime must be after startTime');
    }

    const space = await this.prisma.space.findUnique({
      where: { id: dto.spaceId },
    });

    if (!space) {
      throw new NotFoundException(`Space #${dto.spaceId} not found`);
    }

    const conflictingBooking = await this.prisma.booking.findFirst({
      where: {
        spaceId: dto.spaceId,
        status: 'confirmed',
        startTime: { lt: end },
        endTime: { gt: start },
      },
    });

    if (conflictingBooking) {
      throw new ConflictException(
        'Space is already booked for the requested time range',
      );
    }

    return this.prisma.booking.create({
      data: {
        spaceId: dto.spaceId,
        userId,
        startTime: start,
        endTime: end,
        status: 'confirmed',
      },
      include: {
        space: true,
      },
    });
  }

  /** List bookings optionally filtered by userId and/or spaceId. */
  async findAll(filters: BookingFilters = {}) {
    const where: { userId?: number; spaceId?: number } = {};

    if (filters.userId !== undefined) {
      where.userId = filters.userId;
    }

    if (filters.spaceId !== undefined) {
      where.spaceId = filters.spaceId;
    }

    return this.prisma.booking.findMany({
      where,
      include: { space: true },
      orderBy: { startTime: 'asc' },
    });
  }

  /** Cancel a confirmed booking owned by the requesting user (or an admin). */
  async cancel(id: number, user: RequestUser) {
    const booking = await this.prisma.booking.findUnique({
      where: { id },
    });

    if (!booking) {
      throw new NotFoundException(`Booking #${id} not found`);
    }

    if (booking.userId !== user.id && user.role !== 'admin') {
      throw new ForbiddenException('You can only cancel your own bookings');
    }

    if (booking.status === 'cancelled') {
      throw new BadRequestException('Booking is already cancelled');
    }

    return this.prisma.booking.update({
      where: { id },
      data: { status: 'cancelled' },
      include: { space: true },
    });
  }
}

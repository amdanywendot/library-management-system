import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service';
import { BookingsService } from './bookings.service';

describe('BookingsService', () => {
  let service: BookingsService;
  let prisma: {
    space: {
      findUnique: jest.Mock;
    };
    booking: {
      findFirst: jest.Mock;
      findMany: jest.Mock;
      findUnique: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
    };
  };

  const mockSpace = {
    id: 1,
    name: 'Quiet Study Room A',
    capacity: 6,
    location: 'Floor 2, East Wing',
  };

  beforeEach(async () => {
    prisma = {
      space: {
        findUnique: jest.fn(),
      },
      booking: {
        findFirst: jest.fn(),
        findMany: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BookingsService,
        {
          provide: PrismaService,
          useValue: prisma,
        },
      ],
    }).compile();

    service = module.get<BookingsService>(BookingsService);
  });

  describe('create', () => {
    const startTime = '2026-12-10T10:00:00.000Z';
    const endTime = '2026-12-10T12:00:00.000Z';

    it('creates a booking when no confirmed booking overlaps', async () => {
      const createdBooking = {
        id: 1,
        spaceId: 1,
        userId: 1,
        startTime: new Date(startTime),
        endTime: new Date(endTime),
        status: 'confirmed',
        space: mockSpace,
      };

      prisma.space.findUnique.mockResolvedValue(mockSpace);
      prisma.booking.findFirst.mockResolvedValue(null);
      prisma.booking.create.mockResolvedValue(createdBooking);

      const result = await service.create(1, {
        spaceId: 1,
        startTime,
        endTime,
      });

      expect(result).toEqual(createdBooking);
      expect(prisma.booking.findFirst).toHaveBeenCalledWith({
        where: {
          spaceId: 1,
          status: 'confirmed',
          startTime: { lt: new Date(endTime) },
          endTime: { gt: new Date(startTime) },
        },
      });
      expect(prisma.booking.create).toHaveBeenCalledWith({
        data: {
          spaceId: 1,
          userId: 1,
          startTime: new Date(startTime),
          endTime: new Date(endTime),
          status: 'confirmed',
        },
        include: { space: true },
      });
    });

    it('throws ConflictException when an overlapping confirmed booking exists', async () => {
      prisma.space.findUnique.mockResolvedValue(mockSpace);
      prisma.booking.findFirst.mockResolvedValue({
        id: 42,
        spaceId: 1,
        userId: 2,
        startTime: new Date('2026-12-10T11:00:00.000Z'),
        endTime: new Date('2026-12-10T13:00:00.000Z'),
        status: 'confirmed',
      });

      await expect(
        service.create(1, { spaceId: 1, startTime, endTime }),
      ).rejects.toThrow(ConflictException);

      expect(prisma.booking.create).not.toHaveBeenCalled();
    });

    it('allows back-to-back bookings when no strict overlap is found', async () => {
      const backToBackBooking = {
        id: 2,
        spaceId: 1,
        userId: 1,
        startTime: new Date('2026-12-10T12:00:00.000Z'),
        endTime: new Date('2026-12-10T14:00:00.000Z'),
        status: 'confirmed',
        space: mockSpace,
      };

      prisma.space.findUnique.mockResolvedValue(mockSpace);
      prisma.booking.findFirst.mockResolvedValue(null);
      prisma.booking.create.mockResolvedValue(backToBackBooking);

      const result = await service.create(1, {
        spaceId: 1,
        startTime: '2026-12-10T12:00:00.000Z',
        endTime: '2026-12-10T14:00:00.000Z',
      });

      expect(result).toEqual(backToBackBooking);
      expect(prisma.booking.findFirst).toHaveBeenCalledWith({
        where: {
          spaceId: 1,
          status: 'confirmed',
          startTime: { lt: new Date('2026-12-10T14:00:00.000Z') },
          endTime: { gt: new Date('2026-12-10T12:00:00.000Z') },
        },
      });
    });

    it('throws BadRequestException when endTime is not after startTime', async () => {
      await expect(
        service.create(1, {
          spaceId: 1,
          startTime: '2026-12-10T12:00:00.000Z',
          endTime: '2026-12-10T12:00:00.000Z',
        }),
      ).rejects.toThrow(BadRequestException);

      expect(prisma.booking.findFirst).not.toHaveBeenCalled();
      expect(prisma.booking.create).not.toHaveBeenCalled();
    });

    it('throws NotFoundException when the requested space does not exist', async () => {
      prisma.space.findUnique.mockResolvedValue(null);

      await expect(
        service.create(1, { spaceId: 999, startTime, endTime }),
      ).rejects.toThrow(NotFoundException);

      expect(prisma.booking.findFirst).not.toHaveBeenCalled();
      expect(prisma.booking.create).not.toHaveBeenCalled();
    });
  });

  describe('cancel', () => {
    it('cancels a confirmed booking owned by the user', async () => {
      const existingBooking = {
        id: 10,
        spaceId: 1,
        userId: 1,
        startTime: new Date('2026-12-10T10:00:00.000Z'),
        endTime: new Date('2026-12-10T11:00:00.000Z'),
        status: 'confirmed',
      };
      const cancelledBooking = {
        ...existingBooking,
        status: 'cancelled',
        space: mockSpace,
      };

      prisma.booking.findUnique.mockResolvedValue(existingBooking);
      prisma.booking.update.mockResolvedValue(cancelledBooking);

      const result = await service.cancel(10, { id: 1, role: 'member' });

      expect(result).toEqual(cancelledBooking);
      expect(prisma.booking.update).toHaveBeenCalledWith({
        where: { id: 10 },
        data: { status: 'cancelled' },
        include: { space: true },
      });
    });

    it('throws ForbiddenException when another member tries to cancel', async () => {
      prisma.booking.findUnique.mockResolvedValue({
        id: 10,
        spaceId: 1,
        userId: 2,
        startTime: new Date('2026-12-10T10:00:00.000Z'),
        endTime: new Date('2026-12-10T11:00:00.000Z'),
        status: 'confirmed',
      });

      await expect(
        service.cancel(10, { id: 1, role: 'member' }),
      ).rejects.toThrow(ForbiddenException);

      expect(prisma.booking.update).not.toHaveBeenCalled();
    });
  });
});

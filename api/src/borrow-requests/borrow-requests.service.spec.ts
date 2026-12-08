import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { BorrowRequestStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  BorrowRequestsService,
  DAILY_FINE_RATE,
  DEFAULT_LOAN_DAYS,
} from './borrow-requests.service';

describe('BorrowRequestsService', () => {
  let service: BorrowRequestsService;
  let prisma: {
    borrowRequest: {
      findFirst: jest.Mock;
      findMany: jest.Mock;
      findUnique: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
    };
  };

  const memberUser = { id: 1, role: 'member' };
  const otherMember = { id: 2, role: 'member' };
  const adminUser = { id: 99, role: 'admin' };

  const baseRequest = {
    id: 1,
    userId: 1,
    bookId: 10,
    status: BorrowRequestStatus.REQUESTED,
    requestedAt: new Date('2026-12-01T10:00:00.000Z'),
    approvedAt: null,
    borrowedAt: null,
    dueDate: null,
    returnedAt: null,
    fineAmount: 0,
    notes: null,
  };

  beforeEach(async () => {
    prisma = {
      borrowRequest: {
        findFirst: jest.fn(),
        findMany: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BorrowRequestsService,
        {
          provide: PrismaService,
          useValue: prisma,
        },
      ],
    }).compile();

    service = module.get<BorrowRequestsService>(BorrowRequestsService);
  });

  describe('calculateFine', () => {
    it('returns 0 when returned on or before dueDate', () => {
      const dueDate = new Date('2026-12-10T12:00:00.000Z');
      expect(
        service.calculateFine(dueDate, new Date('2026-12-10T12:00:00.000Z')),
      ).toBe(0);
      expect(
        service.calculateFine(dueDate, new Date('2026-12-09T12:00:00.000Z')),
      ).toBe(0);
      expect(service.calculateFine(null)).toBe(0);
    });

    it('charges DAILY_FINE_RATE per started overdue day', () => {
      const dueDate = new Date('2026-12-10T12:00:00.000Z');
      // 1 hour late -> 1 day fine
      expect(
        service.calculateFine(dueDate, new Date('2026-12-10T13:00:00.000Z')),
      ).toBe(1 * DAILY_FINE_RATE);
      // 3 full days late -> 3 days fine
      expect(
        service.calculateFine(dueDate, new Date('2026-12-13T12:00:00.000Z')),
      ).toBe(3 * DAILY_FINE_RATE);
    });
  });

  describe('create', () => {
    it('creates a REQUESTED borrow request when no active request exists', async () => {
      prisma.borrowRequest.findFirst.mockResolvedValue(null);
      prisma.borrowRequest.create.mockResolvedValue(baseRequest);

      const result = await service.create(1, { bookId: 10 });

      expect(result).toEqual({
        ...baseRequest,
        isOverdue: false,
        accruedFine: 0,
      });
      expect(prisma.borrowRequest.create).toHaveBeenCalledWith({
        data: {
          userId: 1,
          bookId: 10,
          status: BorrowRequestStatus.REQUESTED,
          notes: undefined,
        },
      });
    });

    it('throws ConflictException when user already has an active request for the book', async () => {
      prisma.borrowRequest.findFirst.mockResolvedValue(baseRequest);

      await expect(service.create(1, { bookId: 10 })).rejects.toThrow(
        ConflictException,
      );
      expect(prisma.borrowRequest.create).not.toHaveBeenCalled();
    });
  });

  describe('approve & reject', () => {
    it('allows admin to approve a REQUESTED request', async () => {
      const approved = {
        ...baseRequest,
        status: BorrowRequestStatus.APPROVED,
        approvedAt: new Date('2026-12-01T12:00:00.000Z'),
      };
      prisma.borrowRequest.findUnique.mockResolvedValue(baseRequest);
      prisma.borrowRequest.update.mockResolvedValue(approved);

      const result = await service.approve(1, adminUser);

      expect(result.status).toBe(BorrowRequestStatus.APPROVED);
      expect(prisma.borrowRequest.update).toHaveBeenCalledWith({
        where: { id: 1 },
        data: {
          status: BorrowRequestStatus.APPROVED,
          approvedAt: expect.any(Date),
        },
      });
    });

    it('throws ForbiddenException when non-admin tries to approve or reject', async () => {
      await expect(service.approve(1, memberUser)).rejects.toThrow(
        ForbiddenException,
      );
      await expect(service.reject(1, memberUser)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('throws BadRequestException when approving a non-REQUESTED request', async () => {
      prisma.borrowRequest.findUnique.mockResolvedValue({
        ...baseRequest,
        status: BorrowRequestStatus.APPROVED,
      });

      await expect(service.approve(1, adminUser)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('allows admin to reject a REQUESTED request with notes', async () => {
      const rejected = {
        ...baseRequest,
        status: BorrowRequestStatus.REJECTED,
        notes: 'No copies available',
      };
      prisma.borrowRequest.findUnique.mockResolvedValue(baseRequest);
      prisma.borrowRequest.update.mockResolvedValue(rejected);

      const result = await service.reject(1, adminUser, {
        notes: 'No copies available',
      });

      expect(result.status).toBe(BorrowRequestStatus.REJECTED);
      expect(result.notes).toBe('No copies available');
    });
  });

  describe('markBorrowed', () => {
    const approvedRequest = {
      ...baseRequest,
      status: BorrowRequestStatus.APPROVED,
      approvedAt: new Date('2026-12-01T12:00:00.000Z'),
    };

    it('transitions APPROVED -> BORROWED with default loan period', async () => {
      prisma.borrowRequest.findUnique.mockResolvedValue(approvedRequest);
      prisma.borrowRequest.update.mockImplementation(async ({ data }) => ({
        ...approvedRequest,
        ...data,
      }));

      const result = await service.markBorrowed(1, adminUser);

      expect(result.status).toBe(BorrowRequestStatus.BORROWED);
      expect(result.borrowedAt).toBeInstanceOf(Date);
      expect(result.dueDate).toBeInstanceOf(Date);
      const diffDays = Math.round(
        (result.dueDate!.getTime() - result.borrowedAt!.getTime()) /
          (24 * 60 * 60 * 1000),
      );
      expect(diffDays).toBe(DEFAULT_LOAN_DAYS);
    });

    it('throws BadRequestException if request is not APPROVED', async () => {
      prisma.borrowRequest.findUnique.mockResolvedValue(baseRequest);

      await expect(service.markBorrowed(1, adminUser)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('throws ForbiddenException for non-admin users', async () => {
      await expect(service.markBorrowed(1, memberUser)).rejects.toThrow(
        ForbiddenException,
      );
    });
  });

  describe('returnBook', () => {
    const dueDate = new Date('2026-12-15T12:00:00.000Z');
    const borrowedRequest = {
      ...baseRequest,
      status: BorrowRequestStatus.BORROWED,
      approvedAt: new Date('2026-12-01T11:00:00.000Z'),
      borrowedAt: new Date('2026-12-01T12:00:00.000Z'),
      dueDate,
    };

    it('returns on time with fineAmount = 0', async () => {
      const returnedAt = new Date('2026-12-14T12:00:00.000Z');
      prisma.borrowRequest.findUnique.mockResolvedValue(borrowedRequest);
      prisma.borrowRequest.update.mockResolvedValue({
        ...borrowedRequest,
        status: BorrowRequestStatus.RETURNED,
        returnedAt,
        fineAmount: 0,
      });

      const result = await service.returnBook(1, adminUser, returnedAt);

      expect(result.status).toBe(BorrowRequestStatus.RETURNED);
      expect(result.fineAmount).toBe(0);
      expect(result.isOverdue).toBe(false);
    });

    it('computes and persists overdue fine when returned after dueDate', async () => {
      const returnedAt = new Date('2026-12-19T12:00:00.000Z'); // 4 days late
      prisma.borrowRequest.findUnique.mockResolvedValue(borrowedRequest);
      prisma.borrowRequest.update.mockImplementation(async ({ data }) => ({
        ...borrowedRequest,
        ...data,
      }));

      const result = await service.returnBook(1, adminUser, returnedAt);

      expect(result.status).toBe(BorrowRequestStatus.RETURNED);
      expect(result.fineAmount).toBe(4 * DAILY_FINE_RATE);
      expect(result.accruedFine).toBe(4 * DAILY_FINE_RATE);
      expect(result.isOverdue).toBe(true);
    });

    it('throws BadRequestException when returning a non-BORROWED request', async () => {
      prisma.borrowRequest.findUnique.mockResolvedValue(baseRequest);

      await expect(service.returnBook(1, adminUser)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('throws ForbiddenException when non-admin attempts return', async () => {
      await expect(service.returnBook(1, memberUser)).rejects.toThrow(
        ForbiddenException,
      );
    });
  });

  describe('cancel & access checks', () => {
    it('allows owner to cancel a REQUESTED request', async () => {
      prisma.borrowRequest.findUnique.mockResolvedValue(baseRequest);
      prisma.borrowRequest.update.mockResolvedValue({
        ...baseRequest,
        status: BorrowRequestStatus.CANCELLED,
      });

      const result = await service.cancel(1, memberUser);
      expect(result.status).toBe(BorrowRequestStatus.CANCELLED);
    });

    it('throws ForbiddenException when another member tries to view or cancel', async () => {
      prisma.borrowRequest.findUnique.mockResolvedValue(baseRequest);

      await expect(service.findOne(1, otherMember)).rejects.toThrow(
        ForbiddenException,
      );
      await expect(service.cancel(1, otherMember)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('throws NotFoundException when borrow request does not exist', async () => {
      prisma.borrowRequest.findUnique.mockResolvedValue(null);

      await expect(service.findOne(999, adminUser)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('scopes findAll to caller id for members', async () => {
      prisma.borrowRequest.findMany.mockResolvedValue([baseRequest]);

      await service.findAll(memberUser, { userId: 999 });

      expect(prisma.borrowRequest.findMany).toHaveBeenCalledWith({
        where: { userId: memberUser.id },
        orderBy: { requestedAt: 'desc' },
        include: {
          book: { select: { id: true, title: true, author: true, isbn: true } },
          user: { select: { id: true, name: true, email: true } },
        },
      });
    });
  });
});

import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { BorrowRequest, BorrowRequestStatus, Book, User } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CheckoutBorrowRequestDto } from './dto/checkout-borrow-request.dto';
import { CreateBorrowRequestDto } from './dto/create-borrow-request.dto';
import { RejectBorrowRequestDto } from './dto/reject-borrow-request.dto';

export interface RequestUser {
  id: number;
  role: string;
}

export interface BorrowRequestFilters {
  userId?: number;
  bookId?: number;
  status?: BorrowRequestStatus;
}

export interface BorrowRequestWithFine extends BorrowRequest {
  isOverdue: boolean;
  accruedFine: number;
  book?: Pick<Book, 'id' | 'title' | 'author' | 'isbn'>;
  user?: Pick<User, 'id' | 'name' | 'email'>;
}

export const DEFAULT_LOAN_DAYS = 14;
export const DAILY_FINE_RATE = 1;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

const ACTIVE_STATUSES: BorrowRequestStatus[] = [
  BorrowRequestStatus.REQUESTED,
  BorrowRequestStatus.APPROVED,
  BorrowRequestStatus.BORROWED,
];

@Injectable()
export class BorrowRequestsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Calculate overdue fine ($1 per started day past dueDate). */
  calculateFine(dueDate: Date | null, referenceDate: Date = new Date()): number {
    if (!dueDate) {
      return 0;
    }

    const overdueMs = referenceDate.getTime() - dueDate.getTime();
    if (overdueMs <= 0) {
      return 0;
    }

    const overdueDays = Math.ceil(overdueMs / MS_PER_DAY);
    return Number((overdueDays * DAILY_FINE_RATE).toFixed(2));
  }

  /** Create a new borrow request in REQUESTED state unless an active request already exists. */
  async create(
    userId: number,
    dto: CreateBorrowRequestDto,
  ): Promise<BorrowRequestWithFine> {
    const existingActive = await this.prisma.borrowRequest.findFirst({
      where: {
        userId,
        bookId: dto.bookId,
        status: { in: ACTIVE_STATUSES },
      },
    });

    if (existingActive) {
      throw new ConflictException(
        'You already have an active borrow request for this book',
      );
    }

    const created = await this.prisma.borrowRequest.create({
      data: {
        userId,
        bookId: dto.bookId,
        status: BorrowRequestStatus.REQUESTED,
        notes: dto.notes,
      },
    });

    return this.enrichWithFine(created);
  }

  /** List borrow requests; non-admins are scoped to their own requests. */
  async findAll(
    user: RequestUser,
    filters: BorrowRequestFilters = {},
  ): Promise<BorrowRequestWithFine[]> {
    const where: BorrowRequestFilters = {};

    if (user.role !== 'admin') {
      where.userId = user.id;
    } else if (filters.userId !== undefined) {
      where.userId = filters.userId;
    }

    if (filters.bookId !== undefined) {
      where.bookId = filters.bookId;
    }

    if (filters.status !== undefined) {
      where.status = filters.status;
    }

    const requests = await this.prisma.borrowRequest.findMany({
      where,
      orderBy: { requestedAt: 'desc' },
      include: {
        book: { select: { id: true, title: true, author: true, isbn: true } },
        user: { select: { id: true, name: true, email: true } },
      },
    });

    return requests.map((request) => this.enrichWithFine(request));
  }

  /** Fetch a single borrow request if owned by the caller or requested by an admin. */
  async findOne(id: number, user: RequestUser): Promise<BorrowRequestWithFine> {
    const request = await this.findByIdOrThrow(id);

    if (request.userId !== user.id && user.role !== 'admin') {
      throw new ForbiddenException(
        'You can only view your own borrow requests',
      );
    }

    return this.enrichWithFine(request);
  }

  /** Admin transition: REQUESTED -> APPROVED. */
  async approve(id: number, user: RequestUser): Promise<BorrowRequestWithFine> {
    this.assertAdmin(user, 'Only admins can approve borrow requests');
    const request = await this.findByIdOrThrow(id);

    if (request.status !== BorrowRequestStatus.REQUESTED) {
      throw new BadRequestException(
        `Cannot approve a borrow request with status ${request.status}`,
      );
    }

    const updated = await this.prisma.borrowRequest.update({
      where: { id },
      data: {
        status: BorrowRequestStatus.APPROVED,
        approvedAt: new Date(),
      },
    });

    return this.enrichWithFine(updated);
  }

  /** Admin transition: REQUESTED -> REJECTED. */
  async reject(
    id: number,
    user: RequestUser,
    dto: RejectBorrowRequestDto = {},
  ): Promise<BorrowRequestWithFine> {
    this.assertAdmin(user, 'Only admins can reject borrow requests');
    const request = await this.findByIdOrThrow(id);

    if (request.status !== BorrowRequestStatus.REQUESTED) {
      throw new BadRequestException(
        `Cannot reject a borrow request with status ${request.status}`,
      );
    }

    const updated = await this.prisma.borrowRequest.update({
      where: { id },
      data: {
        status: BorrowRequestStatus.REJECTED,
        notes: dto.notes ?? request.notes,
      },
    });

    return this.enrichWithFine(updated);
  }

  /** Admin transition: APPROVED -> BORROWED with dueDate computed on the backend. */
  async markBorrowed(
    id: number,
    user: RequestUser,
    dto: CheckoutBorrowRequestDto = {},
  ): Promise<BorrowRequestWithFine> {
    this.assertAdmin(user, 'Only admins can mark books as borrowed');
    const request = await this.findByIdOrThrow(id);

    if (request.status !== BorrowRequestStatus.APPROVED) {
      throw new BadRequestException(
        `Borrow request must be APPROVED before checkout (current status: ${request.status})`,
      );
    }

    const borrowedAt = new Date();
    const dueDate = this.resolveDueDate(borrowedAt, dto);

    const updated = await this.prisma.borrowRequest.update({
      where: { id },
      data: {
        status: BorrowRequestStatus.BORROWED,
        borrowedAt,
        dueDate,
      },
    });

    return this.enrichWithFine(updated);
  }

  /** Admin transition: BORROWED -> RETURNED, computing and persisting any overdue fine. */
  async returnBook(
    id: number,
    user: RequestUser,
    returnedAt: Date = new Date(),
  ): Promise<BorrowRequestWithFine> {
    this.assertAdmin(user, 'Only admins can process book returns');
    const request = await this.findByIdOrThrow(id);

    if (request.status !== BorrowRequestStatus.BORROWED) {
      throw new BadRequestException(
        `Only BORROWED requests can be returned (current status: ${request.status})`,
      );
    }

    const fineAmount = this.calculateFine(request.dueDate, returnedAt);

    const updated = await this.prisma.borrowRequest.update({
      where: { id },
      data: {
        status: BorrowRequestStatus.RETURNED,
        returnedAt,
        fineAmount,
      },
    });

    return this.enrichWithFine(updated);
  }

  /** Owner or admin transition: REQUESTED | APPROVED -> CANCELLED. */
  async cancel(id: number, user: RequestUser): Promise<BorrowRequestWithFine> {
    const request = await this.findByIdOrThrow(id);

    if (request.userId !== user.id && user.role !== 'admin') {
      throw new ForbiddenException(
        'You can only cancel your own borrow requests',
      );
    }

    if (
      request.status !== BorrowRequestStatus.REQUESTED &&
      request.status !== BorrowRequestStatus.APPROVED
    ) {
      throw new BadRequestException(
        `Cannot cancel a borrow request with status ${request.status}`,
      );
    }

    const updated = await this.prisma.borrowRequest.update({
      where: { id },
      data: { status: BorrowRequestStatus.CANCELLED },
    });

    return this.enrichWithFine(updated);
  }

  private async findByIdOrThrow(id: number): Promise<BorrowRequest> {
    const request = await this.prisma.borrowRequest.findUnique({
      where: { id },
    });

    if (!request) {
      throw new NotFoundException(`BorrowRequest #${id} not found`);
    }

    return request;
  }

  private assertAdmin(user: RequestUser, message: string): void {
    if (user.role !== 'admin') {
      throw new ForbiddenException(message);
    }
  }

  private resolveDueDate(borrowedAt: Date, dto: CheckoutBorrowRequestDto): Date {
    if (dto.dueDate) {
      const parsed = new Date(dto.dueDate);
      if (Number.isNaN(parsed.getTime()) || parsed <= borrowedAt) {
        throw new BadRequestException('dueDate must be a valid future date');
      }
      return parsed;
    }

    const loanDays = dto.loanDays ?? DEFAULT_LOAN_DAYS;
    return new Date(borrowedAt.getTime() + loanDays * MS_PER_DAY);
  }

  private enrichWithFine(
    request: BorrowRequest,
    referenceDate: Date = new Date(),
  ): BorrowRequestWithFine {
    const accruedFine =
      request.status === BorrowRequestStatus.RETURNED
        ? request.fineAmount
        : request.status === BorrowRequestStatus.BORROWED
          ? this.calculateFine(request.dueDate, referenceDate)
          : 0;

    return {
      ...request,
      isOverdue: accruedFine > 0,
      accruedFine,
    };
  }
}

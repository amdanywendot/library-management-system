import { ExecutionContext, INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { BorrowRequestStatus } from '@prisma/client';
import request = require('supertest');
import { AppModule } from '../src/app.module';
import { JwtAuthGuard } from '../src/auth/jwt-auth.guard';
import { PrismaService } from '../src/prisma/prisma.service';

interface BorrowRecord {
  id: number;
  userId: number;
  bookId: number;
  status: BorrowRequestStatus;
  requestedAt: Date;
  approvedAt: Date | null;
  borrowedAt: Date | null;
  dueDate: Date | null;
  returnedAt: Date | null;
  fineAmount: number;
  notes: string | null;
}

describe('BorrowRequests (e2e)', () => {
  let app: INestApplication;
  let records: BorrowRecord[];
  let nextId: number;

  const mockPrisma = {
    $connect: jest.fn(async () => undefined),
    $disconnect: jest.fn(async () => undefined),
    space: {
      findMany: jest.fn(async () => []),
      findUnique: jest.fn(async () => null),
    },
    booking: {
      findFirst: jest.fn(async () => null),
      findMany: jest.fn(async () => []),
      findUnique: jest.fn(async () => null),
      create: jest.fn(),
      update: jest.fn(),
    },
    borrowRequest: {
      findFirst: jest.fn(async ({ where }: any) => {
        return (
          records.find((r) => {
            if (where.userId !== undefined && r.userId !== where.userId) {
              return false;
            }
            if (where.bookId !== undefined && r.bookId !== where.bookId) {
              return false;
            }
            if (where.status?.in && !where.status.in.includes(r.status)) {
              return false;
            }
            return true;
          }) ?? null
        );
      }),
      findMany: jest.fn(async ({ where }: any) => {
        return records
          .filter((r) => {
            if (where?.userId !== undefined && r.userId !== where.userId) {
              return false;
            }
            if (where?.bookId !== undefined && r.bookId !== where.bookId) {
              return false;
            }
            if (where?.status !== undefined && r.status !== where.status) {
              return false;
            }
            return true;
          })
          .sort((a, b) => b.requestedAt.getTime() - a.requestedAt.getTime());
      }),
      findUnique: jest.fn(async ({ where }: any) => {
        return records.find((r) => r.id === where.id) ?? null;
      }),
      create: jest.fn(async ({ data }: any) => {
        const created: BorrowRecord = {
          id: nextId++,
          userId: data.userId,
          bookId: data.bookId,
          status: data.status ?? BorrowRequestStatus.REQUESTED,
          requestedAt: new Date(),
          approvedAt: null,
          borrowedAt: null,
          dueDate: null,
          returnedAt: null,
          fineAmount: 0,
          notes: data.notes ?? null,
        };
        records.push(created);
        return created;
      }),
      update: jest.fn(async ({ where, data }: any) => {
        const idx = records.findIndex((r) => r.id === where.id);
        records[idx] = { ...records[idx], ...data };
        return records[idx];
      }),
    },
  };

  beforeEach(async () => {
    records = [];
    nextId = 1;

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(mockPrisma)
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate: (ctx: ExecutionContext) =>
          Boolean(ctx.switchToHttp().getRequest().user),
      })
      .compile();

    app = moduleRef.createNestApplication();
    app.use((req: any, _res: any, next: () => void) => {
      const roleHeader = req.headers['x-test-role'];
      const idHeader = req.headers['x-test-user-id'];
      if (roleHeader || idHeader) {
        req.user = {
          id: idHeader ? Number(idHeader) : 1,
          role: roleHeader ? String(roleHeader) : 'member',
        };
      }
      next();
    });
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
      }),
    );
    await app.init();
  });

  afterEach(async () => {
    await app?.close();
  });

  it('completes REQUESTED -> APPROVED -> BORROWED -> RETURNED lifecycle and calculates overdue fine on backend', async () => {
    const created = await request(app.getHttpServer())
      .post('/borrow-requests')
      .set('x-test-user-id', '1')
      .set('x-test-role', 'member')
      .send({ bookId: 101, notes: 'Need for thesis' })
      .expect(201);

    expect(created.body.status).toBe(BorrowRequestStatus.REQUESTED);
    expect(created.body.fineAmount).toBe(0);
    expect(created.body.isOverdue).toBe(false);

    const requestId = created.body.id;

    // Duplicate active request is blocked with 409 Conflict
    await request(app.getHttpServer())
      .post('/borrow-requests')
      .set('x-test-user-id', '1')
      .set('x-test-role', 'member')
      .send({ bookId: 101 })
      .expect(409);

    // Cannot check out before approval -> 400 Bad Request
    await request(app.getHttpServer())
      .patch(`/borrow-requests/${requestId}/borrow`)
      .set('x-test-user-id', '99')
      .set('x-test-role', 'admin')
      .send({ loanDays: 7 })
      .expect(400);

    // Admin approves
    const approved = await request(app.getHttpServer())
      .patch(`/borrow-requests/${requestId}/approve`)
      .set('x-test-user-id', '99')
      .set('x-test-role', 'admin')
      .expect(200);

    expect(approved.body.status).toBe(BorrowRequestStatus.APPROVED);
    expect(approved.body.approvedAt).toBeTruthy();

    // Admin checks out book
    const borrowed = await request(app.getHttpServer())
      .patch(`/borrow-requests/${requestId}/borrow`)
      .set('x-test-user-id', '99')
      .set('x-test-role', 'admin')
      .send({ loanDays: 7 })
      .expect(200);

    expect(borrowed.body.status).toBe(BorrowRequestStatus.BORROWED);
    expect(borrowed.body.borrowedAt).toBeTruthy();
    expect(borrowed.body.dueDate).toBeTruthy();

    // Simulate 3 days past dueDate to verify live accruedFine and return fine calculation
    records[0].dueDate = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000);

    const liveView = await request(app.getHttpServer())
      .get(`/borrow-requests/${requestId}`)
      .set('x-test-user-id', '1')
      .set('x-test-role', 'member')
      .expect(200);

    expect(liveView.body.isOverdue).toBe(true);
    expect(liveView.body.accruedFine).toBeGreaterThanOrEqual(3);

    const returned = await request(app.getHttpServer())
      .patch(`/borrow-requests/${requestId}/return`)
      .set('x-test-user-id', '99')
      .set('x-test-role', 'admin')
      .expect(200);

    expect(returned.body.status).toBe(BorrowRequestStatus.RETURNED);
    expect(returned.body.returnedAt).toBeTruthy();
    expect(returned.body.fineAmount).toBeGreaterThanOrEqual(3);
    expect(returned.body.isOverdue).toBe(true);

    // Once RETURNED, member can request the same book again
    await request(app.getHttpServer())
      .post('/borrow-requests')
      .set('x-test-user-id', '1')
      .set('x-test-role', 'member')
      .send({ bookId: 101 })
      .expect(201);
  });

  it('returns zero fine when returned on or before dueDate and validates DTOs/missing records', async () => {
    await request(app.getHttpServer())
      .post('/borrow-requests')
      .set('x-test-user-id', '1')
      .set('x-test-role', 'member')
      .send({ bookId: 0 })
      .expect(400);

    await request(app.getHttpServer())
      .get('/borrow-requests/999')
      .set('x-test-user-id', '1')
      .set('x-test-role', 'member')
      .expect(404);

    const created = await request(app.getHttpServer())
      .post('/borrow-requests')
      .set('x-test-user-id', '1')
      .set('x-test-role', 'member')
      .send({ bookId: 202 })
      .expect(201);

    const id = created.body.id;

    await request(app.getHttpServer())
      .patch(`/borrow-requests/${id}/approve`)
      .set('x-test-user-id', '99')
      .set('x-test-role', 'admin')
      .expect(200);

    await request(app.getHttpServer())
      .patch(`/borrow-requests/${id}/borrow`)
      .set('x-test-user-id', '99')
      .set('x-test-role', 'admin')
      .send({ loanDays: 14 })
      .expect(200);

    const returned = await request(app.getHttpServer())
      .patch(`/borrow-requests/${id}/return`)
      .set('x-test-user-id', '99')
      .set('x-test-role', 'admin')
      .expect(200);

    expect(returned.body.fineAmount).toBe(0);
    expect(returned.body.isOverdue).toBe(false);
  });

  it('supports rejection, owner cancellation, and blocks cancelling after checkout', async () => {
    const first = await request(app.getHttpServer())
      .post('/borrow-requests')
      .set('x-test-user-id', '1')
      .set('x-test-role', 'member')
      .send({ bookId: 303 })
      .expect(201);

    const rejected = await request(app.getHttpServer())
      .patch(`/borrow-requests/${first.body.id}/reject`)
      .set('x-test-user-id', '99')
      .set('x-test-role', 'admin')
      .send({ notes: 'Copy reserved for course' })
      .expect(200);

    expect(rejected.body.status).toBe(BorrowRequestStatus.REJECTED);
    expect(rejected.body.notes).toBe('Copy reserved for course');

    const second = await request(app.getHttpServer())
      .post('/borrow-requests')
      .set('x-test-user-id', '1')
      .set('x-test-role', 'member')
      .send({ bookId: 304 })
      .expect(201);

    // Non-owner member cannot cancel -> 403
    await request(app.getHttpServer())
      .patch(`/borrow-requests/${second.body.id}/cancel`)
      .set('x-test-user-id', '2')
      .set('x-test-role', 'member')
      .expect(403);

    // Owner can cancel -> 200
    const cancelled = await request(app.getHttpServer())
      .patch(`/borrow-requests/${second.body.id}/cancel`)
      .set('x-test-user-id', '1')
      .set('x-test-role', 'member')
      .expect(200);

    expect(cancelled.body.status).toBe(BorrowRequestStatus.CANCELLED);

    // Cannot cancel once BORROWED -> 400
    const third = await request(app.getHttpServer())
      .post('/borrow-requests')
      .set('x-test-user-id', '1')
      .set('x-test-role', 'member')
      .send({ bookId: 305 })
      .expect(201);

    await request(app.getHttpServer())
      .patch(`/borrow-requests/${third.body.id}/approve`)
      .set('x-test-user-id', '99')
      .set('x-test-role', 'admin')
      .expect(200);

    await request(app.getHttpServer())
      .patch(`/borrow-requests/${third.body.id}/borrow`)
      .set('x-test-user-id', '99')
      .set('x-test-role', 'admin')
      .send({ loanDays: 7 })
      .expect(200);

    await request(app.getHttpServer())
      .patch(`/borrow-requests/${third.body.id}/cancel`)
      .set('x-test-user-id', '1')
      .set('x-test-role', 'member')
      .expect(400);
  });
});

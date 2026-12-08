import { ExecutionContext, INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { BorrowRequestStatus } from '@prisma/client';
import request = require('supertest');
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PrismaModule } from '../prisma/prisma.module';
import { PrismaService } from '../prisma/prisma.service';
import { BorrowRequestsModule } from './borrow-requests.module';

describe('BorrowRequestsController (HTTP integration)', () => {
  let app: INestApplication;
  let records: any[];
  let nextId: number;

  const mockPrisma = {
    borrowRequest: {
      findFirst: jest.fn(async ({ where }: any) => {
        return (
          records.find((r) => {
            if (where.userId !== undefined && r.userId !== where.userId)
              return false;
            if (where.bookId !== undefined && r.bookId !== where.bookId)
              return false;
            if (where.status?.in && !where.status.in.includes(r.status))
              return false;
            return true;
          }) ?? null
        );
      }),
      findMany: jest.fn(async ({ where }: any) => {
        return records.filter((r) => {
          if (where?.userId !== undefined && r.userId !== where.userId)
            return false;
          if (where?.bookId !== undefined && r.bookId !== where.bookId)
            return false;
          if (where?.status !== undefined && r.status !== where.status)
            return false;
          return true;
        });
      }),
      findUnique: jest.fn(async ({ where }: any) => {
        return records.find((r) => r.id === where.id) ?? null;
      }),
      create: jest.fn(async ({ data }: any) => {
        const created = {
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
      imports: [PrismaModule, BorrowRequestsModule],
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
      new ValidationPipe({ whitelist: true, transform: true }),
    );
    await app.init();
  });

  afterEach(async () => {
    await app?.close();
  });

  it('runs REQUESTED -> APPROVED -> BORROWED -> RETURNED lifecycle with fine calculation', async () => {
    // 1. Member requests a book
    const createRes = await request(app.getHttpServer())
      .post('/borrow-requests')
      .set('x-test-user-id', '1')
      .set('x-test-role', 'member')
      .send({ bookId: 42 })
      .expect(201);

    expect(createRes.body.status).toBe(BorrowRequestStatus.REQUESTED);
    const id = createRes.body.id;

    // Duplicate active request is rejected with 409
    await request(app.getHttpServer())
      .post('/borrow-requests')
      .set('x-test-user-id', '1')
      .set('x-test-role', 'member')
      .send({ bookId: 42 })
      .expect(409);

    // Member cannot approve
    await request(app.getHttpServer())
      .patch(`/borrow-requests/${id}/approve`)
      .set('x-test-user-id', '1')
      .set('x-test-role', 'member')
      .expect(403);

    // 2. Admin approves
    const approveRes = await request(app.getHttpServer())
      .patch(`/borrow-requests/${id}/approve`)
      .set('x-test-user-id', '99')
      .set('x-test-role', 'admin')
      .expect(200);
    expect(approveRes.body.status).toBe(BorrowRequestStatus.APPROVED);

    // 3. Admin checks out book
    const borrowRes = await request(app.getHttpServer())
      .patch(`/borrow-requests/${id}/borrow`)
      .set('x-test-user-id', '99')
      .set('x-test-role', 'admin')
      .send({ loanDays: 7 })
      .expect(200);
    expect(borrowRes.body.status).toBe(BorrowRequestStatus.BORROWED);
    expect(borrowRes.body.dueDate).toBeTruthy();

    // Simulate overdue dueDate (3 days in the past) before return
    records[0].dueDate = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000);

    // 4. Admin processes return and verifies backend fine calculation
    const returnRes = await request(app.getHttpServer())
      .patch(`/borrow-requests/${id}/return`)
      .set('x-test-user-id', '99')
      .set('x-test-role', 'admin')
      .expect(200);

    expect(returnRes.body.status).toBe(BorrowRequestStatus.RETURNED);
    expect(returnRes.body.fineAmount).toBeGreaterThanOrEqual(3);
    expect(returnRes.body.isOverdue).toBe(true);
  });

  it('supports optional query filters on GET /borrow-requests with ValidationPipe transform', async () => {
    await request(app.getHttpServer())
      .post('/borrow-requests')
      .set('x-test-user-id', '1')
      .set('x-test-role', 'member')
      .send({ bookId: 42 })
      .expect(201);

    await request(app.getHttpServer())
      .post('/borrow-requests')
      .set('x-test-user-id', '2')
      .set('x-test-role', 'member')
      .send({ bookId: 43 })
      .expect(201);

    const adminFiltered = await request(app.getHttpServer())
      .get('/borrow-requests?userId=2')
      .set('x-test-user-id', '99')
      .set('x-test-role', 'admin')
      .expect(200);

    expect(adminFiltered.body).toHaveLength(1);
    expect(adminFiltered.body[0].userId).toBe(2);

    const memberAll = await request(app.getHttpServer())
      .get('/borrow-requests')
      .set('x-test-user-id', '1')
      .set('x-test-role', 'member')
      .expect(200);

    expect(memberAll.body).toHaveLength(1);
    expect(memberAll.body[0].userId).toBe(1);
  });
});

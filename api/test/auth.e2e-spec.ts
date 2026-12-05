import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { BorrowRequestStatus } from '@prisma/client';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { AuthModule } from '../src/auth/auth.module';
import { JwtAuthGuard } from '../src/auth/jwt-auth.guard';
import { ROLES_KEY } from '../src/auth/roles.decorator';
import { RolesGuard } from '../src/auth/roles.guard';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Auth & Role Checks (e2e)', () => {
  let app: INestApplication;
  let spaces: Array<{ id: number; name: string; capacity: number; location: string }>;
  let bookings: Array<{
    id: number;
    spaceId: number;
    userId: number;
    startTime: Date;
    endTime: Date;
    status: string;
  }>;
  let borrowRequests: Array<{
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
  }>;

  const mockPrisma = {
    $connect: jest.fn(async () => undefined),
    $disconnect: jest.fn(async () => undefined),
    space: {
      findMany: jest.fn(async () => [...spaces]),
      findUnique: jest.fn(async ({ where }: any) => {
        return spaces.find((s) => s.id === where.id) ?? null;
      }),
    },
    booking: {
      findFirst: jest.fn(async () => null),
      findMany: jest.fn(async ({ where }: any) => {
        return bookings.filter((b) => {
          if (where?.userId !== undefined && b.userId !== where.userId) {
            return false;
          }
          if (where?.spaceId !== undefined && b.spaceId !== where.spaceId) {
            return false;
          }
          return true;
        });
      }),
      findUnique: jest.fn(async ({ where }: any) => {
        return bookings.find((b) => b.id === where.id) ?? null;
      }),
      create: jest.fn(),
      update: jest.fn(async ({ where, data }: any) => {
        const idx = bookings.findIndex((b) => b.id === where.id);
        bookings[idx] = { ...bookings[idx], ...data };
        return {
          ...bookings[idx],
          space: spaces.find((s) => s.id === bookings[idx].spaceId) ?? null,
        };
      }),
    },
    borrowRequest: {
      findFirst: jest.fn(async () => null),
      findMany: jest.fn(async ({ where }: any) => {
        return borrowRequests.filter((r) => {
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
        });
      }),
      findUnique: jest.fn(async ({ where }: any) => {
        return borrowRequests.find((r) => r.id === where.id) ?? null;
      }),
      create: jest.fn(),
      update: jest.fn(async ({ where, data }: any) => {
        const idx = borrowRequests.findIndex((r) => r.id === where.id);
        borrowRequests[idx] = { ...borrowRequests[idx], ...data };
        return borrowRequests[idx];
      }),
    },
  };

  beforeEach(async () => {
    spaces = [
      { id: 1, name: 'Quiet Study Room A', capacity: 6, location: 'Floor 2' },
    ];
    bookings = [
      {
        id: 10,
        spaceId: 1,
        userId: 2,
        startTime: new Date('2026-12-10T10:00:00.000Z'),
        endTime: new Date('2026-12-10T11:00:00.000Z'),
        status: 'confirmed',
      },
    ];
    borrowRequests = [
      {
        id: 1,
        userId: 1,
        bookId: 50,
        status: BorrowRequestStatus.REQUESTED,
        requestedAt: new Date('2026-12-04T10:00:00.000Z'),
        approvedAt: null,
        borrowedAt: null,
        dueDate: null,
        returnedAt: null,
        fineAmount: 0,
        notes: null,
      },
      {
        id: 2,
        userId: 2,
        bookId: 51,
        status: BorrowRequestStatus.REQUESTED,
        requestedAt: new Date('2026-12-04T11:00:00.000Z'),
        approvedAt: null,
        borrowedAt: null,
        dueDate: null,
        returnedAt: null,
        fineAmount: 0,
        notes: null,
      },
    ];

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(mockPrisma)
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

  it('documents current placeholder auth module state (no /auth/register or /auth/login routes yet)', async () => {
    // Once Backend Lead implements AuthModule/JwtAuthGuard/RolesGuard, replace these
    // checks with real JWT register/login and 401 unauthorized token tests.
    expect(AuthModule).toBeDefined();
    expect(JwtAuthGuard).toBeDefined();
    expect(RolesGuard).toBeDefined();
    expect(ROLES_KEY).toBe('roles');

    await request(app.getHttpServer())
      .post('/auth/register')
      .send({ email: 'reader@example.com', password: 'secret' })
      .expect(404);

    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'reader@example.com', password: 'secret' })
      .expect(404);
  });

  it('forbids members and default unauthenticated fallback user from admin borrow-request transitions', async () => {
    // Default fallback user (req.user undefined -> { id: 1, role: 'member' })
    await request(app.getHttpServer())
      .patch('/borrow-requests/1/approve')
      .expect(403);

    await request(app.getHttpServer())
      .patch('/borrow-requests/1/reject')
      .set('x-test-user-id', '1')
      .set('x-test-role', 'member')
      .send({ notes: 'Not allowed' })
      .expect(403);

    await request(app.getHttpServer())
      .patch('/borrow-requests/1/borrow')
      .set('x-test-user-id', '1')
      .set('x-test-role', 'member')
      .send({ loanDays: 7 })
      .expect(403);

    await request(app.getHttpServer())
      .patch('/borrow-requests/1/return')
      .set('x-test-user-id', '1')
      .set('x-test-role', 'member')
      .expect(403);
  });

  it('scopes borrow-request reads for members and allows admin cross-user access', async () => {
    // Member #1 sees only their own request even if querying ?userId=2
    const memberList = await request(app.getHttpServer())
      .get('/borrow-requests?userId=2')
      .set('x-test-user-id', '1')
      .set('x-test-role', 'member')
      .expect(200);

    expect(memberList.body).toHaveLength(1);
    expect(memberList.body[0].userId).toBe(1);

    // Member #1 cannot view Member #2's borrow request directly
    await request(app.getHttpServer())
      .get('/borrow-requests/2')
      .set('x-test-user-id', '1')
      .set('x-test-role', 'member')
      .expect(403);

    // Admin can view all requests and filter by userId=2
    const adminList = await request(app.getHttpServer())
      .get('/borrow-requests?userId=2')
      .set('x-test-user-id', '99')
      .set('x-test-role', 'admin')
      .expect(200);

    expect(adminList.body).toHaveLength(1);
    expect(adminList.body[0].id).toBe(2);

    // Admin can approve Member #2's request
    const approved = await request(app.getHttpServer())
      .patch('/borrow-requests/2/approve')
      .set('x-test-user-id', '99')
      .set('x-test-role', 'admin')
      .expect(200);

    expect(approved.body.status).toBe(BorrowRequestStatus.APPROVED);
  });

  it('enforces member ownership vs admin override on booking cancellation', async () => {
    // Member #1 cannot cancel Member #2's booking -> 403
    await request(app.getHttpServer())
      .patch('/bookings/10/cancel')
      .set('x-test-user-id', '1')
      .set('x-test-role', 'member')
      .expect(403);

    // Admin can cancel Member #2's booking -> 200
    const cancelled = await request(app.getHttpServer())
      .patch('/bookings/10/cancel')
      .set('x-test-user-id', '99')
      .set('x-test-role', 'admin')
      .expect(200);

    expect(cancelled.body.status).toBe('cancelled');
  });
});

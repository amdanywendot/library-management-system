import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { BorrowRequestStatus, Role } from '@prisma/client';
import request = require('supertest');
import { AppModule } from '../src/app.module';
import { AuthModule } from '../src/auth/auth.module';
import { JwtAuthGuard } from '../src/auth/jwt-auth.guard';
import { ROLES_KEY } from '../src/auth/roles.decorator';
import { RolesGuard } from '../src/auth/roles.guard';
import { PrismaService } from '../src/prisma/prisma.service';

interface UserRecord {
  id: number;
  name: string | null;
  email: string;
  passwordHash: string;
  role: Role;
  createdAt: Date;
  updatedAt: Date;
}

describe('Auth & Role Checks (e2e)', () => {
  let app: INestApplication;
  let users: UserRecord[];
  let nextUserId: number;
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

  const sanitizeUser = (user: UserRecord, select?: Record<string, boolean>) => {
    if (!select) {
      return user;
    }
    const result: Record<string, unknown> = {};
    for (const [key, enabled] of Object.entries(select)) {
      if (enabled) {
        result[key] = (user as unknown as Record<string, unknown>)[key];
      }
    }
    return result;
  };

  const mockPrisma = {
    $connect: jest.fn(async () => undefined),
    $disconnect: jest.fn(async () => undefined),
    user: {
      findUnique: jest.fn(async ({ where, select }: any) => {
        const found =
          where.id !== undefined
            ? users.find((u) => u.id === where.id)
            : where.email !== undefined
              ? users.find((u) => u.email === where.email)
              : undefined;
        return found ? sanitizeUser(found, select) : null;
      }),
      create: jest.fn(async ({ data, select }: any) => {
        const now = new Date();
        const created: UserRecord = {
          id: nextUserId++,
          name: data.name ?? null,
          email: data.email,
          passwordHash: data.passwordHash,
          role: data.role ?? Role.member,
          createdAt: now,
          updatedAt: now,
        };
        users.push(created);
        return sanitizeUser(created, select);
      }),
    },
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
    users = [];
    nextUserId = 1;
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

  async function registerAndPromote(
    email: string,
    password: string,
    role: Role = Role.member,
    name?: string,
  ) {
    const res = await request(app.getHttpServer())
      .post('/auth/register')
      .send({ name, email, password })
      .expect(201);

    if (role !== Role.member) {
      const target = users.find((u) => u.id === res.body.user.id);
      if (target) {
        target.role = role;
      }
      const loginRes = await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email, password })
        .expect(200);
      return loginRes.body;
    }

    return res.body;
  }

  it('registers, hashes passwords, logs in, and enforces real JWT authentication on /auth/me', async () => {
    expect(AuthModule).toBeDefined();
    expect(JwtAuthGuard).toBeDefined();
    expect(RolesGuard).toBeDefined();
    expect(ROLES_KEY).toBe('roles');

    // Unauthenticated requests are rejected with 401
    await request(app.getHttpServer()).get('/auth/me').expect(401);
    await request(app.getHttpServer())
      .get('/auth/me')
      .set('Authorization', 'Bearer not-a-valid-jwt')
      .expect(401);

    // Registration rejects invalid inputs and ignores any role escalation attempt
    await request(app.getHttpServer())
      .post('/auth/register')
      .send({ email: 'not-an-email', password: '123' })
      .expect(400);

    const registered = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        name: '  Jane Reader ',
        email: '  Jane@Example.COM ',
        password: 'password123',
        role: 'admin',
      })
      .expect(201);

    expect(registered.body.access_token).toBeTruthy();
    expect(registered.body.user.email).toBe('jane@example.com');
    expect(registered.body.user.name).toBe('Jane Reader');
    expect(registered.body.user.role).toBe('member');
    expect(registered.body.user.passwordHash).toBeUndefined();

    // Duplicate email rejected with 409 Conflict
    await request(app.getHttpServer())
      .post('/auth/register')
      .send({ email: 'jane@example.com', password: 'password123' })
      .expect(409);

    // Wrong password rejected with 401
    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'jane@example.com', password: 'wrong-password' })
      .expect(401);

    // Valid login issues a working JWT for /auth/me
    const loggedIn = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'JANE@example.com', password: 'password123' })
      .expect(200);

    const profile = await request(app.getHttpServer())
      .get('/auth/me')
      .set('Authorization', `Bearer ${loggedIn.body.access_token}`)
      .expect(200);

    expect(profile.body.email).toBe('jane@example.com');
    expect(profile.body.passwordHash).toBeUndefined();
  });

  it('rejects unauthenticated requests and forbids members from admin borrow-request transitions', async () => {
    await request(app.getHttpServer())
      .post('/bookings')
      .send({
        spaceId: 1,
        startTime: '2026-12-10T10:00:00.000Z',
        endTime: '2026-12-10T11:00:00.000Z',
      })
      .expect(401);

    await request(app.getHttpServer())
      .patch('/borrow-requests/1/approve')
      .expect(401);

    const member = await registerAndPromote('member1@example.com', 'password123');

    await request(app.getHttpServer())
      .patch('/borrow-requests/1/reject')
      .set('Authorization', `Bearer ${member.access_token}`)
      .send({ notes: 'Not allowed' })
      .expect(403);

    await request(app.getHttpServer())
      .patch('/borrow-requests/1/borrow')
      .set('Authorization', `Bearer ${member.access_token}`)
      .send({ loanDays: 7 })
      .expect(403);

    await request(app.getHttpServer())
      .patch('/borrow-requests/1/return')
      .set('Authorization', `Bearer ${member.access_token}`)
      .expect(403);
  });

  it('scopes borrow-request reads for members and allows admin cross-user access', async () => {
    const member1 = await registerAndPromote('m1@example.com', 'password123');
    const member2 = await registerAndPromote('m2@example.com', 'password123');
    const admin = await registerAndPromote(
      'admin@example.com',
      'password123',
      Role.admin,
    );

    // Member #1 sees only their own request even if querying ?userId=2
    const memberList = await request(app.getHttpServer())
      .get(`/borrow-requests?userId=${member2.user.id}`)
      .set('Authorization', `Bearer ${member1.access_token}`)
      .expect(200);

    expect(memberList.body).toHaveLength(1);
    expect(memberList.body[0].userId).toBe(member1.user.id);

    // Member #1 cannot view Member #2's borrow request directly
    await request(app.getHttpServer())
      .get('/borrow-requests/2')
      .set('Authorization', `Bearer ${member1.access_token}`)
      .expect(403);

    // Admin can view all requests and filter by userId=2
    const adminList = await request(app.getHttpServer())
      .get('/borrow-requests?userId=2')
      .set('Authorization', `Bearer ${admin.access_token}`)
      .expect(200);

    expect(adminList.body).toHaveLength(1);
    expect(adminList.body[0].id).toBe(2);

    // Admin can approve Member #2's request
    const approved = await request(app.getHttpServer())
      .patch('/borrow-requests/2/approve')
      .set('Authorization', `Bearer ${admin.access_token}`)
      .expect(200);

    expect(approved.body.status).toBe(BorrowRequestStatus.APPROVED);
  });

  it('enforces member ownership vs admin override on booking cancellation', async () => {
    const member1 = await registerAndPromote('owner1@example.com', 'password123');
    const admin = await registerAndPromote(
      'admin2@example.com',
      'password123',
      Role.admin,
    );

    // Member #1 cannot cancel booking #10 owned by userId 2 -> 403
    await request(app.getHttpServer())
      .patch('/bookings/10/cancel')
      .set('Authorization', `Bearer ${member1.access_token}`)
      .expect(403);

    // Admin can cancel userId 2's booking -> 200
    const cancelled = await request(app.getHttpServer())
      .patch('/bookings/10/cancel')
      .set('Authorization', `Bearer ${admin.access_token}`)
      .expect(200);

    expect(cancelled.body.status).toBe('cancelled');
  });
});

import { ExecutionContext, INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request = require('supertest');
import { AppModule } from '../src/app.module';
import { JwtAuthGuard } from '../src/auth/jwt-auth.guard';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Bookings & Spaces (e2e)', () => {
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
  let nextBookingId: number;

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
      findFirst: jest.fn(async ({ where }: any) => {
        return (
          bookings.find((b) => {
            if (where.spaceId !== undefined && b.spaceId !== where.spaceId) {
              return false;
            }
            if (where.status !== undefined && b.status !== where.status) {
              return false;
            }
            if (where.startTime?.lt && !(b.startTime < where.startTime.lt)) {
              return false;
            }
            if (where.endTime?.gt && !(b.endTime > where.endTime.gt)) {
              return false;
            }
            return true;
          }) ?? null
        );
      }),
      findMany: jest.fn(async ({ where }: any) => {
        return bookings
          .filter((b) => {
            if (where?.userId !== undefined && b.userId !== where.userId) {
              return false;
            }
            if (where?.spaceId !== undefined && b.spaceId !== where.spaceId) {
              return false;
            }
            return true;
          })
          .sort((a, b) => a.startTime.getTime() - b.startTime.getTime())
          .map((b) => ({
            ...b,
            space: spaces.find((s) => s.id === b.spaceId) ?? null,
          }));
      }),
      findUnique: jest.fn(async ({ where }: any) => {
        return bookings.find((b) => b.id === where.id) ?? null;
      }),
      create: jest.fn(async ({ data }: any) => {
        const created = {
          id: nextBookingId++,
          spaceId: data.spaceId,
          userId: data.userId,
          startTime: data.startTime,
          endTime: data.endTime,
          status: data.status ?? 'confirmed',
        };
        bookings.push(created);
        return {
          ...created,
          space: spaces.find((s) => s.id === created.spaceId) ?? null,
        };
      }),
      update: jest.fn(async ({ where, data }: any) => {
        const idx = bookings.findIndex((b) => b.id === where.id);
        bookings[idx] = { ...bookings[idx], ...data };
        return {
          ...bookings[idx],
          space: spaces.find((s) => s.id === bookings[idx].spaceId) ?? null,
        };
      }),
    },
  };

  beforeEach(async () => {
    spaces = [
      {
        id: 1,
        name: 'Quiet Study Room A',
        capacity: 6,
        location: 'Floor 2, East Wing',
      },
    ];
    bookings = [];
    nextBookingId = 1;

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

  it('lists spaces and rejects unknown space lookup with 404', async () => {
    const res = await request(app.getHttpServer()).get('/spaces').expect(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].name).toBe('Quiet Study Room A');

    await request(app.getHttpServer()).get('/spaces/999').expect(404);
  });

  it('scopes member booking lists to the authenticated user', async () => {
    const first = await request(app.getHttpServer())
      .post('/bookings')
      .set('x-test-user-id', '1')
      .set('x-test-role', 'member')
      .send({
        spaceId: 1,
        startTime: '2026-12-10T10:00:00.000Z',
        endTime: '2026-12-10T11:00:00.000Z',
      })
      .expect(201);

    await request(app.getHttpServer())
      .post('/bookings')
      .set('x-test-user-id', '2')
      .set('x-test-role', 'member')
      .send({
        spaceId: 1,
        startTime: '2026-12-10T11:00:00.000Z',
        endTime: '2026-12-10T12:00:00.000Z',
      })
      .expect(201);

    const response = await request(app.getHttpServer())
      .get('/bookings?userId=2&spaceId=1')
      .set('x-test-user-id', '1')
      .set('x-test-role', 'member')
      .expect(200);

    expect(response.body).toHaveLength(1);
    expect(response.body[0].id).toBe(first.body.id);
    expect(response.body[0].userId).toBe(1);
  });

  it('serves authenticated personal, space, and admin booking views', async () => {
    const ownBooking = await request(app.getHttpServer())
      .post('/bookings')
      .set('x-test-user-id', '1')
      .set('x-test-role', 'member')
      .send({
        spaceId: 1,
        startTime: '2026-12-12T10:00:00.000Z',
        endTime: '2026-12-12T11:00:00.000Z',
      })
      .expect(201);

    await request(app.getHttpServer())
      .post('/bookings')
      .set('x-test-user-id', '2')
      .set('x-test-role', 'member')
      .send({
        spaceId: 1,
        startTime: '2026-12-12T11:00:00.000Z',
        endTime: '2026-12-12T12:00:00.000Z',
      })
      .expect(201);

    const personal = await request(app.getHttpServer())
      .get('/bookings/me')
      .set('x-test-user-id', '1')
      .set('x-test-role', 'member')
      .expect(200);

    expect(personal.body).toHaveLength(1);
    expect(personal.body[0].id).toBe(ownBooking.body.id);

    const bySpace = await request(app.getHttpServer())
      .get('/bookings/space/1')
      .set('x-test-user-id', '1')
      .set('x-test-role', 'member')
      .expect(200);

    expect(bySpace.body).toHaveLength(2);
    expect(bySpace.body.every((booking) => booking.space.id === 1)).toBe(true);

    const allBookings = await request(app.getHttpServer())
      .get('/bookings?spaceId=1')
      .set('x-test-user-id', '99')
      .set('x-test-role', 'admin')
      .expect(200);

    expect(allBookings.body).toHaveLength(2);
  });

  it('creates bookings, rejects overlapping conflicts with 409, and allows back-to-back slots', async () => {
    const first = await request(app.getHttpServer())
      .post('/bookings')
      .set('x-test-user-id', '1')
      .set('x-test-role', 'member')
      .send({
        spaceId: 1,
        startTime: '2026-12-10T10:00:00.000Z',
        endTime: '2026-12-10T12:00:00.000Z',
      })
      .expect(201);

    expect(first.body.status).toBe('confirmed');

    // Overlapping request returns 409 Conflict
    await request(app.getHttpServer())
      .post('/bookings')
      .set('x-test-user-id', '2')
      .set('x-test-role', 'member')
      .send({
        spaceId: 1,
        startTime: '2026-12-10T11:00:00.000Z',
        endTime: '2026-12-10T13:00:00.000Z',
      })
      .expect(409);

    // Back-to-back slot succeeds
    const backToBack = await request(app.getHttpServer())
      .post('/bookings')
      .set('x-test-user-id', '2')
      .set('x-test-role', 'member')
      .send({
        spaceId: 1,
        startTime: '2026-12-10T12:00:00.000Z',
        endTime: '2026-12-10T14:00:00.000Z',
      })
      .expect(201);

    expect(backToBack.body.id).not.toBe(first.body.id);
  });

  it('validates booking query parameters, payloads, and time windows', async () => {
    // Missing required fields -> 400
    await request(app.getHttpServer())
      .post('/bookings')
      .set('x-test-user-id', '1')
      .set('x-test-role', 'member')
      .send({ spaceId: 1 })
      .expect(400);

    // endTime <= startTime -> 400
    await request(app.getHttpServer())
      .post('/bookings')
      .set('x-test-user-id', '1')
      .set('x-test-role', 'member')
      .send({
        spaceId: 1,
        startTime: '2026-12-10T12:00:00.000Z',
        endTime: '2026-12-10T12:00:00.000Z',
      })
      .expect(400);

    // Non-existent space -> 404
    await request(app.getHttpServer())
      .post('/bookings')
      .set('x-test-user-id', '1')
      .set('x-test-role', 'member')
      .send({
        spaceId: 999,
        startTime: '2026-12-10T10:00:00.000Z',
        endTime: '2026-12-10T11:00:00.000Z',
      })
      .expect(404);
  });

  it('enforces ownership/admin role on cancel and frees the slot for re-booking', async () => {
    const created = await request(app.getHttpServer())
      .post('/bookings')
      .set('x-test-user-id', '1')
      .set('x-test-role', 'member')
      .send({
        spaceId: 1,
        startTime: '2026-12-11T10:00:00.000Z',
        endTime: '2026-12-11T12:00:00.000Z',
      })
      .expect(201);

    const bookingId = created.body.id;

    // Another member cannot cancel -> 403 Forbidden
    await request(app.getHttpServer())
      .patch(`/bookings/${bookingId}/cancel`)
      .set('x-test-user-id', '2')
      .set('x-test-role', 'member')
      .expect(403);

    // Admin can cancel another user's booking -> 200
    const cancelled = await request(app.getHttpServer())
      .patch(`/bookings/${bookingId}/cancel`)
      .set('x-test-user-id', '99')
      .set('x-test-role', 'admin')
      .expect(200);

    expect(cancelled.body.status).toBe('cancelled');

    // Re-booking the cancelled slot now succeeds -> 201
    await request(app.getHttpServer())
      .post('/bookings')
      .set('x-test-user-id', '2')
      .set('x-test-role', 'member')
      .send({
        spaceId: 1,
        startTime: '2026-12-11T10:00:00.000Z',
        endTime: '2026-12-11T12:00:00.000Z',
      })
      .expect(201);
  });
});

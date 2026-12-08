import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request = require('supertest');
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

interface GenreRecord {
  id: number;
  name: string;
}

interface BookRecord {
  id: number;
  title: string;
  author: string;
  isbn: string;
  description: string | null;
  publishedYear: number | null;
  totalCopies: number;
  availableCopies: number;
  genreId: number;
  createdAt: Date;
  updatedAt: Date;
}

describe('Books & Genres (e2e)', () => {
  let app: INestApplication;
  let jwtService: JwtService;
  let genres: GenreRecord[];
  let books: BookRecord[];
  let nextGenreId: number;
  let nextBookId: number;
  let adminToken: string;
  let memberToken: string;

  const withGenre = (book: BookRecord) => ({
    ...book,
    genre: genres.find((g) => g.id === book.genreId) ?? null,
  });

  const mockPrisma = {
    $connect: jest.fn(async () => undefined),
    $disconnect: jest.fn(async () => undefined),
    genre: {
      findMany: jest.fn(async () =>
        [...genres].sort((a, b) => a.name.localeCompare(b.name)),
      ),
      findUnique: jest.fn(async ({ where }: any) => {
        if (where.id !== undefined) {
          return genres.find((g) => g.id === where.id) ?? null;
        }
        if (where.name !== undefined) {
          return genres.find((g) => g.name === where.name) ?? null;
        }
        return null;
      }),
      create: jest.fn(async ({ data }: any) => {
        const created: GenreRecord = { id: nextGenreId++, name: data.name };
        genres.push(created);
        return created;
      }),
    },
    book: {
      findMany: jest.fn(async ({ where }: any) => {
        return books
          .filter((book) => {
            if (where?.genreId !== undefined && book.genreId !== where.genreId) {
              return false;
            }
            if (Array.isArray(where?.OR)) {
              const matchesAny = where.OR.some((clause: any) => {
                if (clause.title?.contains) {
                  return book.title
                    .toLowerCase()
                    .includes(clause.title.contains.toLowerCase());
                }
                if (clause.author?.contains) {
                  return book.author
                    .toLowerCase()
                    .includes(clause.author.contains.toLowerCase());
                }
                if (clause.isbn?.contains) {
                  return book.isbn
                    .toLowerCase()
                    .includes(clause.isbn.contains.toLowerCase());
                }
                return false;
              });
              if (!matchesAny) {
                return false;
              }
            }
            return true;
          })
          .sort((a, b) => a.id - b.id)
          .map(withGenre);
      }),
      findUnique: jest.fn(async ({ where }: any) => {
        const match =
          where.id !== undefined
            ? books.find((b) => b.id === where.id)
            : where.isbn !== undefined
              ? books.find((b) => b.isbn === where.isbn)
              : undefined;
        return match ? withGenre(match) : null;
      }),
      create: jest.fn(async ({ data }: any) => {
        const now = new Date();
        const created: BookRecord = {
          id: nextBookId++,
          title: data.title,
          author: data.author,
          isbn: data.isbn,
          description: data.description ?? null,
          publishedYear: data.publishedYear ?? null,
          totalCopies: data.totalCopies ?? 1,
          availableCopies: data.availableCopies ?? 1,
          genreId: data.genreId,
          createdAt: now,
          updatedAt: now,
        };
        books.push(created);
        return withGenre(created);
      }),
      update: jest.fn(async ({ where, data }: any) => {
        const idx = books.findIndex((b) => b.id === where.id);
        books[idx] = { ...books[idx], ...data, updatedAt: new Date() };
        return withGenre(books[idx]);
      }),
      delete: jest.fn(async ({ where }: any) => {
        const idx = books.findIndex((b) => b.id === where.id);
        const [deleted] = books.splice(idx, 1);
        return withGenre(deleted);
      }),
    },
  };

  beforeEach(async () => {
    genres = [
      { id: 1, name: 'Computer Science' },
      { id: 2, name: 'Fiction' },
    ];
    books = [
      {
        id: 1,
        title: 'Clean Code',
        author: 'Robert C. Martin',
        isbn: '978-0132350884',
        description: 'A handbook of agile software craftsmanship.',
        publishedYear: 2008,
        totalCopies: 4,
        availableCopies: 3,
        genreId: 1,
        createdAt: new Date('2026-12-01T10:00:00.000Z'),
        updatedAt: new Date('2026-12-01T10:00:00.000Z'),
      },
      {
        id: 2,
        title: 'The Dispossessed',
        author: 'Ursula K. Le Guin',
        isbn: '978-0061054884',
        description: 'An ambiguous utopia.',
        publishedYear: 1974,
        totalCopies: 2,
        availableCopies: 0,
        genreId: 2,
        createdAt: new Date('2026-12-01T11:00:00.000Z'),
        updatedAt: new Date('2026-12-01T11:00:00.000Z'),
      },
    ];
    nextGenreId = 3;
    nextBookId = 3;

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

    jwtService = moduleRef.get(JwtService);
    adminToken = await jwtService.signAsync({
      sub: 99,
      email: 'admin@library.local',
      role: 'admin',
    });
    memberToken = await jwtService.signAsync({
      sub: 1,
      email: 'member@library.local',
      role: 'member',
    });
  });

  afterEach(async () => {
    await app?.close();
  });

  it('lists genres and filters books by search query and genreId', async () => {
    const genresRes = await request(app.getHttpServer())
      .get('/genres')
      .expect(200);
    expect(genresRes.body.map((g: GenreRecord) => g.name)).toEqual([
      'Computer Science',
      'Fiction',
    ]);

    const allBooks = await request(app.getHttpServer())
      .get('/books')
      .expect(200);
    expect(allBooks.body).toHaveLength(2);

    const byAuthor = await request(app.getHttpServer())
      .get('/books?search=le%20guin')
      .expect(200);
    expect(byAuthor.body).toHaveLength(1);
    expect(byAuthor.body[0].title).toBe('The Dispossessed');

    const byIsbn = await request(app.getHttpServer())
      .get('/books?search=0132350884&genreId=1')
      .expect(200);
    expect(byIsbn.body).toHaveLength(1);
    expect(byIsbn.body[0].title).toBe('Clean Code');

    await request(app.getHttpServer()).get('/books/999').expect(404);
  });

  it('enforces admin-only catalog and genre writes with 401/403', async () => {
    await request(app.getHttpServer())
      .post('/genres')
      .send({ name: 'History' })
      .expect(401);

    await request(app.getHttpServer())
      .post('/genres')
      .set('Authorization', `Bearer ${memberToken}`)
      .send({ name: 'History' })
      .expect(403);

    await request(app.getHttpServer())
      .post('/books')
      .set('Authorization', `Bearer ${memberToken}`)
      .send({
        title: 'Refactoring',
        author: 'Martin Fowler',
        isbn: '978-0134757599',
        genreId: 1,
      })
      .expect(403);

    await request(app.getHttpServer())
      .delete('/books/1')
      .set('Authorization', `Bearer ${memberToken}`)
      .expect(403);
  });

  it('supports admin genre creation and book CRUD with invariant checks', async () => {
    const newGenre = await request(app.getHttpServer())
      .post('/genres')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Architecture' })
      .expect(201);
    expect(newGenre.body.name).toBe('Architecture');

    // Duplicate genre rejected with 409
    await request(app.getHttpServer())
      .post('/genres')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Architecture' })
      .expect(409);

    // availableCopies > totalCopies rejected with 400
    await request(app.getHttpServer())
      .post('/books')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Refactoring',
        author: 'Martin Fowler',
        isbn: '978-0134757599',
        genreId: newGenre.body.id,
        totalCopies: 2,
        availableCopies: 5,
      })
      .expect(400);

    // Duplicate ISBN rejected with 409
    await request(app.getHttpServer())
      .post('/books')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Duplicate ISBN',
        author: 'Someone',
        isbn: '978-0132350884',
        genreId: 1,
      })
      .expect(409);

    // Valid creation succeeds
    const created = await request(app.getHttpServer())
      .post('/books')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Designing Data-Intensive Applications',
        author: 'Martin Kleppmann',
        isbn: '978-1449373320',
        publishedYear: 2017,
        totalCopies: 3,
        availableCopies: 3,
        genreId: 1,
      })
      .expect(201);

    expect(created.body.genre.name).toBe('Computer Science');

    // Cannot update totalCopies below availableCopies
    await request(app.getHttpServer())
      .patch(`/books/${created.body.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ totalCopies: 1 })
      .expect(400);

    const updated = await request(app.getHttpServer())
      .patch(`/books/${created.body.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ availableCopies: 2, totalCopies: 4 })
      .expect(200);
    expect(updated.body.availableCopies).toBe(2);
    expect(updated.body.totalCopies).toBe(4);

    await request(app.getHttpServer())
      .delete(`/books/${created.body.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .get(`/books/${created.body.id}`)
      .expect(404);
  });
});

import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service';
import { BooksService } from './books.service';

describe('BooksService', () => {
  let service: BooksService;
  let prisma: {
    book: {
      findMany: jest.Mock;
      findUnique: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      delete: jest.Mock;
    };
    genre: {
      findUnique: jest.Mock;
    };
  };

  const mockGenre = { id: 1, name: 'Computer Science' };
  const mockBook = {
    id: 10,
    title: 'Clean Code',
    author: 'Robert C. Martin',
    isbn: '978-0132350884',
    description: 'A handbook of agile software craftsmanship',
    publishedYear: 2008,
    totalCopies: 3,
    availableCopies: 2,
    genreId: 1,
    genre: mockGenre,
    createdAt: new Date('2026-12-06T10:00:00.000Z'),
    updatedAt: new Date('2026-12-06T10:00:00.000Z'),
  };

  beforeEach(async () => {
    prisma = {
      book: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      genre: {
        findUnique: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BooksService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get<BooksService>(BooksService);
  });

  describe('findAll', () => {
    it('lists all books with genre included', async () => {
      prisma.book.findMany.mockResolvedValue([mockBook]);

      const result = await service.findAll();

      expect(result).toEqual([mockBook]);
      expect(prisma.book.findMany).toHaveBeenCalledWith({
        where: {},
        include: { genre: true },
        orderBy: { id: 'asc' },
      });
    });

    it('filters by genreId and case-insensitive search across title, author, and isbn', async () => {
      prisma.book.findMany.mockResolvedValue([mockBook]);

      await service.findAll({ search: '  clean ', genreId: 1 });

      expect(prisma.book.findMany).toHaveBeenCalledWith({
        where: {
          genreId: 1,
          OR: [
            { title: { contains: 'clean', mode: 'insensitive' } },
            { author: { contains: 'clean', mode: 'insensitive' } },
            { isbn: { contains: 'clean', mode: 'insensitive' } },
          ],
        },
        include: { genre: true },
        orderBy: { id: 'asc' },
      });
    });
  });

  describe('findOne', () => {
    it('returns the matching book with genre', async () => {
      prisma.book.findUnique.mockResolvedValue(mockBook);

      const result = await service.findOne(10);

      expect(result).toEqual(mockBook);
      expect(prisma.book.findUnique).toHaveBeenCalledWith({
        where: { id: 10 },
        include: { genre: true },
      });
    });

    it('throws NotFoundException when book does not exist', async () => {
      prisma.book.findUnique.mockResolvedValue(null);

      await expect(service.findOne(999)).rejects.toThrow(NotFoundException);
    });
  });

  describe('create', () => {
    it('creates a book when genre exists, ISBN is unique, and copy counts are valid', async () => {
      prisma.genre.findUnique.mockResolvedValue(mockGenre);
      prisma.book.findUnique.mockResolvedValue(null);
      prisma.book.create.mockResolvedValue(mockBook);

      const result = await service.create({
        title: ' Clean Code ',
        author: ' Robert C. Martin ',
        isbn: ' 978-0132350884 ',
        genreId: 1,
        totalCopies: 3,
        availableCopies: 2,
      });

      expect(result).toEqual(mockBook);
      expect(prisma.book.create).toHaveBeenCalledWith({
        data: {
          title: 'Clean Code',
          author: 'Robert C. Martin',
          isbn: '978-0132350884',
          description: undefined,
          publishedYear: undefined,
          totalCopies: 3,
          availableCopies: 2,
          genreId: 1,
        },
        include: { genre: true },
      });
    });

    it('defaults totalCopies and availableCopies to 1 when omitted', async () => {
      prisma.genre.findUnique.mockResolvedValue(mockGenre);
      prisma.book.findUnique.mockResolvedValue(null);
      prisma.book.create.mockResolvedValue({
        ...mockBook,
        totalCopies: 1,
        availableCopies: 1,
      });

      await service.create({
        title: 'Clean Code',
        author: 'Robert C. Martin',
        isbn: '978-0132350884',
        genreId: 1,
      });

      expect(prisma.book.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            totalCopies: 1,
            availableCopies: 1,
          }),
        }),
      );
    });

    it('throws NotFoundException when genre does not exist', async () => {
      prisma.genre.findUnique.mockResolvedValue(null);

      await expect(
        service.create({
          title: 'Clean Code',
          author: 'Robert C. Martin',
          isbn: '978-0132350884',
          genreId: 99,
        }),
      ).rejects.toThrow(NotFoundException);

      expect(prisma.book.create).not.toHaveBeenCalled();
    });

    it('throws ConflictException when ISBN already exists', async () => {
      prisma.genre.findUnique.mockResolvedValue(mockGenre);
      prisma.book.findUnique.mockResolvedValue(mockBook);

      await expect(
        service.create({
          title: 'Clean Code',
          author: 'Robert C. Martin',
          isbn: '978-0132350884',
          genreId: 1,
        }),
      ).rejects.toThrow(ConflictException);

      expect(prisma.book.create).not.toHaveBeenCalled();
    });

    it('throws BadRequestException when availableCopies exceeds totalCopies', async () => {
      prisma.genre.findUnique.mockResolvedValue(mockGenre);
      prisma.book.findUnique.mockResolvedValue(null);

      await expect(
        service.create({
          title: 'Clean Code',
          author: 'Robert C. Martin',
          isbn: '978-0132350884',
          genreId: 1,
          totalCopies: 2,
          availableCopies: 5,
        }),
      ).rejects.toThrow(BadRequestException);

      expect(prisma.book.create).not.toHaveBeenCalled();
    });
  });

  describe('update', () => {
    it('updates valid fields on an existing book', async () => {
      const updated = { ...mockBook, title: 'Clean Architecture', totalCopies: 5 };
      prisma.book.findUnique.mockResolvedValue(mockBook);
      prisma.book.update.mockResolvedValue(updated);

      const result = await service.update(10, {
        title: 'Clean Architecture',
        totalCopies: 5,
      });

      expect(result).toEqual(updated);
      expect(prisma.book.update).toHaveBeenCalledWith({
        where: { id: 10 },
        data: {
          title: 'Clean Architecture',
          totalCopies: 5,
        },
        include: { genre: true },
      });
    });

    it('throws NotFoundException when updating a non-existent book', async () => {
      prisma.book.findUnique.mockResolvedValue(null);

      await expect(service.update(999, { title: 'Updated' })).rejects.toThrow(
        NotFoundException,
      );
    });

    it('throws ConflictException when updating to a duplicate ISBN', async () => {
      prisma.book.findUnique
        .mockResolvedValueOnce(mockBook)
        .mockResolvedValueOnce({ ...mockBook, id: 11, isbn: '978-9999999999' });

      await expect(
        service.update(10, { isbn: '978-9999999999' }),
      ).rejects.toThrow(ConflictException);

      expect(prisma.book.update).not.toHaveBeenCalled();
    });

    it('throws BadRequestException when updated copy counts become invalid', async () => {
      prisma.book.findUnique.mockResolvedValue(mockBook); // total=3, available=2

      await expect(service.update(10, { totalCopies: 1 })).rejects.toThrow(
        BadRequestException,
      );

      expect(prisma.book.update).not.toHaveBeenCalled();
    });
  });

  describe('remove', () => {
    it('deletes an existing book', async () => {
      prisma.book.findUnique.mockResolvedValue(mockBook);
      prisma.book.delete.mockResolvedValue(mockBook);

      const result = await service.remove(10);

      expect(result).toEqual(mockBook);
      expect(prisma.book.delete).toHaveBeenCalledWith({
        where: { id: 10 },
        include: { genre: true },
      });
    });

    it('throws NotFoundException when removing a non-existent book', async () => {
      prisma.book.findUnique.mockResolvedValue(null);

      await expect(service.remove(999)).rejects.toThrow(NotFoundException);
      expect(prisma.book.delete).not.toHaveBeenCalled();
    });
  });
});

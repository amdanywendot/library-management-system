import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateBookDto } from './dto/create-book.dto';
import { ListBooksQueryDto } from './dto/list-books-query.dto';
import { UpdateBookDto } from './dto/update-book.dto';

@Injectable()
export class BooksService {
  constructor(private readonly prisma: PrismaService) {}

  /** List books with optional case-insensitive search and genre filtering. */
  async findAll(query: ListBooksQueryDto = {}) {
    const where: Prisma.BookWhereInput = {};

    if (query.genreId !== undefined) {
      where.genreId = query.genreId;
    }

    const search = query.search?.trim();
    if (search) {
      where.OR = [
        { title: { contains: search, mode: 'insensitive' } },
        { author: { contains: search, mode: 'insensitive' } },
        { isbn: { contains: search, mode: 'insensitive' } },
      ];
    }

    return this.prisma.book.findMany({
      where,
      include: { genre: true },
      orderBy: { id: 'asc' },
    });
  }

  /** Fetch a single book by id (with genre) or throw NotFoundException. */
  async findOne(id: number) {
    const book = await this.prisma.book.findUnique({
      where: { id },
      include: { genre: true },
    });

    if (!book) {
      throw new NotFoundException(`Book #${id} not found`);
    }

    return book;
  }

  /** Admin: create a new book after verifying genre existence, ISBN uniqueness, and copy counts. */
  async create(dto: CreateBookDto) {
    await this.ensureGenreExists(dto.genreId);

    const isbn = dto.isbn.trim();
    const existingIsbn = await this.prisma.book.findUnique({
      where: { isbn },
    });
    if (existingIsbn) {
      throw new ConflictException(`Book with ISBN "${isbn}" already exists`);
    }

    const totalCopies = dto.totalCopies ?? 1;
    const availableCopies = dto.availableCopies ?? totalCopies;
    this.validateCopyCounts(availableCopies, totalCopies);

    return this.prisma.book.create({
      data: {
        title: dto.title.trim(),
        author: dto.author.trim(),
        isbn,
        description: dto.description?.trim(),
        publishedYear: dto.publishedYear,
        totalCopies,
        availableCopies,
        genreId: dto.genreId,
      },
      include: { genre: true },
    });
  }

  /** Admin: update an existing book's metadata, genre, or inventory counts. */
  async update(id: number, dto: UpdateBookDto) {
    const existing = await this.findOne(id);

    if (dto.genreId !== undefined && dto.genreId !== existing.genreId) {
      await this.ensureGenreExists(dto.genreId);
    }

    const nextIsbn = dto.isbn !== undefined ? dto.isbn.trim() : undefined;
    if (nextIsbn !== undefined && nextIsbn !== existing.isbn) {
      const duplicate = await this.prisma.book.findUnique({
        where: { isbn: nextIsbn },
      });
      if (duplicate) {
        throw new ConflictException(
          `Book with ISBN "${nextIsbn}" already exists`,
        );
      }
    }

    const totalCopies = dto.totalCopies ?? existing.totalCopies;
    const availableCopies = dto.availableCopies ?? existing.availableCopies;
    this.validateCopyCounts(availableCopies, totalCopies);

    return this.prisma.book.update({
      where: { id },
      data: {
        ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
        ...(dto.author !== undefined ? { author: dto.author.trim() } : {}),
        ...(nextIsbn !== undefined ? { isbn: nextIsbn } : {}),
        ...(dto.description !== undefined
          ? { description: dto.description.trim() }
          : {}),
        ...(dto.publishedYear !== undefined
          ? { publishedYear: dto.publishedYear }
          : {}),
        ...(dto.totalCopies !== undefined ? { totalCopies } : {}),
        ...(dto.availableCopies !== undefined ? { availableCopies } : {}),
        ...(dto.genreId !== undefined ? { genreId: dto.genreId } : {}),
      },
      include: { genre: true },
    });
  }

  /** Admin: delete a book by id. */
  async remove(id: number) {
    await this.findOne(id);
    return this.prisma.book.delete({
      where: { id },
      include: { genre: true },
    });
  }

  private async ensureGenreExists(genreId: number): Promise<void> {
    const genre = await this.prisma.genre.findUnique({
      where: { id: genreId },
    });

    if (!genre) {
      throw new NotFoundException(`Genre #${genreId} not found`);
    }
  }

  private validateCopyCounts(
    availableCopies: number,
    totalCopies: number,
  ): void {
    if (availableCopies > totalCopies) {
      throw new BadRequestException(
        'availableCopies cannot exceed totalCopies',
      );
    }
  }
}

import { ConflictException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateGenreDto } from './dto/create-genre.dto';

@Injectable()
export class GenresService {
  constructor(private readonly prisma: PrismaService) {}

  /** List all genres ordered alphabetically by name. */
  async findAll() {
    return this.prisma.genre.findMany({
      orderBy: { name: 'asc' },
    });
  }

  /** Create a new genre (admin only), rejecting duplicate names. */
  async create(dto: CreateGenreDto) {
    const name = dto.name.trim();
    const existing = await this.prisma.genre.findUnique({
      where: { name },
    });

    if (existing) {
      throw new ConflictException(`Genre "${name}" already exists`);
    }

    return this.prisma.genre.create({
      data: { name },
    });
  }
}

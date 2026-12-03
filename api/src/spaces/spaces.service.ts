import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class SpacesService {
  constructor(private readonly prisma: PrismaService) {}

  /** List all study spaces ordered by id. */
  async findAll() {
    return this.prisma.space.findMany({
      orderBy: { id: 'asc' },
    });
  }

  /** Find a single space by id or throw NotFoundException. */
  async findOne(id: number) {
    const space = await this.prisma.space.findUnique({
      where: { id },
    });

    if (!space) {
      throw new NotFoundException(`Space #${id} not found`);
    }

    return space;
  }
}

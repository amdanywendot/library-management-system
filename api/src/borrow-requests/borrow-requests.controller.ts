import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { BorrowRequestsService } from './borrow-requests.service';
import { CheckoutBorrowRequestDto } from './dto/checkout-borrow-request.dto';
import { CreateBorrowRequestDto } from './dto/create-borrow-request.dto';
import { ListBorrowRequestsQueryDto } from './dto/list-borrow-requests-query.dto';
import { RejectBorrowRequestDto } from './dto/reject-borrow-request.dto';

@Controller('borrow-requests')
@UseGuards(JwtAuthGuard, RolesGuard)
export class BorrowRequestsController {
  constructor(
    private readonly borrowRequestsService: BorrowRequestsService,
  ) {}

  @Post()
  create(@Req() req: any, @Body() dto: CreateBorrowRequestDto) {
    return this.borrowRequestsService.create(req.user.id, dto);
  }

  @Get()
  findAll(@Req() req: any, @Query() query: ListBorrowRequestsQueryDto) {
    return this.borrowRequestsService.findAll(req.user, query);
  }

  @Get('me')
  findMyRequests(@Req() req: any) {
    return this.borrowRequestsService.findAll({
      id: req.user.id,
      role: 'member',
    });
  }

  @Get(':id')
  findOne(@Req() req: any, @Param('id', ParseIntPipe) id: number) {
    return this.borrowRequestsService.findOne(id, req.user);
  }

  @Patch(':id/approve')
  @Roles(Role.admin)
  approve(@Req() req: any, @Param('id', ParseIntPipe) id: number) {
    return this.borrowRequestsService.approve(id, req.user);
  }

  @Patch(':id/reject')
  @Roles(Role.admin)
  reject(
    @Req() req: any,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: RejectBorrowRequestDto,
  ) {
    return this.borrowRequestsService.reject(id, req.user, dto);
  }

  @Patch(':id/borrow')
  @Roles(Role.admin)
  markBorrowed(
    @Req() req: any,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CheckoutBorrowRequestDto,
  ) {
    return this.borrowRequestsService.markBorrowed(id, req.user, dto);
  }

  @Patch(':id/return')
  @Roles(Role.admin)
  returnBook(@Req() req: any, @Param('id', ParseIntPipe) id: number) {
    return this.borrowRequestsService.returnBook(id, req.user);
  }

  @Patch(':id/cancel')
  cancel(@Req() req: any, @Param('id', ParseIntPipe) id: number) {
    return this.borrowRequestsService.cancel(id, req.user);
  }
}

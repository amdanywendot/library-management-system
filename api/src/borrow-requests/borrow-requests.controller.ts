import {
  Body,
  Controller,
  Get,
  Param,
  ParseEnumPipe,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { BorrowRequestStatus } from '@prisma/client';
import {
  BorrowRequestsService,
  RequestUser,
} from './borrow-requests.service';
import { CheckoutBorrowRequestDto } from './dto/checkout-borrow-request.dto';
import { CreateBorrowRequestDto } from './dto/create-borrow-request.dto';
import { RejectBorrowRequestDto } from './dto/reject-borrow-request.dto';

@Controller('borrow-requests')
export class BorrowRequestsController {
  constructor(
    private readonly borrowRequestsService: BorrowRequestsService,
  ) {}

  @Post()
  create(@Req() req: any, @Body() dto: CreateBorrowRequestDto) {
    const user = this.resolveUser(req);
    return this.borrowRequestsService.create(user.id, dto);
  }

  @Get()
  findAll(
    @Req() req: any,
    @Query('userId', new ParseIntPipe({ optional: true })) userId?: number,
    @Query('bookId', new ParseIntPipe({ optional: true })) bookId?: number,
    @Query('status', new ParseEnumPipe(BorrowRequestStatus, { optional: true }))
    status?: BorrowRequestStatus,
  ) {
    const user = this.resolveUser(req);
    return this.borrowRequestsService.findAll(user, { userId, bookId, status });
  }

  @Get('me')
  findMyRequests(@Req() req: any) {
    const user = this.resolveUser(req);
    return this.borrowRequestsService.findAll({ id: user.id, role: 'member' });
  }

  @Get(':id')
  findOne(@Req() req: any, @Param('id', ParseIntPipe) id: number) {
    const user = this.resolveUser(req);
    return this.borrowRequestsService.findOne(id, user);
  }

  @Patch(':id/approve')
  approve(@Req() req: any, @Param('id', ParseIntPipe) id: number) {
    const user = this.resolveUser(req);
    return this.borrowRequestsService.approve(id, user);
  }

  @Patch(':id/reject')
  reject(
    @Req() req: any,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: RejectBorrowRequestDto,
  ) {
    const user = this.resolveUser(req);
    return this.borrowRequestsService.reject(id, user, dto);
  }

  @Patch(':id/borrow')
  markBorrowed(
    @Req() req: any,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CheckoutBorrowRequestDto,
  ) {
    const user = this.resolveUser(req);
    return this.borrowRequestsService.markBorrowed(id, user, dto);
  }

  @Patch(':id/return')
  returnBook(@Req() req: any, @Param('id', ParseIntPipe) id: number) {
    const user = this.resolveUser(req);
    return this.borrowRequestsService.returnBook(id, user);
  }

  @Patch(':id/cancel')
  cancel(@Req() req: any, @Param('id', ParseIntPipe) id: number) {
    const user = this.resolveUser(req);
    return this.borrowRequestsService.cancel(id, user);
  }

  private resolveUser(req: any): RequestUser {
    // TODO: replace with real auth guard once auth module merges
    req.user = req.user ?? { id: 1, role: 'member' };
    return req.user;
  }
}

import { IsDateString, IsInt, IsOptional, Max, Min } from 'class-validator';

export class CheckoutBorrowRequestDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(90)
  loanDays?: number;

  @IsOptional()
  @IsDateString()
  dueDate?: string;
}

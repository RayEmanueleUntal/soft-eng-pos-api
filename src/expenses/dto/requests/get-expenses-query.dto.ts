// File: src/expenses/dto/requests/get-expenses-query.dto.ts

import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString, IsDateString } from 'class-validator';
import { PaginationQueryDto } from 'src/common/dto';
import { ExpenseCategory, PaymentMethod } from 'src/generated/prisma/enums';

export class GetExpensesQueryDto extends PaginationQueryDto {
  // page (default 1) and limit (default 10, max 100) are inherited

  @ApiPropertyOptional({
    description: 'Filter by expense category',
    enum: ExpenseCategory,
  })
  @IsOptional()
  @IsEnum(ExpenseCategory)
  category?: ExpenseCategory;

  @ApiPropertyOptional({
    description: 'Filter by payment method',
    enum: PaymentMethod,
  })
  @IsOptional()
  @IsEnum(PaymentMethod)
  payment_method?: PaymentMethod;

  @ApiPropertyOptional({
    description: 'Start date filter (ISO string)',
    example: '2026-01-01T00:00:00.000Z',
  })
  @IsOptional()
  @IsDateString()
  startDate?: string;

  @ApiPropertyOptional({
    description: 'End date filter (ISO string)',
    example: '2026-12-31T23:59:59.999Z',
  })
  @IsOptional()
  @IsDateString()
  endDate?: string;

  @ApiPropertyOptional({
    description: 'Search term for notes or details',
    example: 'Meralco',
  })
  @IsOptional()
  @IsString()
  search?: string;
}

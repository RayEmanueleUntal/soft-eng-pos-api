import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsDate, IsEnum, IsOptional } from 'class-validator';
import { PaginationQueryDto } from 'src/common/dto';
import { ExpenseCategory, PaymentMethod } from 'src/generated/prisma/enums';

/**
 * page/limit for the detailed expense table come from PaginationQueryDto.
 */
export class ExpenseAnalyticsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    description:
      'Start date for filtering operational expenses (ISO-8601 format)',
    example: '2026-01-01T00:00:00.000Z',
  })
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  startDate?: Date;

  @ApiPropertyOptional({
    description:
      'End date for filtering operational expenses (ISO-8601 format)',
    example: '2026-12-31T23:59:59.999Z',
  })
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  endDate?: Date;

  @ApiPropertyOptional({
    description: 'Filter expenses by specific category',
    enum: ExpenseCategory,
  })
  @IsOptional()
  @IsEnum(ExpenseCategory)
  category?: ExpenseCategory;

  @ApiPropertyOptional({
    description: 'Filter expenses by payment method',
    enum: PaymentMethod,
  })
  @IsOptional()
  @IsEnum(PaymentMethod)
  payment_method?: PaymentMethod;
}

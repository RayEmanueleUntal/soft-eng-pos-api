import { ApiProperty } from '@nestjs/swagger';
import { PaginatedResponseDto } from 'src/common/dto';
import { ExpenseResponseDto } from './expense-response.dto';

/**
 * Expenses list response: the shared { data, meta } shape plus totalAmount.
 * Extends the shared PaginatedResponseDto instead of redefining pagination.
 */
export class PaginatedExpensesResponseDto extends PaginatedResponseDto<ExpenseResponseDto> {
  // Re-declared only so Swagger shows the concrete item type
  @ApiProperty({ type: [ExpenseResponseDto] })
  data: ExpenseResponseDto[] = [];

  @ApiProperty({
    example: 125000.75,
    description: 'Sum total of amounts across the current filter selection',
  })
  totalAmount!: number;
}

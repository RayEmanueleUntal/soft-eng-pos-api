import { ApiProperty } from '@nestjs/swagger';

/**
 * The ONE pagination meta shape for the whole API.
 * Replaces the three copies in products/, inventory/ and transactions/.
 */
export class PaginationMetaDto {
  @ApiProperty({ example: 105, description: 'Total records matching query' })
  total!: number;

  @ApiProperty({ example: 1, description: 'Current active page' })
  page!: number;

  @ApiProperty({ example: 20, description: 'Items per page limit' })
  limit!: number;

  @ApiProperty({ example: 6, description: 'Total available pages' })
  totalPages!: number;
}

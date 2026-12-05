import { ApiProperty } from '@nestjs/swagger';
import { PaginationMetaDto } from './pagination-meta.dto';

/**
 * The ONE paginated response shape for the whole API: { data, meta }.
 *
 * Services return it with:
 *   return PaginatedResponseDto.of(rows.map(ItemDto.fromEntity), total, page, limit);
 *
 * Swagger can't see what T is, so controllers document it with
 * @ApiPaginatedResponse(ItemDto) from src/common/decorators.
 */
export class PaginatedResponseDto<T> {
  // Generic placeholder for Swagger. The real item type is filled in per endpoint
  // by @ApiPaginatedResponse(ItemDto). Must be explicit, otherwise the Swagger CLI
  // plugin tries to infer T and crashes ("circular dependency ... data").
  @ApiProperty({ type: 'array', items: { type: 'object' } })
  data!: T[];

  @ApiProperty({ type: PaginationMetaDto })
  meta!: PaginationMetaDto;

  static of<T>(
    data: T[],
    total: number,
    page: number,
    limit: number,
  ): PaginatedResponseDto<T> {
    const response = new PaginatedResponseDto<T>();
    response.data = data;
    response.meta = {
      total,
      page,
      limit,
      // never 0: an empty list is "page 1 of 1"
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
    return response;
  }
}

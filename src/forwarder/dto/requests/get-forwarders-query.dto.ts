import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { PaginationQueryDto } from 'src/common/dto';
import { SortOrder } from 'src/common/enums';

export class GetForwardersQueryDto extends PaginationQueryDto {
  // page (default 1) is inherited from PaginationQueryDto.
  // limit is re-declared below only to keep the forwarders default of 20.

  @ApiPropertyOptional({
    description: 'Search filter by company name or contact info.',
    example: 'LBC',
  })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({
    description:
      'Filter by active status. Defaults to returning active forwarders.',
    example: true,
  })
  @IsOptional()
  @Transform(({ value }) => {
    if (value === 'true') return true;
    if (value === 'false') return false;
    return value;
  })
  @IsBoolean()
  is_active?: boolean;

  @ApiPropertyOptional({
    enum: SortOrder,
    description:
      'Alphabetical sort order by company name (asc = A-Z, desc = Z-A). Omit for default ordering (newest first).',
    example: SortOrder.ASC,
  })
  @IsOptional()
  @IsEnum(SortOrder)
  sortOrder?: SortOrder;

  @ApiPropertyOptional({
    description: 'Number of records per page',
    default: 20,
    minimum: 1,
    maximum: 100,
    example: 20,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 20;
}

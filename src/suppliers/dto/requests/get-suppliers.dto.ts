import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsEnum, IsOptional, IsString } from 'class-validator';
import { PaginationQueryDto } from 'src/common/dto';
import { SortOrder } from 'src/common/enums';

export enum SupplierSortBy {
  NAME = 'name',
  LEAD_TIME = 'lead_time_days',
}

export class GetSuppliersDto extends PaginationQueryDto {
  // page (default 1) and limit (default 10, max 100) are inherited

  @ApiPropertyOptional({
    example: 'Hardware',
    description:
      'Search string matching supplier name, contact person, email, or location.',
  })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({
    example: true,
    description: 'Filter active or inactive suppliers.',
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
    enum: SupplierSortBy,
    description:
      'Field to sort by (name or lead_time_days). Defaults to newest first (id desc) if omitted.',
  })
  @IsOptional()
  @IsEnum(SupplierSortBy)
  sort_by?: SupplierSortBy;

  @ApiPropertyOptional({
    enum: SortOrder,
    default: SortOrder.ASC,
    description: 'Sort direction (asc or desc).',
  })
  @IsOptional()
  @IsEnum(SortOrder)
  sort_order?: SortOrder = SortOrder.ASC;
}

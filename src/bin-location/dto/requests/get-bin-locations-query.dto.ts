import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional, IsString } from 'class-validator';
import { PaginationQueryDto } from 'src/common/dto';

export class GetBinLocationsQueryDto extends PaginationQueryDto {
  // page (default 1) and limit (default 10, max 100) are inherited

  @ApiPropertyOptional({
    description: 'Filter search by aisle number or shelf location',
  })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({
    example: false,
    default: false,
    description:
      'When true, each bin location also lists the products assigned to it',
  })
  @IsOptional()
  @Transform(({ value }) => {
    if (value === 'true' || value === true) return true;
    if (value === 'false' || value === false) return false;
    return value;
  })
  @IsBoolean()
  includeProducts?: boolean;
}

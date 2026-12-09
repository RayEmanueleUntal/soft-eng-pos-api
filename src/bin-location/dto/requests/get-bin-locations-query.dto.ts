import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';
import { PaginationQueryDto } from 'src/common/dto';

export class GetBinLocationsQueryDto extends PaginationQueryDto {
  // page (default 1) and limit (default 10, max 100) are inherited

  @ApiPropertyOptional({
    description: 'Filter search by aisle number or shelf location',
  })
  @IsOptional()
  @IsString()
  search?: string;
}

import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';
import { PaginationQueryDto } from 'src/common/dto';

export class GetCategoriesQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    example: 'bolt',
    description:
      'Filter categories whose name contains this text (case-insensitive)',
  })
  @IsOptional()
  @IsString()
  search?: string;
}

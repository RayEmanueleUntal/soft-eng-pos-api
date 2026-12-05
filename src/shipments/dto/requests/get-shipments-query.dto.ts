import { ApiPropertyOptional } from '@nestjs/swagger';
import { TrackingStatus } from 'src/generated/prisma/client';
import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, IsString } from 'class-validator';
import { PaginationQueryDto } from 'src/common/dto';

/**
 * Query DTO for filtering and paginating shipments.
 * page (default 1) and limit (default 10, max 100) are inherited.
 */
export class GetShipmentsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    description: 'Filter shipments by tracking status.',
    enum: TrackingStatus,
  })
  @IsOptional()
  @IsEnum(TrackingStatus)
  status?: TrackingStatus;

  @ApiPropertyOptional({
    description: 'Filter shipments by specific forwarder ID.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  forwarderId?: number;

  @ApiPropertyOptional({
    description: 'Search term for tracking number or invoice number.',
  })
  @IsOptional()
  @IsString()
  search?: string;
}

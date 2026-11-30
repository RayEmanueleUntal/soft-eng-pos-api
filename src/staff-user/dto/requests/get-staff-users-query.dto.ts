import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsEnum, IsOptional, IsString } from 'class-validator';
import { PaginationQueryDto } from 'src/common/dto';
import { AssignedRole } from 'src/generated/prisma/enums';

export class GetStaffUsersQueryDto extends PaginationQueryDto {

  @ApiPropertyOptional({
    description: 'Filter search by username, first name, or last name',
  })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({
    enum: AssignedRole,
    description: 'Filter by assigned role',
  })
  @IsOptional()
  @IsEnum(AssignedRole)
  assigned_role?: AssignedRole;

  @ApiPropertyOptional({
    description: 'Filter by account active status',
  })
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  is_active?: boolean;
}
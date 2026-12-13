import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class CreateCategoryDto {
  @ApiProperty({
    example: 'bolts',
    description:
      'Category name. Trimmed and saved in lowercase, so "Bolts" and "bolts" count as the same category.',
    maxLength: 100,
  })
  // Normalize before validation: "  Bolts " -> "bolts"
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name!: string;
}

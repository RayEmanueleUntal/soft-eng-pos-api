import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { BinProductSummaryDto } from './bin-product-summary.dto';

export class BinLocationResponseDto {
  @ApiProperty({
    example: 1,
    description: 'Unique bin location primary key ID',
  })
  id!: number;

  @ApiProperty({ example: 'Aisle-01', description: 'Aisle number/code' })
  aisle_number!: string;

  @ApiProperty({ example: 'Shelf-B', description: 'Shelf location code' })
  shelf_location!: string;

  @ApiPropertyOptional({
    type: [BinProductSummaryDto],
    description:
      'Products assigned to this bin. Only included when includeProducts=true.',
  })
  products?: BinProductSummaryDto[];

  static fromEntity(entity: {
    id: number;
    aisle_number: string;
    shelf_location: string;
    products?: Parameters<typeof BinProductSummaryDto.fromEntity>[0][];
  }): BinLocationResponseDto {
    return {
      id: entity.id,
      aisle_number: entity.aisle_number,
      shelf_location: entity.shelf_location,
      ...(entity.products && {
        products: entity.products.map((product) =>
          BinProductSummaryDto.fromEntity(product),
        ),
      }),
    };
  }
}

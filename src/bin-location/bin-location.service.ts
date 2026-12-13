import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import {
  BinLocationResponseDto,
  CreateBinLocDto,
  GetBinLocationsQueryDto,
  SearchBinLocQueryDto,
  UpdateBinLocDto,
} from './dto';
import { Prisma } from 'src/generated/prisma/client';
import { PaginatedResponseDto, PaginationQueryDto } from 'src/common/dto';
import { getPaginationParams } from 'src/common/utils';
import { ProductItemResponseDto } from 'src/products/dto';

@Injectable()
export class BinLocationService {
  private readonly logger = new Logger(BinLocationService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Create a new bin location record.
   */
  async create(createBinDto: CreateBinLocDto): Promise<BinLocationResponseDto> {
    const { aisle_number, shelf_location } = createBinDto;
    this.logger.log(
      `Creating bin location - Aisle: "${aisle_number}", Shelf: "${shelf_location}"`,
    );

    try {
      const bin = await this.prisma.binLocation.create({
        data: {
          aisle_number: aisle_number.trim(),
          shelf_location: shelf_location.trim(),
        },
      });

      this.logger.log(`Bin location created successfully with ID: ${bin.id}`);
      return BinLocationResponseDto.fromEntity(bin);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        this.logger.warn(
          `Conflict error: Bin location already exists for Aisle: "${aisle_number}", Shelf: "${shelf_location}"`,
        );
        throw new ConflictException(
          `Bin location already exists with Aisle Number: '${aisle_number}' and Shelf Location: '${shelf_location}'`,
        );
      }

      this.logger.error(
        `Failed to create bin location: ${(error as Error).message}`,
        (error as Error).stack,
      );
      throw error;
    }
  }

  /**
   * Find a bin location by its aisle number and shelf location combination.
   * Utilizes the @@unique([aisle_number, shelf_location]) compound index for O(1) lookup.
   */
  async findByAisleAndShelf(
    queryDto: SearchBinLocQueryDto,
  ): Promise<BinLocationResponseDto> {
    const { aisle_number, shelf_location } = queryDto;
    this.logger.log(
      `Searching bin location key for Aisle: "${aisle_number}", Shelf: "${shelf_location}"`,
    );

    const bin = await this.prisma.binLocation.findUnique({
      where: {
        aisle_number_shelf_location: {
          aisle_number: aisle_number.trim(),
          shelf_location: shelf_location.trim(),
        },
      },
    });

    if (!bin) {
      this.logger.warn(
        `Bin location not found for Aisle: "${aisle_number}", Shelf: "${shelf_location}"`,
      );
      throw new NotFoundException(
        `Bin location with Aisle: '${aisle_number}' and Shelf: '${shelf_location}' was not found.`,
      );
    }

    this.logger.log(`Bin location key retrieved successfully (ID: ${bin.id})`);
    return BinLocationResponseDto.fromEntity(bin);
  }

  /**
   * Retrieve paginated and indexed list of bin locations.
   * With includeProducts=true, each bin also lists its assigned products.
   */
  async findAll(
    queryDto: GetBinLocationsQueryDto,
  ): Promise<PaginatedResponseDto<BinLocationResponseDto>> {
    const { search, includeProducts } = queryDto;
    const { skip, take, page, limit } = getPaginationParams(
      queryDto.page,
      queryDto.limit,
    );

    this.logger.log(
      `Fetching bin locations - Page: ${page}, Limit: ${limit}, Search: "${search ?? ''}", Include products: ${includeProducts ?? false}`,
    );

    const where: Prisma.BinLocationWhereInput = search
      ? {
          OR: [
            { aisle_number: { contains: search, mode: 'insensitive' } },
            { shelf_location: { contains: search, mode: 'insensitive' } },
          ],
        }
      : {};

    try {
      const [binLocations, total] = await Promise.all([
        this.prisma.binLocation.findMany({
          where,
          skip,
          take,
          orderBy: [{ aisle_number: 'asc' }, { shelf_location: 'asc' }],
          include: {
            products: includeProducts
              ? {
                  select: {
                    id: true,
                    sku: true,
                    name: true,
                    base_uom: true,
                    current_quantity: true,
                  },
                  orderBy: { name: 'asc' },
                }
              : false,
          },
        }),
        this.prisma.binLocation.count({ where }),
      ]);

      this.logger.log(
        `Retrieved ${binLocations.length} bin locations out of ${total} total records.`,
      );

      return PaginatedResponseDto.of(
        binLocations.map((binLocation) =>
          BinLocationResponseDto.fromEntity(binLocation),
        ),
        total,
        page,
        limit,
      );
    } catch (error) {
      this.logger.error(
        `Failed to fetch bin locations: ${(error as Error).message}`,
        (error as Error).stack,
      );
      throw error;
    }
  }

  /**
   * Retrieve a single bin location by ID.
   */
  async findOne(id: number): Promise<BinLocationResponseDto> {
    this.logger.log(`Fetching bin location with ID: ${id}`);

    const bin = await this.prisma.binLocation.findUnique({ where: { id } });

    if (!bin) {
      this.logger.warn(`Bin location lookup failed: ID ${id} not found`);
      throw new NotFoundException(`Bin location with ID ${id} was not found.`);
    }

    return BinLocationResponseDto.fromEntity(bin);
  }

  /**
   * Retrieve a paginated list of products assigned to a bin location.
   */
  async findProducts(
    id: number,
    queryDto: PaginationQueryDto,
  ): Promise<PaginatedResponseDto<ProductItemResponseDto>> {
    // Throws 404 if the bin does not exist
    await this.findOne(id);

    const { skip, take, page, limit } = getPaginationParams(
      queryDto.page,
      queryDto.limit,
    );

    this.logger.log(
      `Fetching products in bin location ID ${id} - Page: ${page}, Limit: ${limit}`,
    );

    const where: Prisma.ProductWhereInput = { binId: id };

    const [products, total] = await Promise.all([
      this.prisma.product.findMany({
        where,
        skip,
        take,
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        include: { bin_location: true, category: true, uoms: true },
      }),
      this.prisma.product.count({ where }),
    ]);

    return PaginatedResponseDto.of(
      products.map((product) => ProductItemResponseDto.fromEntity(product)),
      total,
      page,
      limit,
    );
  }

  /**
   * Update a bin location's aisle number and/or shelf location.
   * The aisle + shelf combination must remain unique.
   */
  async update(
    id: number,
    updateBinDto: UpdateBinLocDto,
  ): Promise<BinLocationResponseDto> {
    const existing = await this.findOne(id);

    const aisle_number =
      updateBinDto.aisle_number?.trim() ?? existing.aisle_number;
    const shelf_location =
      updateBinDto.shelf_location?.trim() ?? existing.shelf_location;

    this.logger.log(
      `Updating bin location ID ${id} - Aisle: "${aisle_number}", Shelf: "${shelf_location}"`,
    );

    // Nothing to change
    if (
      aisle_number === existing.aisle_number &&
      shelf_location === existing.shelf_location
    ) {
      return existing;
    }

    try {
      const bin = await this.prisma.binLocation.update({
        where: { id },
        data: { aisle_number, shelf_location },
      });

      this.logger.log(`Bin location ID ${id} updated successfully`);
      return BinLocationResponseDto.fromEntity(bin);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        this.logger.warn(
          `Update conflict: another bin already uses Aisle: "${aisle_number}", Shelf: "${shelf_location}"`,
        );
        throw new ConflictException(
          `Bin location already exists with Aisle Number: '${aisle_number}' and Shelf Location: '${shelf_location}'`,
        );
      }
      throw error;
    }
  }

  /**
   * Delete a bin location.
   * Blocked (409) while any product is still assigned to the bin.
   */
  async remove(id: number): Promise<{ message: string }> {
    this.logger.log(`Attempting to delete bin location ID ${id}`);

    const bin = await this.prisma.binLocation.findUnique({
      where: { id },
      include: { _count: { select: { products: true } } },
    });

    if (!bin) {
      this.logger.warn(`Bin location deletion failed: ID ${id} not found`);
      throw new NotFoundException(`Bin location with ID ${id} was not found.`);
    }

    const label = `Aisle '${bin.aisle_number}', Shelf '${bin.shelf_location}'`;
    const productCount = bin._count.products;

    if (productCount > 0) {
      this.logger.warn(
        `Bin location deletion blocked: ID ${id} still has ${productCount} product(s)`,
      );
      throw new ConflictException(
        `Bin location ${label} cannot be deleted because ${productCount} product(s) are still assigned to it. Reassign them first.`,
      );
    }

    try {
      await this.prisma.binLocation.delete({ where: { id } });
    } catch (error) {
      // A product was assigned between the check and the delete
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2003'
      ) {
        throw new ConflictException(
          `Bin location ${label} cannot be deleted because products are still assigned to it.`,
        );
      }
      throw error;
    }

    this.logger.log(`Bin location ID ${id} (${label}) deleted`);
    return { message: `Bin location ${label} was deleted successfully.` };
  }
}

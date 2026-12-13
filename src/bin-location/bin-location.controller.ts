import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { BinLocationService } from './bin-location.service';
import {
  BinLocationResponseDto,
  CreateBinLocDto,
  GetBinLocationsQueryDto,
  SearchBinLocQueryDto,
  UpdateBinLocDto,
} from './dto';
import { ApiPaginatedResponse, Idempotent } from 'src/common/decorators';
import { PaginatedResponseDto, PaginationQueryDto } from 'src/common/dto';
import { ProductItemResponseDto } from 'src/products/dto';
import { JwtAuthGuard, RolesGuard } from 'src/auth/guards';
import { Roles } from 'src/auth/decorators';
import { AssignedRole as Role } from 'src/generated/prisma/enums';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';

@ApiTags('Bin Locations')
@Controller('bin-location')
@UseGuards(JwtAuthGuard, RolesGuard)
export class BinLocationController {
  constructor(private readonly binLocationService: BinLocationService) {}

  @Roles(Role.ADMIN, Role.MANAGER, Role.SECRETARY)
  @Post()
  @ApiOperation({
    summary: 'Create a bin location',
    description: 'Registers a unique aisle and shelf combination.',
  })
  @ApiCreatedResponse({
    type: BinLocationResponseDto,
    description: 'Bin location created successfully.',
  })
  @ApiConflictResponse({
    description:
      'Bin location with the specified aisle and shelf already exists.',
  })
  async createBinLocation(
    @Body() createBinDto: CreateBinLocDto,
  ): Promise<BinLocationResponseDto> {
    return this.binLocationService.create(createBinDto);
  }

  @Get('search')
  @ApiOperation({
    summary: 'Find bin location ID/key by aisle and shelf',
    description:
      'Looks up a specific bin location by exact aisle number and shelf location to retrieve its primary key ID.',
  })
  @ApiOkResponse({
    type: BinLocationResponseDto,
    description: 'Bin location found.',
  })
  @ApiNotFoundResponse({
    description: 'Bin location with the specified parameters does not exist.',
  })
  async findByAisleAndShelf(
    @Query() queryDto: SearchBinLocQueryDto,
  ): Promise<BinLocationResponseDto> {
    return this.binLocationService.findByAisleAndShelf(queryDto);
  }

  @Get()
  @ApiOperation({
    summary: 'Get paginated list of bin locations',
    description:
      'Retrieves all bin locations ordered by aisle and shelf. Set includeProducts=true to also list the products assigned to each bin.',
  })
  @ApiPaginatedResponse(
    BinLocationResponseDto,
    'Paginated list of bin locations retrieved successfully.',
  )
  async getAllBinLocations(
    @Query() queryDto: GetBinLocationsQueryDto,
  ): Promise<PaginatedResponseDto<BinLocationResponseDto>> {
    return this.binLocationService.findAll(queryDto);
  }

  @Get(':id/products')
  @ApiOperation({
    summary: 'Get products assigned to a bin location (paginated)',
    description:
      'Retrieves a paginated list of products currently stored in the specified bin location, ordered by name.',
  })
  @ApiPaginatedResponse(
    ProductItemResponseDto,
    'Paginated list of products in the bin location retrieved successfully.',
  )
  @ApiNotFoundResponse({
    description: 'Bin location with the specified ID was not found.',
  })
  async getBinLocationProducts(
    @Param('id', ParseIntPipe) id: number,
    @Query() queryDto: PaginationQueryDto,
  ): Promise<PaginatedResponseDto<ProductItemResponseDto>> {
    return this.binLocationService.findProducts(id, queryDto);
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Get bin location by ID',
    description: 'Retrieves a single bin location by its ID.',
  })
  @ApiOkResponse({
    type: BinLocationResponseDto,
    description: 'Bin location retrieved successfully.',
  })
  @ApiNotFoundResponse({
    description: 'Bin location with the specified ID was not found.',
  })
  async getBinLocation(
    @Param('id', ParseIntPipe) id: number,
  ): Promise<BinLocationResponseDto> {
    return this.binLocationService.findOne(id);
  }

  @Patch(':id')
  @Roles(Role.ADMIN, Role.MANAGER, Role.SECRETARY)
  @Idempotent()
  @ApiOperation({
    summary: 'Update a bin location',
    description:
      'Updates the aisle number and/or shelf location. The aisle + shelf combination must stay unique.',
  })
  @ApiOkResponse({
    type: BinLocationResponseDto,
    description: 'Bin location updated successfully.',
  })
  @ApiNotFoundResponse({
    description: 'Bin location with the specified ID was not found.',
  })
  @ApiConflictResponse({
    description: 'Another bin location already uses this aisle and shelf.',
  })
  @ApiBadRequestResponse({ description: 'Invalid or empty values.' })
  @ApiForbiddenResponse({
    description: 'User does not possess the required role.',
  })
  async updateBinLocation(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateBinDto: UpdateBinLocDto,
  ): Promise<BinLocationResponseDto> {
    return this.binLocationService.update(id, updateBinDto);
  }

  @Delete(':id')
  @Roles(Role.ADMIN, Role.MANAGER, Role.SECRETARY)
  @Idempotent()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Delete a bin location',
    description:
      'Deletes a bin location. Blocked if any product is still assigned to it.',
  })
  @ApiOkResponse({
    description: 'Bin location deleted successfully.',
    schema: {
      example: {
        message:
          "Bin location Aisle 'Aisle-09', Shelf 'Shelf-Z' was deleted successfully.",
      },
    },
  })
  @ApiNotFoundResponse({
    description: 'Bin location with the specified ID was not found.',
  })
  @ApiConflictResponse({
    description: 'Products are still assigned to this bin location.',
  })
  @ApiForbiddenResponse({
    description: 'User does not possess the required role.',
  })
  async deleteBinLocation(
    @Param('id', ParseIntPipe) id: number,
  ): Promise<{ message: string }> {
    return this.binLocationService.remove(id);
  }
}

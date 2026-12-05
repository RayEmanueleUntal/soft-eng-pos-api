import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import {
  CreatePurchaseOrderDto,
  GetPurchaseOrdersQueryDto,
  PaginatedPurchaseOrdersResponseDto,
  PurchaseOrderResponseDto,
  PurchaseOrderSortBy,
  UpdatePOStatusDto,
} from './dto';
import {
  DuplicatePOProductUomException,
  InactiveSupplierException,
  InvalidUomConversionException,
  ProductsNotFoundException,
  PurchaseOrderHasDeliveriesException,
  PurchaseOrderImmutableException,
  PurchaseOrderNotFoundException,
  SupplierNotFoundException,
} from 'src/common/exceptions';
import { POStatus, UnitOfMeasure } from 'src/generated/prisma/enums';
import { Prisma } from 'src/generated/prisma/client';
import { PurchaseOrderNoDeliveriesException } from 'src/common/exceptions/procurement/purchase-order-no-deliveries.exception';
import { SortOrder } from 'src/common/enums';
import { getPaginationParams } from 'src/common/utils';

@Injectable()
export class PurchaseOrdersService {
  private readonly logger = new Logger(PurchaseOrdersService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Creates a new Purchase Order along with its associated line items inside an atomic database transaction.
   * Handles UoM conversion snapshot calculations and unit cost fallback resolution.
   */
  async createPurchaseOrder(
    dto: CreatePurchaseOrderDto,
    staffId: number,
  ): Promise<PurchaseOrderResponseDto> {
    this.logger.log(
      `Initiating Purchase Order creation: supplierId=${dto.supplierId}, staffId=${staffId}, itemCount=${dto.items.length}`,
    );

    // 1. Verify Supplier existence and active status
    const supplier = await this.prisma.supplier.findUnique({
      where: { id: dto.supplierId },
      select: { id: true, name: true, is_active: true },
    });

    if (!supplier) {
      this.logger.warn(
        `Purchase Order creation failed: Supplier ID ${dto.supplierId} not found.`,
      );
      throw new SupplierNotFoundException(dto.supplierId);
    }

    if (!supplier.is_active) {
      this.logger.warn(
        `Purchase Order creation failed: Supplier ID ${dto.supplierId} (${supplier.name}) is inactive.`,
      );
      throw new InactiveSupplierException(supplier.name, dto.supplierId);
    }

    // 2. Extract unique product IDs
    const productIds = Array.from(
      new Set(dto.items.map((item) => item.productId)),
    );

    // 3. Retrieve all requested products with their base UoMs and configured alternate UoMs
    const products = await this.prisma.product.findMany({
      where: { id: { in: productIds } },
      select: {
        id: true,
        name: true,
        cost_price: true,
        base_uom: true,
        reorder_point_ROP: true,
        current_quantity: true,
        uoms: {
          select: {
            uom: true,
            conversion_factor: true,
            cost_price: true,
          },
        },
      },
    });

    if (products.length !== productIds.length) {
      const foundIds = new Set(products.map((p) => p.id));
      const missingIds = productIds.filter((id) => !foundIds.has(id));

      this.logger.warn(
        `Purchase Order creation failed: Missing product IDs [${missingIds.join(', ')}]`,
      );
      throw new ProductsNotFoundException(missingIds);
    }

    const productMap = new Map(products.map((p) => [p.id, p]));

    // 4. Consolidate duplicate (productId, ordered_uom) pairs in payload to satisfy @@unique([poId, productId]) constraint
    // Same product + same UoM -> merge quantities.
    // Same product + different UoM -> reject with 400 Bad Request to preserve UoM/cost snapshot integrity.
    const consolidatedItemsMap = new Map<
      number,
      {
        productId: number;
        requested_quantity: number;
        ordered_uom: UnitOfMeasure;
        uom_conversion_factor?: number;
        unit_cost?: number;
      }
    >();

    for (const item of dto.items) {
      const product = productMap.get(item.productId)!;
      const targetUom = item.ordered_uom ?? product.base_uom;

      const existing = consolidatedItemsMap.get(item.productId);
      if (existing) {
        if (existing.ordered_uom !== targetUom) {
          this.logger.warn(
            `Purchase Order creation failed: Product ID ${item.productId} submitted with conflicting UoMs (${existing.ordered_uom} vs ${targetUom}).`,
          );
          throw new DuplicatePOProductUomException(
            item.productId,
            existing.ordered_uom,
            targetUom,
          );
        }

        existing.requested_quantity += item.requested_quantity;
        if (item.unit_cost !== undefined) {
          existing.unit_cost = item.unit_cost; // Overwrite with explicit pricing if specified
        }
        if (item.uom_conversion_factor !== undefined) {
          existing.uom_conversion_factor = item.uom_conversion_factor;
        }
      } else {
        consolidatedItemsMap.set(item.productId, {
          ...item,
          ordered_uom: targetUom,
        });
      }
    }

    // 5. Build line item payload calculating expected_base_quantity and resolving unit_cost
    const poItemsCreatePayload = Array.from(consolidatedItemsMap.values()).map(
      (item) => {
        const product = productMap.get(item.productId)!;
        const targetUom = item.ordered_uom ?? product.base_uom;

        // Find configured alternate UoM if applicable
        const matchedUomConfig = product.uoms.find((u) => u.uom === targetUom);

        // Resolve Conversion Factor
        let conversionFactor: number;
        if (item.uom_conversion_factor !== undefined) {
          conversionFactor = item.uom_conversion_factor;
        } else if (targetUom === product.base_uom) {
          conversionFactor = 1.0;
        } else if (matchedUomConfig) {
          conversionFactor = Number(matchedUomConfig.conversion_factor);
        } else {
          conversionFactor = 1.0;
        }

        if (conversionFactor <= 0) {
          throw new InvalidUomConversionException(product.id, conversionFactor);
        }

        // Calculate snapshot expected_base_quantity = requested_quantity * uom_conversion_factor
        const expectedBaseQuantity = new Prisma.Decimal(item.requested_quantity)
          .times(conversionFactor)
          .toNumber();

        // Resolve Unit Cost per ordered_uom
        let finalUnitCost: number;
        if (item.unit_cost !== undefined) {
          finalUnitCost = item.unit_cost;
        } else if (targetUom === product.base_uom) {
          finalUnitCost = Number(product.cost_price);
        } else if (matchedUomConfig && matchedUomConfig.cost_price !== null) {
          finalUnitCost = Number(matchedUomConfig.cost_price);
        } else {
          // Fallback: base cost * conversion factor
          finalUnitCost = new Prisma.Decimal(product.cost_price)
            .times(conversionFactor)
            .toNumber();
        }

        // Informational log for products ordered outside/above ROP (Non-blocking)
        if (
          Number(product.current_quantity) > Number(product.reorder_point_ROP)
        ) {
          this.logger.log(
            `Product ID ${product.id} (${product.name}) is above ROP (Qty: ${product.current_quantity}, ROP: ${product.reorder_point_ROP}). Including in PO per user request.`,
          );
        }

        return {
          productId: item.productId,
          requested_quantity: item.requested_quantity,
          ordered_uom: targetUom,
          uom_conversion_factor: conversionFactor,
          expected_base_quantity: expectedBaseQuantity,
          unit_cost: finalUnitCost,
        };
      },
    );

    // 6. Execute atomic transaction to save PurchaseOrder and POItems
    try {
      const createdPO = await this.prisma.$transaction(async (tx) => {
        return tx.purchaseOrder.create({
          data: {
            supplierId: dto.supplierId,
            staffId: staffId,
            po_status: POStatus.PENDING,
            poItems: {
              create: poItemsCreatePayload,
            },
          },
          include: {
            supplier: { select: { id: true, name: true } },
            staff: { select: { id: true, first_name: true, last_name: true } },
            poItems: {
              include: {
                product: {
                  select: {
                    id: true,
                    name: true,
                    sku: true,
                    base_uom: true,
                  },
                },
              },
            },
          },
        });
      });

      this.logger.log(
        `Successfully created Purchase Order ID: ${createdPO.id} for Supplier: ${supplier.name} with ${createdPO.poItems.length} items.`,
      );

      return PurchaseOrderResponseDto.fromEntity(createdPO);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      const stack = error instanceof Error ? error.stack : undefined;

      this.logger.error(
        `Failed to execute Purchase Order transaction: ${message}`,
        stack,
      );

      throw new InternalServerErrorException(
        'An unexpected error occurred while creating the Purchase Order.',
      );
    }
  }

  /**
   * Retrieves a single Purchase Order by its ID.
   */
  async getPurchaseOrderById(id: number): Promise<PurchaseOrderResponseDto> {
    const po = await this.prisma.purchaseOrder.findUnique({
      where: { id },
      include: {
        supplier: { select: { id: true, name: true } },
        staff: { select: { id: true, first_name: true, last_name: true } },
        poItems: {
          include: {
            product: {
              select: {
                id: true,
                name: true,
                sku: true,
                base_uom: true,
              },
            },
          },
        },
      },
    });

    if (!po) {
      throw new PurchaseOrderNotFoundException(id);
    }

    return PurchaseOrderResponseDto.fromEntity(po);
  }

  /**
   * Retrieves a paginated list of Purchase Orders with optional status, supplier, date filtering, and dynamic sorting.
   */
  async getAllPurchaseOrders(
    query: GetPurchaseOrdersQueryDto,
  ): Promise<PaginatedPurchaseOrdersResponseDto> {
    const { skip, take, page, limit } = getPaginationParams(
      query.page,
      query.limit,
    );
    const sortBy = query.sortBy ?? PurchaseOrderSortBy.ORDER_DATE;
    const sortOrder = query.sortOrder ?? SortOrder.DESC;

    // Build dynamic Prisma filter condition
    const where: Prisma.PurchaseOrderWhereInput = {};

    if (query.status) {
      where.po_status = query.status;
    }

    if (query.supplierId) {
      where.supplierId = query.supplierId;
    }

    if (query.startDate || query.endDate) {
      where.order_date = {};
      if (query.startDate) {
        where.order_date.gte = new Date(query.startDate);
      }
      if (query.endDate) {
        where.order_date.lte = new Date(query.endDate);
      }
    }

    this.logger.log(
      `Fetching paginated purchase orders: page=${page}, limit=${limit}, sortBy=${sortBy}, sortOrder=${sortOrder}, filters=${JSON.stringify(where)}`,
    );

    const poInclude = {
      supplier: { select: { id: true, name: true } },
      staff: { select: { id: true, first_name: true, last_name: true } },
      poItems: {
        include: {
          product: {
            select: {
              id: true,
              name: true,
              sku: true,
              base_uom: true,
            },
          },
        },
      },
    } satisfies Prisma.PurchaseOrderInclude;

    // Grand total is computed from poItems (requested_quantity * unit_cost), which Prisma cannot orderBy directly.
    // Fetch lightweight line-item totals via Prisma, sort & paginate IDs in memory, then hydrate the current page.
    if (sortBy === PurchaseOrderSortBy.GRAND_TOTAL) {
      const orders = await this.fetchOrdersSortedByGrandTotal(
        where,
        skip,
        limit,
        sortOrder,
        poInclude,
      );

      const formattedOrders = orders.items.map((order) =>
        PurchaseOrderResponseDto.fromEntity(order),
      );

      return PaginatedPurchaseOrdersResponseDto.fromEntity(
        formattedOrders,
        orders.total,
        page,
        limit,
      );
    }

    // Build deterministic Prisma orderBy clause with secondary ID tie-breaker
    const orderBy = this.buildPurchaseOrderOrderBy(sortBy, sortOrder);

    const [total, orders] = await this.prisma.$transaction([
      this.prisma.purchaseOrder.count({ where }),
      this.prisma.purchaseOrder.findMany({
        where,
        skip,
        take,
        orderBy,
        include: poInclude,
      }),
    ]);

    const formattedOrders = orders.map((order) =>
      PurchaseOrderResponseDto.fromEntity(order),
    );

    return PaginatedPurchaseOrdersResponseDto.fromEntity(
      formattedOrders,
      total,
      page,
      limit,
    );
  }

  /**
   * Maps validated sort parameters to Prisma OrderByWithRelationInput.
   * Uses secondary deterministic tie-breakers (id) for stable pagination.
   */
  private buildPurchaseOrderOrderBy(
    sortBy: PurchaseOrderSortBy,
    sortOrder: SortOrder,
  ): Prisma.PurchaseOrderOrderByWithRelationInput[] {
    switch (sortBy) {
      case PurchaseOrderSortBy.SUPPLIER:
        return [{ supplier: { name: sortOrder } }, { id: SortOrder.DESC }];
      case PurchaseOrderSortBy.ID:
        return [{ id: sortOrder }];
      case PurchaseOrderSortBy.ORDER_DATE:
      default:
        return [{ order_date: sortOrder }, { id: sortOrder }];
    }
  }

  /**
   * Pure-Prisma sorting for computed grand_total = SUM(requested_quantity * unit_cost).
   * Selects only lightweight numeric fields for sorting before hydrating full relations for the requested page.
   */
  private async fetchOrdersSortedByGrandTotal(
    where: Prisma.PurchaseOrderWhereInput,
    skip: number,
    limit: number,
    sortOrder: SortOrder,
    include: Prisma.PurchaseOrderInclude,
  ) {
    const lightweightOrders = await this.prisma.purchaseOrder.findMany({
      where,
      select: {
        id: true,
        poItems: {
          select: {
            requested_quantity: true,
            unit_cost: true,
          },
        },
      },
    });

    const total = lightweightOrders.length;

    const direction = sortOrder === SortOrder.ASC ? 1 : -1;

    const sortedIds = lightweightOrders
      .map((po) => {
        const grandTotal = po.poItems.reduce(
          (sum, item) =>
            sum + Number(item.requested_quantity) * Number(item.unit_cost),
          0,
        );
        return { id: po.id, grandTotal };
      })
      .sort((a, b) => {
        if (a.grandTotal !== b.grandTotal) {
          return (a.grandTotal - b.grandTotal) * direction;
        }
        // Deterministic ID tie-breaker
        return b.id - a.id;
      })
      .slice(skip, skip + limit)
      .map((entry) => entry.id);

    if (sortedIds.length === 0) {
      return { total, items: [] };
    }

    const hydratedOrders = await this.prisma.purchaseOrder.findMany({
      where: { id: { in: sortedIds } },
      include,
    });

    // Preserve sorted order after Prisma IN (...) hydration
    const orderMap = new Map(hydratedOrders.map((po) => [po.id, po]));
    const items = sortedIds
      .map((id) => orderMap.get(id))
      .filter((po): po is NonNullable<typeof po> => Boolean(po));

    return { total, items };
  }

  /**
   * Updates the status of an existing Purchase Order (e.g., cancelling a pending order).
   * Enforces immutability: orders that are already FULFILLED or CANCELLED cannot be updated.
   */
  async updatePurchaseOrderStatus(
    id: number,
    dto: UpdatePOStatusDto,
  ): Promise<PurchaseOrderResponseDto> {
    this.logger.log(
      `Attempting status update for Purchase Order ID ${id} to ${dto.po_status}`,
    );

    const po = await this.prisma.purchaseOrder.findUnique({
      where: { id },
      include: { deliveries: { select: { id: true } } },
    });

    if (!po) {
      throw new PurchaseOrderNotFoundException(id);
    }

    // Protect against modifying terminal states
    if (
      po.po_status === POStatus.FULFILLED ||
      po.po_status === POStatus.CANCELLED
    ) {
      this.logger.warn(
        `Failed to update Purchase Order ID ${id}: Status is terminal (${po.po_status})`,
      );
      throw new PurchaseOrderImmutableException(id, po.po_status);
    }

    // Prevent marking as FULFILLED or PARTIALLY_FULFILLED when zero deliveries have been received
    if (
      (dto.po_status === POStatus.FULFILLED ||
        dto.po_status === POStatus.PARTIALLY_FULFILLED) &&
      po.deliveries.length === 0
    ) {
      this.logger.warn(
        `Failed to update Purchase Order ID ${id} to ${dto.po_status}: No deliveries recorded.`,
      );
      throw new PurchaseOrderNoDeliveriesException(id, dto.po_status);
    }

    // Prevent cancellation if deliveries have already been received
    if (po.deliveries.length > 0 && dto.po_status === POStatus.CANCELLED) {
      this.logger.warn(
        `Failed to cancel Purchase Order ID ${id}: Existing deliveries linked (${po.deliveries.length})`,
      );
      throw new PurchaseOrderHasDeliveriesException(id, po.deliveries.length);
    }

    const updatedPO = await this.prisma.purchaseOrder.update({
      where: { id },
      data: { po_status: dto.po_status },
      include: {
        supplier: { select: { id: true, name: true } },
        staff: { select: { id: true, first_name: true, last_name: true } },
        poItems: {
          include: {
            product: {
              select: {
                id: true,
                name: true,
                sku: true,
                base_uom: true,
              },
            },
          },
        },
      },
    });

    this.logger.log(
      `Successfully updated Purchase Order ID ${id} status from ${po.po_status} to ${updatedPO.po_status}`,
    );

    return PurchaseOrderResponseDto.fromEntity(updatedPO);
  }
}

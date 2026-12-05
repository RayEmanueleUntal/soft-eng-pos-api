import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import {
  GetReceiptResponseDto,
  GetTransactionsQueryDto,
  TransactionListItemResponseDto,
} from './dto';
import { Prisma } from 'src/generated/prisma/client';
import { PaginatedResponseDto } from 'src/common/dto';
import { getPaginationParams } from 'src/common/utils';

@Injectable()
export class TransactionsService {
  private readonly logger = new Logger(TransactionsService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Fetch paginated list of transactions filtered by status, types, dates, or search criteria.
   * Includes product UOM configurations for transaction item details.
   */
  async getTransactions(
    queryDto: GetTransactionsQueryDto,
  ): Promise<PaginatedResponseDto<TransactionListItemResponseDto>> {
    const {
      search,
      status,
      transaction_type,
      staffId,
      customerId,
      startDate,
      endDate,
      includeShipments,
      includeReturns,
      includeExchanges,
    } = queryDto;
    const { skip, take, page, limit } = getPaginationParams(
      queryDto.page,
      queryDto.limit,
    );

    this.logger.log(
      `Fetching transactions - Page: ${page}, Limit: ${limit}, Search: "${search ?? ''}"`,
    );

    // Build dynamic Prisma filter clause
    const where: Prisma.TransactionWhereInput = {};

    if (status) {
      where.status = status;
    }

    if (transaction_type) {
      where.transaction_type = transaction_type;
    }

    if (staffId) {
      where.staffId = staffId;
    }

    if (customerId) {
      where.customerId = customerId;
    }

    if (startDate || endDate) {
      where.date = {
        ...(startDate && { gte: startDate }),
        ...(endDate && { lte: endDate }),
      };
    }

    if (search) {
      where.OR = [
        {
          invoice_number: {
            contains: search,
            mode: 'insensitive',
          },
        },
        {
          customer: {
            name: {
              contains: search,
              mode: 'insensitive',
            },
          },
        },
      ];
    }

    try {
      // Execute query count and findMany concurrently for optimal DB performance
      const [transactions, total] = await Promise.all([
        this.prisma.transaction.findMany({
          where,
          skip,
          take,
          orderBy: {
            date: 'desc',
          },
          include: {
            staff: true,
            customer: true,
            transactionItems: {
              include: {
                product: {
                  include: {
                    uoms: true, // Included configured multi-UOM definitions
                  },
                },
              },
            },
            payments: {
              include: {
                cashPayment: true,
                gCashPayment: true,
                creditPayment: true,
              },
            },
            shipments: includeShipments
              ? {
                  include: {
                    forwarder: true,
                  },
                }
              : false,
            returns: includeReturns
              ? {
                  include: {
                    product: true,
                    staff: true,
                  },
                }
              : false,
            exchanges: includeExchanges
              ? {
                  include: {
                    product: true,
                    staff: true,
                  },
                }
              : false,
          },
        }),
        this.prisma.transaction.count({ where }),
      ]);

      this.logger.log(
        `Successfully retrieved ${transactions.length} transactions out of ${total} total records.`,
      );

      return PaginatedResponseDto.of(
        transactions.map((transaction) =>
          TransactionListItemResponseDto.fromEntity(transaction),
        ),
        total,
        page,
        limit,
      );
    } catch (error) {
      this.logger.error(
        `Failed to retrieve transactions: ${(error as Error).message}`,
        (error as Error).stack,
      );
      throw error;
    }
  }

  /**
   * Get receipt details by transaction ID.
   * Includes product multi-UOM definitions for verification and transformation.
   */
  async getReceipt(
    transactionId: number,
    includeShipments: boolean = false,
    includeReturns: boolean = false,
    includeExchanges: boolean = false,
  ): Promise<GetReceiptResponseDto> {
    const transaction = await this.prisma.transaction.findUnique({
      where: { id: transactionId },
      include: {
        staff: true,
        customer: true,
        transactionItems: {
          include: {
            product: {
              include: {
                uoms: true, // Fetch configured product alternate UOMs
              },
            },
          },
        },
        payments: {
          include: {
            cashPayment: true,
            gCashPayment: true,
            creditPayment: true,
          },
        },
        shipments: includeShipments
          ? {
              include: {
                forwarder: true,
              },
            }
          : false,
        returns: includeReturns
          ? {
              include: {
                product: true,
                staff: true,
              },
            }
          : false,
        exchanges: includeExchanges
          ? {
              include: {
                product: true,
                staff: true,
              },
            }
          : false,
      },
    });

    if (!transaction) {
      throw new NotFoundException(
        `Receipt for Transaction #${transactionId} not found.`,
      );
    }

    return GetReceiptResponseDto.fromEntity(transaction);
  }

  /**
   * Helper function: Generating atomic invoice number using DB sequence.
   */
  async getNextInvoiceNumber(tx: Prisma.TransactionClient): Promise<string> {
    const year = new Date().getFullYear();

    // ATOMIC: PostgreSQL increments and returns the next value in a single lock-free operation
    const result = await tx.$queryRaw<{ nextval: bigint }[]>`
      SELECT nextval('invoice_number_seq')
    `;

    const seq = Number(result[0].nextval);
    const paddedSequence = String(seq).padStart(4, '0');

    return `INV-${year}-${paddedSequence}`;
  }

  /**
   * Accepts a transaction client and creates the transaction record.
   */
  async createTransaction(
    tx: Prisma.TransactionClient,
    data: Prisma.TransactionUncheckedCreateInput,
  ) {
    return await tx.transaction.create({
      data,
      include: {
        transactionItems: {
          include: {
            product: {
              include: {
                uoms: true,
              },
            },
          },
        },
        payments: {
          include: {
            cashPayment: true,
            gCashPayment: true,
            creditPayment: true,
          },
        },
      },
    });
  }
}

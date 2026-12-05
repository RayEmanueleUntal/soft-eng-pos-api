import { PaginationQueryDto } from 'src/common/dto';

/**
 * Query params for a wholesale customer's payment history.
 * page (default 1) and limit (default 10, max 100) are inherited.
 */
export class GetCustomerPaymentsDto extends PaginationQueryDto {}

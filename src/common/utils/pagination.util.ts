/**
 * Converts page/limit into Prisma's skip/take.
 *
 *   const { skip, take, page, limit } = getPaginationParams(query.page, query.limit);
 */
export function getPaginationParams(
  page: number = 1,
  limit: number = 10,
): { skip: number; take: number; page: number; limit: number } {
  return { skip: (page - 1) * limit, take: limit, page, limit };
}

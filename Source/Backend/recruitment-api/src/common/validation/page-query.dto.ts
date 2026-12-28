import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PAGINATION_DEFAULTS, type PageMeta, type Paginated, type SortDirection } from '@rms/shared';
import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

/**
 * Pagination, sorting and search.
 *
 * `sortBy` is validated against an explicit allowlist by each controller before
 * it reaches the database - it is an identifier, so it cannot be bound as a
 * parameter and must never be interpolated from raw input.
 *
 * `search` is always bound as a parameter inside an ILIKE, so it is safe, but it
 * is still length-capped to keep a pathological pattern from pinning CPU.
 */
export class PageQueryDto {
  @ApiPropertyOptional({ minimum: 1, default: PAGINATION_DEFAULTS.page })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = PAGINATION_DEFAULTS.page;

  @ApiPropertyOptional({ minimum: 1, maximum: PAGINATION_DEFAULTS.maxPageSize, default: PAGINATION_DEFAULTS.pageSize })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(PAGINATION_DEFAULTS.maxPageSize)
  pageSize: number = PAGINATION_DEFAULTS.pageSize;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(64)
  sortBy?: string;

  @ApiPropertyOptional({ enum: ['asc', 'desc'], default: 'desc' })
  @IsOptional()
  @IsIn(['asc', 'desc'])
  sortDir: SortDirection = 'desc';

  @ApiPropertyOptional({ description: 'Free text search. Bound as a parameter; never interpolated.' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  search?: string;

  get skip(): number {
    return (this.page - 1) * this.pageSize;
  }

  get take(): number {
    return this.pageSize;
  }
}

export class PageMetaDto implements PageMeta {
  @ApiProperty() page!: number;
  @ApiProperty() pageSize!: number;
  @ApiProperty() totalItems!: number;
  @ApiProperty() totalPages!: number;
  @ApiProperty() hasNext!: boolean;
  @ApiProperty() hasPrevious!: boolean;
}

export function paginate<T>(items: T[], totalItems: number, query: PageQueryDto): Paginated<T> {
  const totalPages = Math.max(1, Math.ceil(totalItems / query.pageSize));

  return {
    items,
    meta: {
      page: query.page,
      pageSize: query.pageSize,
      totalItems,
      totalPages,
      hasNext: query.page < totalPages,
      hasPrevious: query.page > 1,
    },
  };
}

/**
 * Resolves a client-supplied sort field against an allowlist.
 *
 * Returns the SQL column, never the caller's string, so an ORDER BY can be
 * assembled without opening an injection hole.
 */
export function resolveSort(
  requested: string | undefined,
  allowed: Readonly<Record<string, string>>,
  fallback: string
): { column: string } {
  if (!requested) return { column: fallback };
  const column = allowed[requested];
  return { column: column ?? fallback };
}

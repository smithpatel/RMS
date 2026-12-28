import { z } from 'zod';

import { PAGINATION_DEFAULTS } from '../types/api.js';

/**
 * Reusable Zod primitives.
 *
 * These are the SAME rules the database enforces (see 005_create_constraints.sql)
 * so the user gets an inline message instead of a 500 from a CHECK violation.
 * The database remains the last line of defence - this is a usability layer,
 * never the only one.
 */

export const uuidSchema = z.string().uuid('Must be a valid identifier');

export const emailSchema = z
  .string()
  .trim()
  .min(5, 'Email is too short')
  .max(254, 'Email is too long')
  .email('Enter a valid email address')
  .transform((value) => value.toLowerCase());

/** 7-15 digits once punctuation is stripped, matching ck_candidates_mobile_digits. */
export const mobileSchema = z
  .string()
  .trim()
  .min(7, 'Enter a valid mobile number')
  .max(25, 'Enter a valid mobile number')
  .refine((value) => {
    const digits = value.replace(/\D/g, '').length;
    return digits >= 7 && digits <= 15;
  }, 'Enter a valid mobile number');

export const currencyCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{3}$/, 'Use a 3 letter currency code');

export const countryCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{2}$/, 'Use a 2 letter country code');

export const moneySchema = z
  .number({ invalid_type_error: 'Enter an amount' })
  .nonnegative('Amount cannot be negative')
  .max(9_999_999_999_999_999, 'Amount is too large')
  .refine((value) => Number.isFinite(value), 'Enter a valid amount')
  .refine(
    (value) => Math.round(value * 100) === Number((value * 100).toFixed(0)),
    'Use at most 2 decimal places'
  );

export const experienceYearsSchema = z
  .number({ invalid_type_error: 'Enter years of experience' })
  .min(0, 'Cannot be negative')
  .max(60, 'Cannot exceed 60 years');

export const ratingValueSchema = z
  .number()
  .int('Rating must be a whole number')
  .min(1, 'Rating must be between 1 and 5')
  .max(5, 'Rating must be between 1 and 5');

export const shortTextSchema = z.string().trim().min(1, 'Required').max(255, 'Too long');
export const mediumTextSchema = z.string().trim().max(2_000, 'Too long');
export const longTextSchema = z.string().trim().max(20_000, 'Too long');

/** Mandatory free text - used for decision comments where a reason is required. */
export const requiredCommentSchema = z
  .string()
  .trim()
  .min(10, 'Please give at least a short explanation')
  .max(4_000, 'Too long');

export const httpUrlSchema = z
  .string()
  .trim()
  .url('Enter a valid URL')
  .max(2_048, 'URL is too long')
  .refine((value) => /^https?:\/\//i.test(value), 'URL must start with http:// or https://');

export const linkedInUrlSchema = httpUrlSchema.refine(
  (value) => /linkedin\.com/i.test(value),
  'Enter a LinkedIn profile URL'
);

export const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use the format YYYY-MM-DD');

export const pageQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(PAGINATION_DEFAULTS.page),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(PAGINATION_DEFAULTS.maxPageSize)
    .default(PAGINATION_DEFAULTS.pageSize),
  sortBy: z.string().trim().max(64).optional(),
  sortDir: z.enum(['asc', 'desc']).default('desc'),
  // Bounded and trimmed so it can be used safely in a parameterised ILIKE.
  search: z.string().trim().max(120).optional(),
});

export type PageQueryInput = z.input<typeof pageQuerySchema>;
export type PageQueryParsed = z.output<typeof pageQuerySchema>;

/** Reusable cross-field refinements. */

export function refineSalaryRange<T extends { minSalary?: number | null; maxSalary?: number | null }>(
  schema: z.ZodType<T>
): z.ZodEffects<z.ZodType<T>> {
  return schema.refine(
    (value) =>
      value.minSalary == null ||
      value.maxSalary == null ||
      value.minSalary <= value.maxSalary,
    { message: 'Minimum salary cannot exceed maximum salary', path: ['minSalary'] }
  );
}

export function refineExperienceRange<
  T extends { minExperienceYears?: number | null; maxExperienceYears?: number | null },
>(schema: z.ZodType<T>): z.ZodEffects<z.ZodType<T>> {
  return schema.refine(
    (value) =>
      value.minExperienceYears == null ||
      value.maxExperienceYears == null ||
      value.minExperienceYears <= value.maxExperienceYears,
    { message: 'Minimum experience cannot exceed maximum experience', path: ['minExperienceYears'] }
  );
}

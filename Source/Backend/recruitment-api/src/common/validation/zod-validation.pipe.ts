import { type PipeTransform, Injectable, type ArgumentMetadata } from '@nestjs/common';
import type { FieldError } from '@rms/shared';
import { ZodError, type ZodSchema } from 'zod';

import { ValidationException } from '../errors';

/**
 * Validates and NARROWS a payload with a Zod schema.
 *
 * Using the parsed output rather than the raw body is what prevents mass
 * assignment: anything not declared in the schema is dropped before the value
 * reaches a service, so an attacker cannot smuggle `tenantId`, `isDeleted`,
 * `version` or a salary field into a create call.
 */
@Injectable()
export class ZodValidationPipe<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: ZodSchema<T>) {}

  transform(value: unknown, _metadata: ArgumentMetadata): T {
    try {
      return this.schema.parse(value);
    } catch (error) {
      if (error instanceof ZodError) {
        throw new ValidationException(toFieldErrors(error));
      }
      throw error;
    }
  }
}

export function toFieldErrors(error: ZodError): FieldError[] {
  return error.issues.map((issue) => ({
    field: issue.path.join('.') || '(root)',
    message: issue.message,
    code: issue.code,
  }));
}

/** Convenience factory so controllers read as `@Body(zodBody(createJobSchema))`. */
export function zodBody<T>(schema: ZodSchema<T>): ZodValidationPipe<T> {
  return new ZodValidationPipe(schema);
}

import { Prisma } from '@prisma/client';

/**
 * Default soft-delete filter.
 *
 * WHY THIS LIVES HERE AND NOT IN RLS
 * ----------------------------------
 * PostgreSQL applies SELECT policies to the NEW row of an UPDATE, so an
 * `is_deleted = false` predicate inside the RLS policy makes it impossible for
 * the API role to soft delete anything (reproduced against PostgreSQL 16 - see
 * the note at the top of 010_create_rls_policies.sql). RLS therefore enforces
 * tenant isolation, which is the security boundary, and this extension enforces
 * soft-delete visibility, which is a business concern.
 *
 * Behaviour:
 *   * Read operations on any model that has an `is_deleted` column get
 *     `is_deleted: false` injected automatically.
 *   * A caller that explicitly sets `is_deleted` in its own `where` keeps
 *     control - that is how restore screens list deleted rows, and those
 *     endpoints are permission gated.
 *   * `delete` / `deleteMany` are NOT rewritten. Hard deletes stay hard and
 *     remain reviewable; services call their own softDelete() helpers instead.
 *
 * Field names are snake_case because the schema is introspected from the
 * release scripts rather than hand-written - see Documentation/database.md.
 */

const SOFT_DELETE_FIELD = 'is_deleted';

const READ_OPERATIONS = new Set([
  'findFirst',
  'findFirstOrThrow',
  'findMany',
  'findUnique',
  'findUniqueOrThrow',
  'count',
  'aggregate',
  'groupBy',
]);

const SOFT_DELETE_MODELS: ReadonlySet<string> = new Set(
  Prisma.dmmf.datamodel.models
    .filter((model) => model.fields.some((field) => field.name === SOFT_DELETE_FIELD))
    .map((model) => model.name)
);

export function modelSupportsSoftDelete(model: string | undefined): boolean {
  return !!model && SOFT_DELETE_MODELS.has(model);
}

type QueryArgs = { where?: Record<string, unknown> } & Record<string, unknown>;

function callerOptedIn(args: unknown): boolean {
  const where = (args as QueryArgs | undefined)?.where;
  return !!where && typeof where === 'object' && SOFT_DELETE_FIELD in where;
}

function withNotDeleted(args: QueryArgs | undefined): QueryArgs {
  const next: QueryArgs = { ...(args ?? {}) };
  next.where = { ...(next.where ?? {}), [SOFT_DELETE_FIELD]: false };
  return next;
}

export const softDeleteExtension = Prisma.defineExtension({
  name: 'rms-soft-delete',
  query: {
    $allModels: {
      async $allOperations({ model, operation, args, query }) {
        if (!READ_OPERATIONS.has(operation) || !modelSupportsSoftDelete(model) || callerOptedIn(args)) {
          return query(args);
        }

        // findUnique only accepts unique fields in `where`, so the filter has
        // to be applied to the result rather than inside the query.
        if (operation === 'findUnique' || operation === 'findUniqueOrThrow') {
          const result = (await query(args)) as Record<string, unknown> | null;

          if (result?.[SOFT_DELETE_FIELD] === true) {
            if (operation === 'findUniqueOrThrow') {
              throw new Prisma.PrismaClientKnownRequestError('No record was found.', {
                code: 'P2025',
                clientVersion: Prisma.prismaVersion.client,
              });
            }
            return null;
          }

          return result;
        }

        return query(withNotDeleted(args as QueryArgs | undefined));
      },
    },
  },
});

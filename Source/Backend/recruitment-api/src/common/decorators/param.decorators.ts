import { createParamDecorator, type ExecutionContext } from '@nestjs/common';

import type { InterviewPrincipal, Principal } from '../tenant/request-context.service';

/**
 * Parameter decorators.
 *
 * They read from the request object that the guards populated. A controller can
 * therefore never receive an unverified principal: if the guard did not run,
 * the value is undefined and the handler fails fast.
 */

export const CurrentUser = createParamDecorator((_data: unknown, context: ExecutionContext): Principal => {
  const request = context.switchToHttp().getRequest<{ principal?: Principal }>();
  if (!request.principal) {
    throw new Error('CurrentUser used on a route that is not protected by CognitoAuthGuard.');
  }
  return request.principal;
});

export const CurrentTenantId = createParamDecorator((_data: unknown, context: ExecutionContext): string => {
  const request = context.switchToHttp().getRequest<{ principal?: Principal; interviewPrincipal?: InterviewPrincipal }>();
  const tenantId = request.principal?.tenantId ?? request.interviewPrincipal?.tenantId;
  if (!tenantId) {
    throw new Error('CurrentTenantId used on a route without an established tenant context.');
  }
  return tenantId;
});

export const CurrentInterview = createParamDecorator(
  (_data: unknown, context: ExecutionContext): InterviewPrincipal => {
    const request = context.switchToHttp().getRequest<{ interviewPrincipal?: InterviewPrincipal }>();
    if (!request.interviewPrincipal) {
      throw new Error('CurrentInterview used on a route that is not protected by InterviewTokenGuard.');
    }
    return request.interviewPrincipal;
  }
);

export const CorrelationId = createParamDecorator((_data: unknown, context: ExecutionContext): string => {
  const request = context.switchToHttp().getRequest<{ correlationId?: string }>();
  return request.correlationId ?? 'no-correlation-id';
});

export const IdempotencyKey = createParamDecorator((_data: unknown, context: ExecutionContext): string | undefined => {
  const request = context.switchToHttp().getRequest<{ headers: Record<string, string | undefined> }>();
  return request.headers['idempotency-key'];
});

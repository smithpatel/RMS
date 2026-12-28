import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { TENANT_ID_HEADER } from '@rms/shared';
import type { Request } from 'express';

import { AppConfigService } from '../../config';
import { CognitoJwtVerifier } from '../auth/cognito-jwt.verifier';
import { PrincipalResolver } from '../auth/principal.resolver';
import {
  INTERVIEW_TOKEN_KEY,
  IS_PUBLIC_KEY,
  PLATFORM_ONLY_KEY,
} from '../decorators/authorization.decorators';
import { ForbiddenException, UnauthenticatedException } from '../errors';
import { RequestContextService } from '../tenant/request-context.service';

/**
 * Authentication, applied globally.
 *
 * Deny by default: every route runs through this guard unless it is explicitly
 * marked @Public() or @InterviewTokenAuth(). A new controller is therefore
 * protected the moment it is registered, and forgetting a decorator locks a
 * route down rather than exposing it.
 */
@Injectable()
export class CognitoAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly verifier: CognitoJwtVerifier,
    private readonly resolver: PrincipalResolver,
    private readonly context: RequestContextService,
    private readonly config: AppConfigService
  ) {}

  async canActivate(executionContext: ExecutionContext): Promise<boolean> {
    const targets = [executionContext.getHandler(), executionContext.getClass()];

    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, targets)) {
      return true;
    }

    // Candidate routes are authenticated by InterviewTokenGuard instead.
    if (this.reflector.getAllAndOverride<boolean>(INTERVIEW_TOKEN_KEY, targets)) {
      return true;
    }

    const request = executionContext.switchToHttp().getRequest<Request & { principal?: unknown }>();

    const token = CognitoJwtVerifier.extractBearer(request.header('authorization'));

    if (!token) {
      throw new UnauthenticatedException();
    }

    const claims = await this.verifier.verify(token);

    const requestedTenantId = this.readTenantHint(request);
    const principal = await this.resolver.resolve(
      claims.sub,
      this.config.cognito.userPoolId,
      requestedTenantId
    );

    if (this.reflector.getAllAndOverride<boolean>(PLATFORM_ONLY_KEY, targets) && !principal.isPlatformAdmin) {
      throw new ForbiddenException();
    }

    request.principal = principal;
    this.context.setPrincipal(principal);

    return true;
  }

  /**
   * The tenant header is a HINT only. PrincipalResolver re-validates it against
   * the user's actual memberships and rejects anything else, so a forged header
   * cannot select another tenant.
   */
  private readTenantHint(request: Request): string | undefined {
    const value = request.header(TENANT_ID_HEADER);
    if (!value) return undefined;

    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
    return isUuid ? value : undefined;
  }
}

import { Injectable, Logger } from '@nestjs/common';
import { ERROR_CODES } from '@rms/shared';
import { createRemoteJWKSet, jwtVerify, type JWTPayload, type JWTVerifyGetKey } from 'jose';

import { AppConfigService } from '../../config';
import { UnauthenticatedException } from '../errors';

/**
 * Claims we rely on from a Cognito ACCESS token.
 *
 * `sub` is the only identity we trust from the token. Tenant, roles and
 * permissions are ALWAYS resolved from PostgreSQL - Cognito groups are not used
 * for tenant authorization, because a group membership change outside our
 * workflow must never silently grant access to a tenant's data.
 */
export interface CognitoAccessTokenClaims extends JWTPayload {
  sub: string;
  token_use: 'access' | 'id';
  client_id?: string;
  aud?: string | string[];
  scope?: string;
  username?: string;
  'cognito:groups'?: string[];
  auth_time?: number;
  jti?: string;
}

@Injectable()
export class CognitoJwtVerifier {
  private readonly logger = new Logger(CognitoJwtVerifier.name);
  private readonly jwks: JWTVerifyGetKey;

  constructor(private readonly config: AppConfigService) {
    // jose caches and rotates the key set, and coalesces concurrent fetches.
    this.jwks = createRemoteJWKSet(new URL(this.config.cognito.jwksUri), {
      cacheMaxAge: this.config.cognito.jwksCacheTtlMs,
      cooldownDuration: 30_000,
      timeoutDuration: 5_000,
    });
  }

  /**
   * Verifies signature, issuer, audience/client id, token use and expiry.
   * Any failure produces a generic 401 - the reason is logged, never returned,
   * so a caller cannot probe which part of the token was wrong.
   */
  async verify(token: string): Promise<CognitoAccessTokenClaims> {
    const { issuer, clientId, expectedTokenUse, clockToleranceSec } = this.config.cognito;

    let payload: JWTPayload;

    try {
      const result = await jwtVerify(token, this.jwks, {
        issuer,
        clockTolerance: clockToleranceSec,
        algorithms: ['RS256'],
      });
      payload = result.payload;
    } catch (error) {
      const reason = error instanceof Error ? error.name : 'unknown';

      if (reason === 'JWTExpired') {
        throw new UnauthenticatedException(ERROR_CODES.TOKEN_EXPIRED, 'Your session has expired. Please sign in again.');
      }

      this.logger.warn(`Token verification failed: ${reason}`);
      throw new UnauthenticatedException(ERROR_CODES.TOKEN_INVALID, 'Your session is not valid. Please sign in again.');
    }

    const claims = payload as CognitoAccessTokenClaims;

    if (claims.token_use !== expectedTokenUse) {
      this.logger.warn(`Rejected token with token_use=${claims.token_use}; expected ${expectedTokenUse}`);
      throw new UnauthenticatedException(ERROR_CODES.TOKEN_INVALID, 'Your session is not valid. Please sign in again.');
    }

    // Access tokens carry client_id; id tokens carry aud. Check whichever applies.
    const audience = claims.client_id ?? claims.aud;
    const audienceMatches = Array.isArray(audience) ? audience.includes(clientId) : audience === clientId;

    if (!audienceMatches) {
      this.logger.warn('Rejected token issued for a different app client');
      throw new UnauthenticatedException(ERROR_CODES.TOKEN_INVALID, 'Your session is not valid. Please sign in again.');
    }

    if (!claims.sub) {
      throw new UnauthenticatedException(ERROR_CODES.TOKEN_INVALID, 'Your session is not valid. Please sign in again.');
    }

    return claims;
  }

  /** Extracts a bearer token without logging any part of it. */
  static extractBearer(header: string | undefined): string | null {
    if (!header) return null;
    const [scheme, value] = header.split(' ');
    if (!scheme || scheme.toLowerCase() !== 'bearer' || !value) return null;
    return value.trim() || null;
  }
}

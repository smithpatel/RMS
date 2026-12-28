import { Controller, Get } from '@nestjs/common';
import { ApiExcludeController, ApiOperation, ApiTags } from '@nestjs/swagger';

import { AppConfigService } from '../../config';
import { PrismaService } from '../../common/database/prisma.service';
import { Public } from '../../common/decorators';
import { RequestContextService } from '../../common/tenant/request-context.service';
import { TenantTransactionService } from '../../common/database/tenant-transaction.service';

/**
 * Health endpoints for the ALB and ECS.
 *
 * `/health` is a liveness probe: cheap, no dependencies, so a slow database
 * never causes ECS to kill otherwise healthy tasks.
 * `/health/ready` is a readiness probe and does touch the database, because a
 * task that cannot reach PostgreSQL should be pulled from the target group.
 *
 * Neither response reveals version numbers, hostnames or connection strings.
 */
@ApiTags('health')
@Controller({ path: 'health', version: '1' })
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'Liveness probe' })
  liveness(): { status: 'ok'; timestamp: string } {
    return { status: 'ok', timestamp: new Date().toISOString() };
  }

  @Public()
  @Get('ready')
  @ApiOperation({ summary: 'Readiness probe' })
  async readiness(): Promise<{ status: 'ok' | 'degraded'; checks: Record<string, 'up' | 'down'> }> {
    const checks: Record<string, 'up' | 'down'> = {};

    try {
      await this.prisma.client.$queryRaw`SELECT 1`;
      checks.database = 'up';
    } catch {
      checks.database = 'down';
    }

    const healthy = Object.values(checks).every((value) => value === 'up');
    return { status: healthy ? 'ok' : 'degraded', checks };
  }
}
/** Not exposed in the public contract. */
@ApiExcludeController()
@Controller({ path: 'internal', version: '1' })
export class InternalController {
  constructor(
    private readonly config: AppConfigService,
    private readonly context: RequestContextService,
    private readonly transactions: TenantTransactionService
  ) {}

  @Public()
  @Get('config-fingerprint')
  fingerprint(): { appEnv: string; adapterMode: 'local' | 'aws'; swagger: boolean } {
    return {
      appEnv: this.config.appEnv,
      adapterMode: this.config.useLocalAdapters ? 'local' : 'aws',
      swagger: this.config.swaggerEnabled,
    };
  }

  @Get('session')
  async session() {
    const principal = this.context.principal;
    const subscription = await this.transactions.runForTenant(principal?.tenantId ?? '', async (tx) => {
      const rows = await tx.$queryRaw<Array<{ status: string; plan_code: string }>>`
        SELECT s.status, p.plan_code
          FROM rms.subscriptions s
          JOIN rms.subscription_plans p ON p.id = s.subscription_plan_id
         WHERE s.is_deleted = FALSE
         ORDER BY s.created_at DESC
         LIMIT 1
      `;
      return rows[0] ?? null;
    });
    return {
      tenantId: principal?.tenantId ?? null,
      userId: principal?.userId ?? null,
      displayName: principal?.displayName ?? null,
      roles: principal?.roles ?? [],
      subscriptionStatus: subscription?.status ?? 'EXPIRED',
      planCode: subscription?.plan_code ?? 'TRIAL',
    };
  }
}

import { MiddlewareConsumer, Module, type NestModule, RequestMethod } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';

import { CommonModule } from './common/common.module';
import { DatabaseModule } from './common/database/database.module';
import { GlobalExceptionFilter } from './common/filters/global-exception.filter';
import { CognitoAuthGuard } from './common/guards/cognito-auth.guard';
import { EntitlementGuard } from './common/guards/entitlement.guard';
import { InterviewTokenGuard } from './common/guards/interview-token.guard';
import { PermissionGuard } from './common/guards/permission.guard';
import { RequestLoggingInterceptor } from './common/interceptors/request-logging.interceptor';
import { StorageModule } from './common/storage/storage.module';
import { RequestContextMiddleware } from './common/tenant/request-context.middleware';
import { AppConfigModule, AppConfigService } from './config';
import { AuditModule } from './modules/audit/audit.module';
import { AuthorizationModule } from './modules/authorization/authorization.module';
import { AssessmentModule } from './modules/assessment/assessment.module';
import { CompaniesModule } from './modules/companies/companies.module';
import { CandidatesModule } from './modules/candidates/candidates.module';
import { EntitlementsModule } from './modules/entitlements/entitlements.module';
import { HealthModule } from './modules/health/health.module';
import { IdentityModule } from './modules/identity/identity.module';
import { InterviewsModule } from './modules/interviews/interviews.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { JobsModule } from './modules/jobs/jobs.module';
import { OffersModule } from './modules/offers/offers.module';
import { FilesModule } from './modules/files/files.module';
import { ReportingModule } from './modules/reporting/reporting.module';
import { UsersModule } from './modules/users/users.module';
import { WorkersModule } from './modules/workers/workers.module';

/**
 * Composition root.
 *
 * GUARD ORDER MATTERS and is deliberate:
 *   1. ThrottlerGuard        - cheapest, sheds load before any work
 *   2. CognitoAuthGuard      - establishes the principal (deny by default)
 *   3. InterviewTokenGuard   - the alternative candidate identity
 *   4. PermissionGuard       - coarse "may this user do this kind of thing"
 *   5. EntitlementGuard      - "does this tenant's plan include it"
 *
 * Object-level checks are intentionally NOT guards. They need the resource id
 * and the transaction, so services call ResourcePolicyService at the point of
 * use - see Documentation/authorization.md.
 */
@Module({
  imports: [
    AppConfigModule,
    DatabaseModule,
    CommonModule,
    StorageModule,
    EventEmitterModule.forRoot({ global: true, wildcard: true, maxListeners: 20 }),
    ScheduleModule.forRoot(),
    ThrottlerModule.forRootAsync({
      inject: [AppConfigService],
      useFactory: (config: AppConfigService) => ({
        throttlers: [
          {
            name: 'default',
            ttl: config.rateLimit.windowSec * 1000,
            limit: config.rateLimit.defaultMax,
          },
        ],
      }),
    }),

    AuthorizationModule,
    EntitlementsModule,
    AuditModule,
    NotificationsModule,
    IdentityModule,
    InterviewsModule,
    HealthModule,

    // Domain modules
    AssessmentModule,
    CompaniesModule,
    CandidatesModule,
    UsersModule,
    JobsModule,
    OffersModule,
    FilesModule,
    ReportingModule,

    // Background workers last: they depend on the handlers the domain modules expose.
    WorkersModule,
  ],
  providers: [
    { provide: APP_FILTER, useClass: GlobalExceptionFilter },
    { provide: APP_INTERCEPTOR, useClass: RequestLoggingInterceptor },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: CognitoAuthGuard },
    { provide: APP_GUARD, useClass: InterviewTokenGuard },
    { provide: APP_GUARD, useClass: PermissionGuard },
    { provide: APP_GUARD, useClass: EntitlementGuard },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    // Runs before the guards so a correlation id exists even for a 401.
    consumer.apply(RequestContextMiddleware).forRoutes({ path: '*', method: RequestMethod.ALL });
  }
}

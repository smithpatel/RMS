import { Global, Module } from '@nestjs/common';

import { PlatformPrismaService, PrismaService } from './prisma.service';
import { TenantTransactionService } from './tenant-transaction.service';

@Global()
@Module({
  providers: [PrismaService, PlatformPrismaService, TenantTransactionService],
  exports: [PrismaService, PlatformPrismaService, TenantTransactionService],
})
export class DatabaseModule {}

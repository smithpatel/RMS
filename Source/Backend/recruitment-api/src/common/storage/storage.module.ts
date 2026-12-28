import { Global, Logger, Module } from '@nestjs/common';

import { AppConfigService } from '../../config';
import { LocalStorageAdapter } from './local-storage.adapter';
import { S3StorageAdapter } from './s3-storage.adapter';
import { MalwareScannerPort, StoragePort } from './storage.port';

/**
 * No-op scanner used until the ClamAV Lambda is wired in.
 *
 * It deliberately does NOT mark files clean - the file module records SKIPPED,
 * so the gap is visible in the data rather than silently assumed safe.
 */
class NoopMalwareScanner extends MalwareScannerPort {
  private readonly logger = new Logger(NoopMalwareScanner.name);

  async requestScan(input: { fileAssetId: string }): Promise<void> {
    this.logger.debug(`Malware scanning not configured; asset ${input.fileAssetId} recorded as SKIPPED.`);
  }
}

@Global()
@Module({
  providers: [
    LocalStorageAdapter,
    S3StorageAdapter,
    {
      provide: StoragePort,
      inject: [AppConfigService, LocalStorageAdapter, S3StorageAdapter],
      useFactory: (config: AppConfigService, local: LocalStorageAdapter, s3: S3StorageAdapter) =>
        config.useLocalAdapters ? local : s3,
    },
    { provide: MalwareScannerPort, useClass: NoopMalwareScanner },
  ],
  exports: [StoragePort, MalwareScannerPort, LocalStorageAdapter],
})
export class StorageModule {}

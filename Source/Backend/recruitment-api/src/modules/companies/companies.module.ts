import { Module } from '@nestjs/common';

import { CompaniesController } from './companies.controller';
import { CompaniesService } from './companies.service';
import { CompanyBrandingController } from './company-branding.controller';
import { CompanyBrandingService } from './company-branding.service';

@Module({
  controllers: [CompaniesController, CompanyBrandingController],
  providers: [CompaniesService, CompanyBrandingService],
  exports: [CompaniesService, CompanyBrandingService],
})
export class CompaniesModule {}

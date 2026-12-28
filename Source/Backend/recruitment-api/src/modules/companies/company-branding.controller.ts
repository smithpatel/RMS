import { Body, Controller, Get, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from '@rms/shared';

import { Audited, RequirePermissions } from '../../common/decorators';
import { CompanyBrandingService } from './company-branding.service';
import { UpdateCompanyBrandingDto, UpdateCompanyLogoDto } from './dto/company-branding.dto';

@ApiTags('company branding')
@ApiBearerAuth()
@Controller({ path: 'companies/current/branding', version: '1' })
export class CompanyBrandingController {
  constructor(private readonly branding: CompanyBrandingService) {}

  @Get()
  @ApiOperation({ summary: 'Get branding for the authenticated tenant' })
  getBranding() {
    return this.branding.getBranding();
  }

  @Put('details')
  @RequirePermissions(PERMISSIONS.COMPANY_UPDATE)
  @Audited('company.branding_updated', 'company')
  @ApiOperation({ summary: 'Update the authenticated tenant company details' })
  updateDetails(@Body() dto: UpdateCompanyBrandingDto) {
    return this.branding.updateDetails(dto);
  }

  @Put('logo')
  @RequirePermissions(PERMISSIONS.COMPANY_UPLOAD_LOGO)
  @Audited('company.logo_updated', 'company')
  @ApiOperation({ summary: 'Set or remove the authenticated tenant company logo' })
  setLogo(@Body() dto: UpdateCompanyLogoDto) {
    return this.branding.setLogo(dto.fileAssetId ?? null);
  }
}

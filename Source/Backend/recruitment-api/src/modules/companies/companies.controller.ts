import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from '@rms/shared';

import { Idempotent, PlatformOnly, RequirePermissions } from '../../common/decorators';
import { CompaniesService } from './companies.service';
import {
  AssignPlanDto,
  CompanyListQueryDto,
  CreateCompanyDto,
  SoftDeleteCompanyDto,
  ToggleCompanyLoginDto,
  UpdateCompanyDto,
} from './dto/company.dto';

/**
 * Super Admin company management.
 *
 * @PlatformOnly() is applied at the class level, so every route here is
 * unreachable from a customer tenant regardless of what permissions that
 * tenant's users hold.
 */
@ApiTags('companies')
@PlatformOnly()
@Controller({ path: 'companies', version: '1' })
export class CompaniesController {
  constructor(private readonly companies: CompaniesService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.COMPANY_READ)
  @ApiOperation({ summary: 'List companies with plan and usage counts' })
  list(@Query() query: CompanyListQueryDto) {
    return this.companies.list(query);
  }

  @Get(':companyId')
  @RequirePermissions(PERMISSIONS.COMPANY_READ)
  @ApiOperation({ summary: 'Get a single company' })
  getById(@Param('companyId', ParseUUIDPipe) companyId: string) {
    return this.companies.getById(companyId);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.COMPANY_CREATE, PERMISSIONS.USER_CREATE)
  @Idempotent('company.create')
  @ApiOperation({
    summary: 'Create a company, its first Company Admin and its subscription',
    description:
      'One transaction creates the tenant, company, settings, subscription and admin user. The Cognito identity is provisioned asynchronously by the outbox worker, so the admin can sign in shortly after this returns.',
  })
  create(@Body() dto: CreateCompanyDto) {
    return this.companies.create(dto);
  }

  @Put(':companyId')
  @RequirePermissions(PERMISSIONS.COMPANY_UPDATE)
  @ApiOperation({ summary: 'Update company details', description: 'Requires the version from the last read.' })
  update(@Param('companyId', ParseUUIDPipe) companyId: string, @Body() dto: UpdateCompanyDto) {
    return this.companies.update(companyId, dto);
  }

  @Patch(':companyId/login')
  @RequirePermissions(PERMISSIONS.COMPANY_ENABLE_LOGIN)
  @ApiOperation({
    summary: 'Enable or disable tenant login',
    description: 'Blocks sign-in and all API access immediately. No data is deleted.',
  })
  setLoginEnabled(
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Body() dto: ToggleCompanyLoginDto
  ) {
    return this.companies.setLoginEnabled(companyId, dto);
  }

  @Delete(':companyId')
  @RequirePermissions(PERMISSIONS.COMPANY_DELETE)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Soft delete a company', description: 'Retains all data and disables tenant access.' })
  async softDelete(
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Body() dto: SoftDeleteCompanyDto
  ): Promise<void> {
    await this.companies.softDelete(companyId, dto);
  }

  @Post(':companyId/restore')
  @RequirePermissions(PERMISSIONS.COMPANY_RESTORE)
  @ApiOperation({
    summary: 'Restore a soft-deleted company',
    description: 'Login stays disabled afterwards and must be re-enabled deliberately.',
  })
  restore(@Param('companyId', ParseUUIDPipe) companyId: string) {
    return this.companies.restore(companyId);
  }

  @Put(':companyId/subscription')
  @RequirePermissions(PERMISSIONS.SUBSCRIPTION_MANAGE)
  @ApiOperation({ summary: 'Assign a subscription plan' })
  assignPlan(@Param('companyId', ParseUUIDPipe) companyId: string, @Body() dto: AssignPlanDto) {
    return this.companies.assignPlan(companyId, dto);
  }
}

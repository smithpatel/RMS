import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from '@rms/shared';
import { RequirePermissions } from '../../common/decorators/authorization.decorators';
import { ReportingService } from './reporting.service';
@ApiTags('Reporting') @ApiBearerAuth() @Controller('reports')
export class ReportingController { constructor(private readonly reporting: ReportingService) {} @Get('dashboard') @RequirePermissions(PERMISSIONS.REPORT_VIEW) @ApiOperation({ summary: 'Get tenant pipeline dashboard aggregates' }) dashboard() { return this.reporting.dashboard(); } }

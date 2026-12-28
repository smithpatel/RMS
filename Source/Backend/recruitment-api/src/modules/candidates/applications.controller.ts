import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Put,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from '@rms/shared';

import { Audited, RequirePermissions } from '../../common/decorators/authorization.decorators';

import { CandidatesService } from './candidates.service';
import { UpdateApplicationDto } from './dto/candidate.dto';

/**
 * Applications are addressable in their own right because a recruiter works a
 * pipeline by job, not by candidate.
 */
@ApiTags('Applications')
@ApiBearerAuth()
@Controller('applications')
export class ApplicationsController {
  constructor(private readonly candidates: CandidatesService) {}

  @Get(':applicationId')
  @RequirePermissions(PERMISSIONS.CANDIDATE_READ)
  @ApiOperation({ summary: 'Get an application' })
  getById(@Param('applicationId', ParseUUIDPipe) applicationId: string) {
    return this.candidates.getApplication(applicationId);
  }

  @Put(':applicationId')
  @RequirePermissions(PERMISSIONS.CANDIDATE_UPDATE)
  @Audited('application.updated', 'candidate_job_application')
  @ApiOperation({
    summary: 'Update an application status, stage or assignees',
    description: 'A closed application cannot be reopened; apply the candidate again instead.',
  })
  update(
    @Param('applicationId', ParseUUIDPipe) applicationId: string,
    @Body() dto: UpdateApplicationDto
  ) {
    return this.candidates.updateApplication(applicationId, dto);
  }
}

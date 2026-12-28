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
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { FEATURES, PERMISSIONS } from '@rms/shared';

import {
  Audited,
  Idempotent,
  RequireFeatures,
  RequirePermissions,
} from '../../common/decorators/authorization.decorators';

import {
  ChangeJobStatusDto,
  CreateJobDto,
  JobListQueryDto,
  JobSalaryPermissionsDto,
  UpdateJobDto,
} from './dto/job.dto';
import { JobsService } from './jobs.service';

@ApiTags('Jobs')
@ApiBearerAuth()
@Controller('jobs')
export class JobsController {
  constructor(private readonly jobs: JobsService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.JOB_READ)
  @ApiOperation({
    summary: 'List job requirements',
    description:
      'Returns only the jobs the caller may see. Company Admin sees every job in the company; everyone else sees the jobs they are assigned to. The salary band is present only when the per-job salary matrix allows it.',
  })
  list(@Query() query: JobListQueryDto) {
    return this.jobs.list(query);
  }

  @Get('assignable-recruiters')
  @RequirePermissions(PERMISSIONS.JOB_READ)
  @ApiOperation({ summary: 'List active recruiters assignable to a job in this company' })
  listAssignableRecruiters() {
    return this.jobs.listAssignableRecruiters();
  }

  @Get(':jobId')
  @RequirePermissions(PERMISSIONS.JOB_READ)
  @ApiOperation({ summary: 'Get a single job requirement' })
  @ApiResponse({ status: 404, description: 'Not found, or not visible to the caller.' })
  getById(@Param('jobId', ParseUUIDPipe) jobId: string) {
    return this.jobs.getById(jobId);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.JOB_CREATE)
  @RequireFeatures(FEATURES.MAX_ACTIVE_JOBS)
  @Idempotent('job.create')
  @Audited('job.created', 'job_requirement')
  @ApiOperation({
    summary: 'Create a job requirement',
    description: 'The job is created in DRAFT. Publish it with PATCH /jobs/{jobId}/status.',
  })
  create(@Body() dto: CreateJobDto) {
    return this.jobs.create(dto);
  }

  @Put(':jobId')
  @RequirePermissions(PERMISSIONS.JOB_UPDATE)
  @Audited('job.updated', 'job_requirement')
  @ApiOperation({
    summary: 'Update a job requirement',
    description:
      'Send the version from the last read. A mismatch returns 409 rather than overwriting a concurrent edit.',
  })
  @ApiResponse({ status: 409, description: 'The job was changed by someone else.' })
  update(@Param('jobId', ParseUUIDPipe) jobId: string, @Body() dto: UpdateJobDto) {
    return this.jobs.update(jobId, dto);
  }

  @Patch(':jobId/status')
  @RequirePermissions(PERMISSIONS.JOB_UPDATE)
  @Audited('job.status_changed', 'job_requirement')
  @ApiOperation({
    summary: 'Change job status',
    description:
      'DRAFT to OPEN publishes the job and consumes a plan seat. CLOSED and CANCELLED are terminal.',
  })
  changeStatus(
    @Param('jobId', ParseUUIDPipe) jobId: string,
    @Body() dto: ChangeJobStatusDto
  ) {
    return this.jobs.changeStatus(jobId, dto);
  }

  @Put(':jobId/salary-permissions')
  @RequirePermissions(PERMISSIONS.JOB_CONFIGURE_SALARY_ACCESS)
  @Audited('job.salary_access_configured', 'job_requirement')
  @ApiOperation({
    summary: 'Configure who may see the salary band for this job',
    description:
      'Grants are per role capacity and only take effect for users actually assigned to this job in that capacity.',
  })
  updateSalaryPermissions(
    @Param('jobId', ParseUUIDPipe) jobId: string,
    @Body() dto: JobSalaryPermissionsDto
  ) {
    return this.jobs.updateSalaryPermissions(jobId, dto);
  }

  @Delete(':jobId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermissions(PERMISSIONS.JOB_DELETE)
  @Audited('job.soft_deleted', 'job_requirement')
  @ApiOperation({
    summary: 'Soft delete a job requirement',
    description:
      'Refused once candidates have applied; close or cancel the job instead so the hiring record survives.',
  })
  async softDelete(@Param('jobId', ParseUUIDPipe) jobId: string): Promise<void> {
    await this.jobs.softDelete(jobId);
  }
}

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

import { CandidatesService } from './candidates.service';
import {
  ApplyToJobDto,
  AttachDocumentDto,
  CandidateListQueryDto,
  ChangeCandidateStatusDto,
  CreateCandidateDto,
  DuplicateCheckQueryDto,
  UpdateCandidateDto,
} from './dto/candidate.dto';

@ApiTags('Candidates')
@ApiBearerAuth()
@Controller('candidates')
export class CandidatesController {
  constructor(private readonly candidates: CandidatesService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.CANDIDATE_READ)
  @ApiOperation({
    summary: 'List candidates',
    description:
      'Scoped to the candidates the caller owns or is assigned to through a job. Compensation is present only when the per-job salary matrix allows it.',
  })
  list(@Query() query: CandidateListQueryDto) {
    return this.candidates.list(query);
  }

  @Get('duplicate-check')
  @RequirePermissions(PERMISSIONS.CANDIDATE_CREATE)
  @ApiOperation({
    summary: 'Check whether a candidate already exists',
    description:
      'Returns only whether a match exists and its reference number, never the record itself, because the match may belong to another recruiter.',
  })
  checkDuplicate(@Query() query: DuplicateCheckQueryDto) {
    return this.candidates.checkDuplicate(query);
  }

  @Get(':candidateId')
  @RequirePermissions(PERMISSIONS.CANDIDATE_READ)
  @ApiOperation({ summary: 'Get a candidate' })
  @ApiResponse({ status: 404, description: 'Not found, or not visible to the caller.' })
  getById(@Param('candidateId', ParseUUIDPipe) candidateId: string) {
    return this.candidates.getById(candidateId);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.CANDIDATE_CREATE)
  @RequireFeatures(FEATURES.MAX_CANDIDATES)
  @Idempotent('candidate.create')
  @Audited('candidate.created', 'candidate')
  @ApiOperation({
    summary: 'Create a candidate',
    description:
      'Rejected with 409 when the email or mobile number already exists in this company.',
  })
  @ApiResponse({ status: 409, description: 'A candidate with that email or mobile already exists.' })
  create(@Body() dto: CreateCandidateDto) {
    if (process.env.DEBUG_AUTH === 'true') debugger;
    return this.candidates.create(dto);
  }

  @Put(':candidateId')
  @RequirePermissions(PERMISSIONS.CANDIDATE_UPDATE)
  @Audited('candidate.updated', 'candidate')
  @ApiOperation({ summary: 'Update a candidate' })
  @ApiResponse({ status: 409, description: 'The candidate was changed by someone else.' })
  update(
    @Param('candidateId', ParseUUIDPipe) candidateId: string,
    @Body() dto: UpdateCandidateDto
  ) {
    return this.candidates.update(candidateId, dto);
  }

  @Patch(':candidateId/status')
  @RequirePermissions(PERMISSIONS.CANDIDATE_UPDATE)
  @Audited('candidate.status_changed', 'candidate')
  @ApiOperation({ summary: 'Change candidate status' })
  changeStatus(
    @Param('candidateId', ParseUUIDPipe) candidateId: string,
    @Body() dto: ChangeCandidateStatusDto
  ) {
    return this.candidates.changeStatus(candidateId, dto);
  }

  @Get(':candidateId/history')
  @RequirePermissions(PERMISSIONS.CANDIDATE_READ)
  @ApiOperation({ summary: 'Candidate status history' })
  listStatusHistory(@Param('candidateId', ParseUUIDPipe) candidateId: string) {
    return this.candidates.listStatusHistory(candidateId);
  }

  @Get(':candidateId/applications')
  @RequirePermissions(PERMISSIONS.CANDIDATE_READ)
  @ApiOperation({ summary: 'List the jobs this candidate has applied to' })
  listApplications(@Param('candidateId', ParseUUIDPipe) candidateId: string) {
    return this.candidates.listApplications(candidateId);
  }

  @Post(':candidateId/applications')
  @RequirePermissions(PERMISSIONS.CANDIDATE_ASSIGN_JOB)
  @Idempotent('candidate.apply')
  @Audited('candidate.applied_to_job', 'candidate_job_application')
  @ApiOperation({
    summary: 'Apply a candidate to a job',
    description:
      'Requires recorded consent and an open job. A second open application for the same job is refused; re-applying after a closed one starts a new attempt.',
  })
  applyToJob(
    @Param('candidateId', ParseUUIDPipe) candidateId: string,
    @Body() dto: ApplyToJobDto
  ) {
    return this.candidates.applyToJob(candidateId, dto);
  }

  @Post(':candidateId/documents')
  @RequirePermissions(PERMISSIONS.CANDIDATE_UPDATE)
  @Audited('candidate.document_attached', 'candidate')
  @ApiOperation({
    summary: 'Attach an uploaded document',
    description: 'The file must already be uploaded and confirmed through the files endpoints.',
  })
  attachDocument(
    @Param('candidateId', ParseUUIDPipe) candidateId: string,
    @Body() dto: AttachDocumentDto
  ) {
    return this.candidates.attachDocument(candidateId, dto);
  }

  @Delete(':candidateId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermissions(PERMISSIONS.CANDIDATE_DELETE)
  @Audited('candidate.soft_deleted', 'candidate')
  @ApiOperation({
    summary: 'Soft delete a candidate',
    description: 'Refused while any application is still open.',
  })
  async softDelete(@Param('candidateId', ParseUUIDPipe) candidateId: string): Promise<void> {
    await this.candidates.softDelete(candidateId);
  }
}

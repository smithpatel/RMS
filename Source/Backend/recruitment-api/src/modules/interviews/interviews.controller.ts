import { Body, Controller, Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { InterviewTokenAuth, RequirePermissions } from '../../common/decorators/authorization.decorators';
import { CurrentInterview } from '../../common/decorators/param.decorators';
import { PERMISSIONS } from '@rms/shared';
import type { InterviewPrincipal } from '../../common/tenant/request-context.service';
import { InterviewsService } from './interviews.service';
import { CompleteVideoUploadDto, RequestVideoUploadDto, SaveAnswerDto } from './dto/interview.dto';

@ApiTags('Interviews')
@ApiBearerAuth()
@Controller('interviews')
export class InterviewsController {
  constructor(private readonly interviews: InterviewsService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.INTERVIEW_REVIEW)
  @ApiOperation({ summary: 'List tenant interviews for reviewer calendars' })
  list() { return this.interviews.list(); }

  @Post('applications/:applicationId/invite')
  @RequirePermissions(PERMISSIONS.CANDIDATE_SEND_INTERVIEW)
  @ApiOperation({ summary: 'Invite a candidate to a published assessment version' })
  invite(@Param('applicationId', ParseUUIDPipe) applicationId: string, @Body('questionSetVersionId', ParseUUIDPipe) versionId: string) {
    return this.interviews.invite(applicationId, versionId);
  }
}

@ApiTags('Candidate interview')
@ApiSecurity('interview-token')
@Controller('candidate-interview')
@InterviewTokenAuth()
export class CandidateInterviewController {
  constructor(private readonly interviews: InterviewsService) {}

  @Post('open')
  @ApiOperation({ summary: 'Open or resume an interview session' })
  open(@CurrentInterview() principal: InterviewPrincipal) { return this.interviews.open(principal); }

  @Post('questions/:questionId/answer')
  @ApiOperation({ summary: 'Autosave an answer' })
  saveAnswer(@CurrentInterview() principal: InterviewPrincipal, @Param('questionId', ParseUUIDPipe) questionId: string, @Body() dto: SaveAnswerDto) { return this.interviews.saveAnswer(principal, questionId, dto); }

  @Post('questions/:questionId/video-upload')
  @ApiOperation({ summary: 'Request a candidate video upload URL' })
  requestVideoUpload(@CurrentInterview() principal: InterviewPrincipal, @Param('questionId', ParseUUIDPipe) questionId: string, @Body() dto: RequestVideoUploadDto) { return this.interviews.requestVideoUpload(principal, questionId, dto); }

  @Post('questions/:questionId/video-upload/:fileAssetId/complete')
  @ApiOperation({ summary: 'Complete and attach a candidate video upload' })
  completeVideoUpload(@CurrentInterview() principal: InterviewPrincipal, @Param('questionId', ParseUUIDPipe) questionId: string, @Param('fileAssetId', ParseUUIDPipe) fileAssetId: string, @Body() dto: CompleteVideoUploadDto) { return this.interviews.completeVideoUpload(principal, questionId, fileAssetId, dto); }

  @Post('submit')
  @ApiOperation({ summary: 'Submit the interview' })
  submit(@CurrentInterview() principal: InterviewPrincipal) { return this.interviews.submit(principal); }
}

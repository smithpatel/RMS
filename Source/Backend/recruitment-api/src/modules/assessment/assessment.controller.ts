import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from '@rms/shared';

import { Audited, RequirePermissions } from '../../common/decorators/authorization.decorators';
import { AssessmentService } from './assessment.service';
import {
  AddVersionQuestionDto,
  CreateQuestionDto,
  CreateQuestionSetDto,
  CreateVersionDto,
  CreateEvaluationDto,
  CreateHiringDecisionDto,
  QuestionListQueryDto,
  QuestionSetListQueryDto,
  UpdateQuestionDto,
  UpdateQuestionSetDto,
  UpdateVersionDto,
  UpdateVersionQuestionDto,
} from './dto/assessment.dto';

@ApiTags('Assessment authoring')
@ApiBearerAuth()
@Controller('assessment')
export class AssessmentController {
  constructor(private readonly assessment: AssessmentService) {}

  @Get('questions')
  @RequirePermissions(PERMISSIONS.QUESTION_READ)
  @ApiOperation({ summary: 'List question-bank items' })
  listQuestions(@Query() query: QuestionListQueryDto) { return this.assessment.listQuestions(query); }

  @Get('questions/:questionId')
  @RequirePermissions(PERMISSIONS.QUESTION_READ)
  @ApiOperation({ summary: 'Get a question, including its answer key' })
  getQuestion(@Param('questionId', ParseUUIDPipe) id: string) { return this.assessment.getQuestion(id); }

  @Post('questions')
  @RequirePermissions(PERMISSIONS.QUESTION_CREATE)
  @Audited('question.created', 'question_bank')
  @ApiOperation({ summary: 'Create a question-bank item' })
  createQuestion(@Body() dto: CreateQuestionDto) { return this.assessment.createQuestion(dto); }

  @Put('questions/:questionId')
  @RequirePermissions(PERMISSIONS.QUESTION_UPDATE)
  @Audited('question.updated', 'question_bank')
  @ApiOperation({ summary: 'Update an unused question-bank item' })
  updateQuestion(@Param('questionId', ParseUUIDPipe) id: string, @Body() dto: UpdateQuestionDto) { return this.assessment.updateQuestion(id, dto); }

  @Get('sets')
  @RequirePermissions(PERMISSIONS.QUESTION_SET_READ)
  @ApiOperation({ summary: 'List question sets' })
  listSets(@Query() query: QuestionSetListQueryDto) { return this.assessment.listSets(query); }

  @Get('sets/:setId')
  @RequirePermissions(PERMISSIONS.QUESTION_SET_READ)
  @ApiOperation({ summary: 'Get a question set' })
  getSet(@Param('setId', ParseUUIDPipe) id: string) { return this.assessment.getSet(id); }

  @Post('sets')
  @RequirePermissions(PERMISSIONS.QUESTION_SET_CREATE)
  @Audited('question_set.created', 'question_set')
  @ApiOperation({ summary: 'Create a draft question set' })
  createSet(@Body() dto: CreateQuestionSetDto) { return this.assessment.createSet(dto); }

  @Put('sets/:setId')
  @RequirePermissions(PERMISSIONS.QUESTION_SET_UPDATE)
  @Audited('question_set.updated', 'question_set')
  @ApiOperation({ summary: 'Update question-set details' })
  updateSet(@Param('setId', ParseUUIDPipe) id: string, @Body() dto: UpdateQuestionSetDto) { return this.assessment.updateSet(id, dto); }

  @Get('sets/:setId/versions')
  @RequirePermissions(PERMISSIONS.QUESTION_SET_READ)
  @ApiOperation({ summary: 'List question-set version history' })
  listVersions(@Param('setId', ParseUUIDPipe) id: string) { return this.assessment.listVersions(id); }

  @Post('sets/:setId/versions')
  @RequirePermissions(PERMISSIONS.QUESTION_SET_UPDATE)
  @Audited('question_set.version_created', 'question_set_version')
  @ApiOperation({ summary: 'Create a new editable version' })
  createVersion(@Param('setId', ParseUUIDPipe) id: string, @Body() dto: CreateVersionDto) { return this.assessment.createVersion(id, dto); }

  @Put('versions/:versionId')
  @RequirePermissions(PERMISSIONS.QUESTION_SET_UPDATE)
  @Audited('question_set.version_updated', 'question_set_version')
  @ApiOperation({ summary: 'Update draft assessment settings' })
  updateVersion(@Param('versionId', ParseUUIDPipe) id: string, @Body() dto: UpdateVersionDto) { return this.assessment.updateVersion(id, dto); }

  @Get('versions/:versionId')
  @RequirePermissions(PERMISSIONS.QUESTION_SET_READ)
  @ApiOperation({ summary: 'Get a question-set version and its questions' })
  getVersion(@Param('versionId', ParseUUIDPipe) id: string) { return this.assessment.getVersion(id); }

  @Post('versions/:versionId/questions')
  @RequirePermissions(PERMISSIONS.QUESTION_SET_UPDATE)
  @Audited('question_set.question_added', 'question_set_version')
  @ApiOperation({ summary: 'Add a question to a draft version' })
  addVersionQuestion(@Param('versionId', ParseUUIDPipe) id: string, @Body() dto: AddVersionQuestionDto) { return this.assessment.addVersionQuestion(id, dto); }

  @Put('versions/:versionId/questions/:versionQuestionId')
  @RequirePermissions(PERMISSIONS.QUESTION_SET_UPDATE)
  @Audited('question_set.question_updated', 'question_set_question')
  @ApiOperation({ summary: 'Update a question in a draft version' })
  updateVersionQuestion(@Param('versionId', ParseUUIDPipe) versionId: string, @Param('versionQuestionId', ParseUUIDPipe) questionId: string, @Body() dto: UpdateVersionQuestionDto) {
    return this.assessment.updateVersionQuestion(versionId, questionId, dto);
  }

  @Delete('versions/:versionId/questions/:versionQuestionId')
  @RequirePermissions(PERMISSIONS.QUESTION_SET_UPDATE)
  @Audited('question_set.question_removed', 'question_set_question')
  @ApiOperation({ summary: 'Remove a question from a draft version' })
  removeVersionQuestion(@Param('versionId', ParseUUIDPipe) versionId: string, @Param('versionQuestionId', ParseUUIDPipe) questionId: string) {
    return this.assessment.removeVersionQuestion(versionId, questionId);
  }

  @Post('versions/:versionId/publish')
  @RequirePermissions(PERMISSIONS.QUESTION_SET_PUBLISH)
  @Audited('question_set.published', 'question_set_version')
  @ApiOperation({ summary: 'Publish a draft version immutably' })
  publishVersion(@Param('versionId', ParseUUIDPipe) id: string) { return this.assessment.publishVersion(id); }

  @Post('evaluations/:interviewId')
  @RequirePermissions(PERMISSIONS.INTERVIEW_EVALUATE)
  @Audited('interview.evaluated', 'candidate_evaluation')
  @ApiOperation({ summary: 'Submit a reviewer evaluation for a submitted interview' })
  submitEvaluation(@Param('interviewId', ParseUUIDPipe) id: string, @Body() dto: CreateEvaluationDto) {
    return this.assessment.submitEvaluation(id, dto);
  }

  @Get('reviews/:interviewId')
  @RequirePermissions(PERMISSIONS.INTERVIEW_REVIEW)
  @ApiOperation({ summary: 'Load submitted interview answers for review' })
  getReview(@Param('interviewId', ParseUUIDPipe) id: string) {
    return this.assessment.getReview(id);
  }

  @Post('decisions/:interviewId')
  @RequirePermissions(PERMISSIONS.INTERVIEW_EVALUATE)
  @Audited('hiring_decision.created', 'hiring_decision')
  @ApiOperation({ summary: 'Record a hiring decision for an interview' })
  createHiringDecision(@Param('interviewId', ParseUUIDPipe) id: string, @Body() dto: CreateHiringDecisionDto) {
    return this.assessment.createHiringDecision(id, dto);
  }
}

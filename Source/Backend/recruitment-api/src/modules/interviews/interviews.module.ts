import { Module } from '@nestjs/common';

import { InterviewsController, CandidateInterviewController } from './interviews.controller';
import { InterviewsService } from './interviews.service';

@Module({
  controllers: [InterviewsController, CandidateInterviewController],
  providers: [InterviewsService],
  exports: [InterviewsService],
})
export class InterviewsModule {}

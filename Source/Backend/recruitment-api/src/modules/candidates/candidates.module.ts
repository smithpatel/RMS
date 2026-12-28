import { Module } from '@nestjs/common';

import { ApplicationsController } from './applications.controller';
import { CandidatesController } from './candidates.controller';
import { CandidatesService } from './candidates.service';

@Module({
  controllers: [CandidatesController, ApplicationsController],
  providers: [CandidatesService],
  exports: [CandidatesService],
})
export class CandidatesModule {}

import { Injectable } from '@nestjs/common';
import { TenantTransactionService } from '../../common/database/tenant-transaction.service';

@Injectable()
export class ReportingService {
  constructor(private readonly transactions: TenantTransactionService) {}
  async dashboard() {
    return this.transactions.run(async (tx) => {
      const pipeline = await tx.$queryRaw<Array<{ application_status: string; total: string }>>`SELECT application_status, count(*)::text AS total FROM rms.candidate_job_applications WHERE is_deleted = FALSE GROUP BY application_status ORDER BY application_status`;
      const interviews = await tx.$queryRaw<Array<{ interview_status: string; total: string }>>`SELECT interview_status, count(*)::text AS total FROM rms.interviews WHERE is_deleted = FALSE GROUP BY interview_status ORDER BY interview_status`;
      const offers = await tx.$queryRaw<Array<{ offer_status: string; total: string }>>`SELECT offer_status, count(*)::text AS total FROM rms.offer_letters WHERE is_deleted = FALSE GROUP BY offer_status ORDER BY offer_status`;
      const summary = await tx.$queryRaw<Array<{ candidates: string; open_jobs: string; interviews_this_week: string }>>`SELECT (SELECT count(*) FROM rms.candidates WHERE is_deleted = FALSE AND candidate_status IN ('NEW', 'SCREENING', 'ACTIVE', 'ON_HOLD'))::text AS candidates, (SELECT count(*) FROM rms.job_requirements WHERE is_deleted = FALSE AND job_status = 'OPEN')::text AS open_jobs, (SELECT count(*) FROM rms.interviews WHERE is_deleted = FALSE AND scheduled_start_at >= date_trunc('week', CURRENT_TIMESTAMP) AND scheduled_start_at < date_trunc('week', CURRENT_TIMESTAMP) + INTERVAL '7 days')::text AS interviews_this_week`;
      return { generatedAt: new Date().toISOString(), summary: { candidates: Number(summary[0]?.candidates ?? 0), openJobs: Number(summary[0]?.open_jobs ?? 0), interviewsThisWeek: Number(summary[0]?.interviews_this_week ?? 0) }, pipeline: pipeline.map((row) => ({ status: row.application_status, total: Number(row.total) })), interviews: interviews.map((row) => ({ status: row.interview_status, total: Number(row.total) })), offers: offers.map((row) => ({ status: row.offer_status, total: Number(row.total) })) };
    });
  }
}

import { ArrowUpRight, BriefcaseBusiness, CalendarDays, Check, CheckCircle2, ChevronRight, Download, Send, TrendingUp } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { applyCandidateToJob, changeOfferStatus, createOffer, fetchCandidateReview, fetchCandidateRows, fetchJobRows, fetchOfferDetail, fetchOfferLetterTemplates, fetchOffers, fetchPublishedQuestionSets, inviteCandidate, saveOfferLetterTemplate, updateCandidateReview, updateCandidateStatus, type CandidateReviewApplication, type OfferDetail, type OfferLetterTemplate, type OfferListItem, type QuestionSetSummary } from '../../app/api';
import { BusyIndicator, ScreenHeading } from '../shared/ScreenPrimitives';
import './HiringScreens.css';

export function InterviewLinksScreen() {
  return <ApplicationAssignmentGate />;
}

function ApplicationAssignmentGate() {
  const [candidates, setCandidates] = useState<Array<{ id: string; name: string; hasApplications: boolean }>>([]);
  const [openJobs, setOpenJobs] = useState<Array<{ id: string; title: string }>>([]);
  const [candidateId, setCandidateId] = useState('');
  const [jobRequirementId, setJobRequirementId] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([fetchCandidateRows(controller.signal), fetchJobRows('', controller.signal)])
      .then(([candidateResult, jobResult]) => {
        const options = candidateResult.rows.map((candidate) => ({ id: candidate.id, name: candidate.name, hasApplications: candidate.activity !== 'No applications yet' }));
        const jobs = jobResult.rows.filter((job) => job.stage === 'Open').map((job) => ({ id: job.id, title: job.title }));
        setCandidates(options);
        setOpenJobs(jobs);
        setCandidateId(options.find((candidate) => !candidate.hasApplications)?.id ?? options[0]?.id ?? '');
        setJobRequirementId(jobs[0]?.id ?? '');
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'Unable to load candidates and open jobs.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);

  const selectedCandidate = candidates.find((candidate) => candidate.id === candidateId);
  if (!loading && selectedCandidate?.hasApplications) return <LiveInterviewLinksScreen key={candidateId} />;

  const assignCandidate = async () => {
    if (!candidateId || !jobRequirementId) return;
    setSaving(true);
    setError('');
    try {
      await applyCandidateToJob(candidateId, jobRequirementId);
      setCandidates((current) => current.map((candidate) => candidate.id === candidateId ? { ...candidate, hasApplications: true } : candidate));
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : 'Unable to assign candidate to job.');
    } finally {
      setSaving(false);
    }
  };

  return <><ScreenHeading eyebrow="Candidate outreach" title="Interview links" description="Assign a candidate to an open role before sending a secure invitation." action="New invitation" /><section className="panel invitation-panel"><div className="panel-heading"><div><p className="eyebrow">Application required</p><h2>Assign candidate to a job</h2></div><Send size={20} /></div>{loading ? <p className="muted-text"><BusyIndicator label="Loading candidates and open jobs..." /></p> : <div className="form-grid"><label className="field-label">Candidate<select className="form-input" value={candidateId} onChange={(event) => setCandidateId(event.target.value)}>{candidates.map((candidate) => <option value={candidate.id} key={candidate.id}>{candidate.name}{candidate.hasApplications ? ' · Already assigned' : ''}</option>)}</select></label><label className="field-label">Open job<select className="form-input" value={jobRequirementId} onChange={(event) => setJobRequirementId(event.target.value)} disabled={!openJobs.length}>{openJobs.length ? openJobs.map((job) => <option value={job.id} key={job.id}>{job.title}</option>) : <option value="">No open jobs available</option>}</select></label></div>}{error && <div className="error-message">{error}</div>}<button className="primary-button" onClick={() => void assignCandidate()} disabled={loading || saving || !candidateId || !jobRequirementId || Boolean(selectedCandidate?.hasApplications)}>{saving ? 'Assigning...' : 'Assign candidate to job'}</button></section></>;
}

function LiveInterviewLinksScreen() {
  const [candidates, setCandidates] = useState<Array<{ id: string; name: string; hasApplications: boolean }>>([]);
  const [questionSets, setQuestionSets] = useState<QuestionSetSummary[]>([]);
  const [openJobs, setOpenJobs] = useState<Array<{ id: string; title: string }>>([]);
  const [applications, setApplications] = useState<Array<{ id: string; jobTitle: string; applicationStatus: string; currentStage: string }>>([]);
  const [candidateId, setCandidateId] = useState('');
  const [applicationId, setApplicationId] = useState('');
  const [jobRequirementId, setJobRequirementId] = useState('');
  const [questionSetVersionId, setQuestionSetVersionId] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const [interviewUrl, setInterviewUrl] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([fetchCandidateRows(controller.signal), fetchPublishedQuestionSets(controller.signal), fetchJobRows('', controller.signal)])
      .then(([candidateResult, setResult, jobResult]) => {
        const options = candidateResult.rows.map((candidate) => ({ id: candidate.id, name: candidate.name, hasApplications: candidate.activity !== 'No applications yet' }));
        setCandidates(options);
        setQuestionSets(setResult);
        const availableJobs = jobResult.rows.filter((job) => job.stage === 'Open').map((job) => ({ id: job.id, title: job.title }));
        setOpenJobs(availableJobs);
        setJobRequirementId(availableJobs[0]?.id ?? '');
        setCandidateId(options.find((candidate) => candidate.hasApplications)?.id ?? options[0]?.id ?? '');
        setQuestionSetVersionId(setResult[0]?.currentVersionId ?? '');
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        setError(cause instanceof Error ? cause.message : 'Unable to load interview-link data.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!candidateId) {
      setApplications([]);
      setApplicationId('');
      return;
    }
    setApplications([]);
    setApplicationId('');
    fetchCandidateReview(candidateId)
      .then((result) => {
        const nextApplications = result.map((application) => ({
          id: application.id,
          jobTitle: application.jobTitle,
          applicationStatus: application.applicationStatus,
          currentStage: application.currentStage,
        }));
        setApplications(nextApplications);
        setApplicationId(nextApplications[0]?.id ?? '');
      })
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : 'Unable to load candidate applications.'));
  }, [candidateId]);

  const sendInvitation = async () => {
    if (!applicationId || !questionSetVersionId) {
      setError('Select a candidate with a job application and a published question set.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const invitation = await inviteCandidate(applicationId, questionSetVersionId);
      setInterviewUrl(invitation.interviewUrl);
      setSent(true);
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : 'Unable to send interview invitation.');
    } finally {
      setSaving(false);
    }
  };


  const assignCandidateToJob = async () => {
    if (!candidateId || !jobRequirementId) return;
    setSaving(true);
    setError('');
    try {
      await applyCandidateToJob(candidateId, jobRequirementId);
      const refreshedApplications = await fetchCandidateReview(candidateId);
      const nextApplications = refreshedApplications.map((application) => ({
        id: application.id,
        jobTitle: application.jobTitle,
        applicationStatus: application.applicationStatus,
        currentStage: application.currentStage,
      }));
      setApplications(nextApplications);
      setApplicationId(nextApplications[0]?.id ?? '');
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : 'Unable to assign candidate to job.');
    } finally {
      setSaving(false);
    }
  };
  return <><ScreenHeading eyebrow="Candidate outreach" title="Interview links" description="Review candidates, choose a published question set, and send a secure invitation." action="New invitation" /><section className="panel invitation-panel"><div className="panel-heading"><div><p className="eyebrow">Create invitation</p><h2>Send an interview link</h2></div><Send size={20} /></div>{loading ? <p className="muted-text"><BusyIndicator label="Loading candidates and question sets..." /></p> : <><div className="form-grid"><label className="field-label">Candidate<select className="form-input" value={candidateId} onChange={(event) => setCandidateId(event.target.value)}>{candidates.map((candidate) => <option value={candidate.id} key={candidate.id}>{candidate.name}</option>)}</select></label><label className="field-label">Question set<select className="form-input" value={questionSetVersionId} onChange={(event) => setQuestionSetVersionId(event.target.value)}>{questionSets.map((set) => <option value={set.currentVersionId ?? ''} key={set.id}>{set.name} · Published v{set.latestVersionNumber}</option>)}</select></label><label className="field-label">Applications<span className="form-input">{applications.length ? applications.map((application) => application.jobTitle).join(', ') : 'No applications'}</span></label></div><label className="check-label"><input type="checkbox" defaultChecked /> Allow candidate to pause and resume</label><button className="primary-button" onClick={() => void sendInvitation()} disabled={saving || !applications.length || !questionSetVersionId}><Send size={16} /> {saving ? 'Sending...' : 'Send secure link'}</button></>}{error && <div className="error-message">{error}</div>}{sent && <div className="link-reveal"><div><p className="eyebrow">Shown once</p><strong>{interviewUrl}</strong><span>Copy this URL now. The raw token is never shown again.</span></div><button className="secondary-button" onClick={() => void navigator.clipboard?.writeText(interviewUrl)}>Copy link</button></div>}</section></>;
}

function LegacyInterviewLinksScreen() {
  const [sent, setSent] = useState(false);
  return <><ScreenHeading eyebrow="Candidate outreach" title="Interview links" description="Review candidates, choose a published question set, and send a secure invitation." action="New invitation" /><section className="panel invitation-panel"><div className="panel-heading"><div><p className="eyebrow">Create invitation</p><h2>Send an interview link</h2></div><Send size={20} /></div><div className="form-grid"><label className="field-label">Candidate<select className="form-input"><option>Sam Rivera · Platform Engineer</option><option>Nia Okafor · Customer Success Lead</option></select></label><label className="field-label">Question set<select className="form-input"><option>Platform engineer · Published v2</option><option>Product designer · Published v4</option></select></label><label className="field-label">Expires in<select className="form-input"><option>7 days</option><option>14 days</option><option>30 days</option></select></label><label className="field-label">Time limit<select className="form-input"><option>30 minutes</option><option>45 minutes</option><option>60 minutes</option></select></label></div><label className="check-label"><input type="checkbox" defaultChecked /> Allow candidate to pause and resume</label><button className="primary-button" onClick={() => setSent(true)}><Send size={16} /> Send secure link</button>{sent && <div className="link-reveal"><div><p className="eyebrow">Shown once</p><strong>https://interview.hireflow.app/i/7f4b...c91a</strong><span>Copy this URL now. The raw token is never shown again.</span></div><button className="secondary-button">Copy link</button></div>}</section><section className="panel table-panel"><div className="table-summary"><strong>Recent invitations</strong><span>3 active links</span></div><div className="user-row"><span className="activity-avatar blue">SR</span><div><strong>Sam Rivera</strong><small>Platform Engineer · Published v2</small></div><span className="status-pill green">Not started</span><span className="muted-text">Expires Oct 17</span></div></section></>;
}

export function CandidateResultsScreen({ onNavigate }: { onNavigate: (screen: string) => void }) {
  const [rows, setRows] = useState<import('../../app/types').CandidateRow[]>([]);
  const [selected, setSelected] = useState<import('../../app/types').CandidateRow | null>(null);
  const [applications, setApplications] = useState<CandidateReviewApplication[]>([]);
  const [application, setApplication] = useState<CandidateReviewApplication | null>(null);
  const [status, setStatus] = useState('UNDER_REVIEW');
  const [stage, setStage] = useState('TECHNICAL_REVIEW');
  const [candidateStatus, setCandidateStatus] = useState('SCREENING');
  const [notes, setNotes] = useState('');
  const [reviewLoading, setReviewLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [reviewError, setReviewError] = useState('');
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    fetchCandidateRows(controller.signal)
      .then((result) => {
        setRows(result.rows);
        if (result.rows[0]) setSelected(result.rows[0]);
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'Unable to load candidate results.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!selected) return;
    setReviewLoading(true);
    setReviewError('');
    setSaved(false);
    fetchCandidateReview(selected.id)
      .then((result) => {
        setApplications(result);
        const first = result[0] ?? null;
        setApplication(first);
        setStatus(first?.applicationStatus ?? 'UNDER_REVIEW');
        setStage(first?.currentStage ?? 'TECHNICAL_REVIEW');
        setCandidateStatus(selected.status);
        setNotes(first?.recruiterNotes ?? '');
      })
      .catch((cause: unknown) => setReviewError(cause instanceof Error ? cause.message : 'Unable to load candidate review.'))
      .finally(() => setReviewLoading(false));
  }, [selected]);

  const saveReview = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setReviewError('');
    const rejectionReason = application && status === 'REJECTED'
      ? window.prompt('Enter a reason for rejecting this candidate.')
      : undefined;
    if (application && status === 'REJECTED' && !rejectionReason?.trim()) {
      setReviewError('A reason is required when rejecting a candidate.');
      return;
    }
    setSaving(true);
    setSaved(false);
    try {
      if (application) {
        await updateCandidateReview(application.id, { applicationStatus: status, currentStage: stage, recruiterNotes: notes, rejectionReason: rejectionReason?.trim() || undefined, version: application.version });
        setApplication({ ...application, applicationStatus: status, currentStage: stage, recruiterNotes: notes, version: application.version + 1 });
      } else if (selected) {
        await updateCandidateStatus(selected.id, candidateStatus);
        const nextStage = candidateStatus.toLowerCase().replace(/_/g, ' ');
        setSelected({ ...selected, status: candidateStatus, stage: nextStage });
        setRows((current) => current.map((row) => row.id === selected.id ? { ...row, status: candidateStatus, stage: nextStage } : row));
      }
      setSaved(true);
    } catch (cause: unknown) {
      setReviewError(cause instanceof Error ? cause.message : 'Unable to update candidate review.');
    } finally {
      setSaving(false);
    }
  };

  return <><ScreenHeading eyebrow="People operations" title="Candidate results" description="Review performance and make informed hiring decisions." action="Export results" /><div className="candidate-results-layout"><section className="panel table-panel"><div className="table-summary"><strong>Candidate results</strong><span>{rows.length} candidates from the database</span></div>{loading && <p className="muted-text"><BusyIndicator label="Loading candidate results..." /></p>}{error && <div className="error-message">{error}</div>}{!loading && !error && rows.length === 0 && <p className="muted-text">No candidates found.</p>}{rows.map((row) => <button className={`result-row candidate-result-select ${selected?.id === row.id ? 'selected' : ''}`} key={row.id} onClick={() => setSelected(row)}><span className={`activity-avatar ${row.tone}`}>{row.name.split(' ').map((part) => part[0]).join('').slice(0, 2).toUpperCase()}</span><span><strong>{row.name}</strong><small>{row.role} · {row.email}</small></span><span className="result-score"><strong>{row.stage}</strong><small>{row.activity}</small></span><span className="salary-value"><small>Candidate status</small><strong>{row.status}</strong></span><ArrowUpRight size={16} /></button>)}</section><aside className="panel side-summary">{selected ? <><p className="eyebrow">Candidate review</p><h2>{selected.name}</h2><p className="muted-text">{selected.role} · {selected.email}</p>{reviewLoading ? <p className="muted-text"><BusyIndicator label="Loading review details..." /></p> : <form onSubmit={saveReview}>{applications.length > 0 && <label className="field-label">Application<select className="form-input" value={application?.id ?? ''} onChange={(event) => { const next = applications.find((item) => item.id === event.target.value) ?? null; setApplication(next); setStatus(next?.applicationStatus ?? 'UNDER_REVIEW'); setStage(next?.currentStage ?? 'TECHNICAL_REVIEW'); setNotes(next?.recruiterNotes ?? ''); }}>{applications.map((item) => <option value={item.id} key={item.id}>{item.jobTitle}</option>)}</select></label>}<label className="field-label">{applications.length ? 'Application status' : 'Candidate status'}<select className="form-input" value={applications.length ? status : candidateStatus} onChange={(event) => applications.length ? setStatus(event.target.value) : setCandidateStatus(event.target.value)}>{(applications.length ? ['UNDER_REVIEW', 'SHORTLISTED', 'REJECTED', 'OFFER'] : ['SCREENING', 'ACTIVE', 'ON_HOLD', 'REJECTED']).map((value) => <option value={value} key={value}>{value.replace(/_/g, ' ')}</option>)}</select></label>  {applications.length > 0 && <><label className="field-label">Pipeline stage<select className="form-input" value={stage} onChange={(event) => setStage(event.target.value)}>{['SCREENING', 'ASSESSMENT', 'TECHNICAL_REVIEW', 'PANEL_INTERVIEW', 'HR_REVIEW', 'OFFER', 'ONBOARDING', 'CLOSED'].map((value) => <option value={value} key={value}>{value.replace(/_/g, ' ')}</option>)}</select></label><label className="field-label">Recruiter notes<textarea className="form-input" rows={5} value={notes} onChange={(event) => setNotes(event.target.value)} /></label></>}{reviewError && <div className="error-message">{reviewError}</div>}{saved && <div className="success-message"><CheckCircle2 size={16} /> Review updated.</div>}<button className="primary-button" type="submit" disabled={saving}>{saving ? 'Saving...' : 'Update review'}</button></form>}</> : <p className="muted-text">Select a candidate to review.</p>}</aside></div></>;
}

export function OffersScreen() {
  const [offers, setOffers] = useState<OfferListItem[]>([]);
  const [selectedOffer, setSelectedOffer] = useState<OfferDetail | null>(null);
  const [applications, setApplications] = useState<CandidateReviewApplication[]>([]);
  const [applicationId, setApplicationId] = useState('');
  const [templates, setTemplates] = useState<OfferLetterTemplate[]>([]);
  const [templateId, setTemplateId] = useState('');
  const [templateEditor, setTemplateEditor] = useState({ name: '', subjectTemplate: '', bodyTemplate: '' });
  const [form, setForm] = useState({ designation: '', department: '', workMode: '', workLocation: '', annualCtc: '', currencyCode: 'USD', proposedJoiningDate: '', offerValidUntil: '', probationMonths: '' });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const loadOffers = () => fetchOffers().then((result) => { setOffers(result); if (result[0]) return fetchOfferDetail(result[0].id).then(setSelectedOffer); setSelectedOffer(null); });
  useEffect(() => {
    const controller = new AbortController();
    Promise.all([fetchCandidateRows(controller.signal), fetchOffers(controller.signal), fetchOfferLetterTemplates()]).then(async ([candidateResult, offerResult, templateResult]) => {
      setOffers(offerResult);
      setTemplates(templateResult);
      setTemplateId(templateResult.find((template) => template.is_default)?.id ?? templateResult[0]?.id ?? '');
      const applicationResults = await Promise.all(candidateResult.rows.map((candidate) => fetchCandidateReview(candidate.id)));
      setApplications(applicationResults.flat().filter((application) => ['SHORTLISTED', 'OFFER'].includes(application.applicationStatus) || application.latestInterviewStatus === 'EVALUATED'));
      if (offerResult[0]) setSelectedOffer(await fetchOfferDetail(offerResult[0].id));
    }).catch((cause: unknown) => { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'Unable to load offers.'); }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, []);

  const updateForm = (field: keyof typeof form, value: string) => setForm((current) => ({ ...current, [field]: value }));
  const submitOffer = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!applicationId || !form.designation || !form.annualCtc) { setError('Select an application and enter the designation and annual compensation.'); return; }
    setSaving(true); setError('');
    try {
      const created = await createOffer({ candidateJobApplicationId: applicationId, designation: form.designation, department: form.department || undefined, workMode: form.workMode || undefined, workLocation: form.workLocation || undefined, annualCtc: Number(form.annualCtc), currencyCode: form.currencyCode, proposedJoiningDate: form.proposedJoiningDate || undefined, offerValidUntil: form.offerValidUntil || undefined, probationMonths: form.probationMonths ? Number(form.probationMonths) : undefined, offerLetterTemplateId: templateId || undefined });
      setSelectedOffer(created); setForm({ designation: '', department: '', workMode: '', workLocation: '', annualCtc: '', currencyCode: 'USD', proposedJoiningDate: '', offerValidUntil: '', probationMonths: '' }); setApplicationId(''); await loadOffers();
    } catch (cause: unknown) { setError(cause instanceof Error ? cause.message : 'Unable to create offer.'); } finally { setSaving(false); }
  };
  const transition = async (status: string) => { if (!selectedOffer) return; setSaving(true); setError(''); try { const updated = await changeOfferStatus(selectedOffer.id, status); setSelectedOffer(updated); await loadOffers(); } catch (cause: unknown) { setError(cause instanceof Error ? cause.message : 'Unable to update offer status.'); } finally { setSaving(false); } };

  return <><ScreenHeading eyebrow="Offer management" title="Offers" description="Create, review, and approve offers from live candidate applications." action="Create offer" /><div className="candidate-results-layout"><section className="panel table-panel"><div className="table-summary"><strong>{loading ? <BusyIndicator label="Loading offers..." /> : `${offers.length} offers`}</strong><span>Live from tenant database</span></div>{error && <div className="error-message">{error}</div>}{!loading && offers.length === 0 && <p className="muted-text">No offers found. Create the first draft below.</p>}{offers.map((offer) => <button className={`result-row candidate-result-select ${selectedOffer?.id === offer.id ? 'selected' : ''}`} key={offer.id} onClick={() => void fetchOfferDetail(offer.id).then(setSelectedOffer).catch((cause: unknown) => setError(cause instanceof Error ? cause.message : 'Unable to load offer.'))}><span className="activity-avatar blue">{offer.candidateName.split(' ').map((part) => part[0]).join('').slice(0, 2).toUpperCase()}</span><span><strong>{offer.candidateName}</strong><small>{offer.jobTitle} · {offer.offerReferenceNumber}</small></span><span className="result-score"><strong>{offer.offerStatus}</strong><small>{offer.proposedJoiningDate ? `Joining ${offer.proposedJoiningDate}` : 'Joining date not set'}</small></span><span className="salary-value"><small>Annual compensation</small><strong>{new Intl.NumberFormat(undefined, { style: 'currency', currency: offer.currencyCode }).format(offer.annualCtc)}</strong></span><ArrowUpRight size={16} /></button>)}</section><aside className="panel side-summary"><div className="panel-heading"><div><p className="eyebrow">Create draft</p><h2>New offer</h2></div><BriefcaseBusiness size={20} /></div><form onSubmit={submitOffer}><label className="field-label">Application<select className="form-input" value={applicationId} onChange={(event) => setApplicationId(event.target.value)}><option value="">Select application</option>{applications.map((application) => <option value={application.id} key={application.id}>{application.candidateName} · {application.jobTitle}</option>)}</select></label><div className="form-grid"><label className="field-label">Designation<input className="form-input" value={form.designation} onChange={(event) => updateForm('designation', event.target.value)} /></label><label className="field-label">Annual compensation<input className="form-input" type="number" min="0" step="0.01" value={form.annualCtc} onChange={(event) => updateForm('annualCtc', event.target.value)} /></label><label className="field-label">Currency<input className="form-input" maxLength={3} value={form.currencyCode} onChange={(event) => updateForm('currencyCode', event.target.value.toUpperCase())} /></label><label className="field-label">Department<input className="form-input" value={form.department} onChange={(event) => updateForm('department', event.target.value)} /></label><label className="field-label">Work mode<input className="form-input" value={form.workMode} onChange={(event) => updateForm('workMode', event.target.value)} /></label><label className="field-label">Work location<input className="form-input" value={form.workLocation} onChange={(event) => updateForm('workLocation', event.target.value)} /></label><label className="field-label">Joining date<input className="form-input" type="date" value={form.proposedJoiningDate} onChange={(event) => updateForm('proposedJoiningDate', event.target.value)} /></label><label className="field-label">Offer valid until<input className="form-input" type="date" value={form.offerValidUntil} onChange={(event) => updateForm('offerValidUntil', event.target.value)} /></label></div><button className="primary-button" type="submit" disabled={saving}>{saving ? 'Creating...' : 'Create draft offer'}</button>  </form>
  <label className="field-label">Offer letter template
    <select className="form-input" value={templateId} onChange={(event) => {
      const selected = templates.find((template) => template.id === event.target.value);
      setTemplateId(event.target.value);
      if (selected) setTemplateEditor({ name: selected.name, subjectTemplate: selected.subject_template, bodyTemplate: selected.body_template });
    }}>
      {templates.map((template) => <option value={template.id} key={template.id}>{template.name}</option>)}
    </select>
  </label>
  <details className="offer-template-editor">
    <summary>Update reusable offer template</summary>
    <div className="form-grid">
      <label className="field-label">Template name<input className="form-input" value={templateEditor.name} onChange={(event) => setTemplateEditor((current) => ({ ...current, name: event.target.value }))} /></label>
      <label className="field-label">Subject<input className="form-input" value={templateEditor.subjectTemplate} onChange={(event) => setTemplateEditor((current) => ({ ...current, subjectTemplate: event.target.value }))} /></label>
    </div>
    <label className="field-label">Letter body<textarea className="form-input" rows={8} value={templateEditor.bodyTemplate} onChange={(event) => setTemplateEditor((current) => ({ ...current, bodyTemplate: event.target.value }))} /></label>
    <button className="secondary-button" type="button" disabled={saving || !templateEditor.name || !templateEditor.subjectTemplate || !templateEditor.bodyTemplate} onClick={async () => {
      setSaving(true);
      try {
        const saved = await saveOfferLetterTemplate({ templateCode: templateEditor.name.toUpperCase().replace(/[^A-Z0-9]+/g, '_'), name: templateEditor.name, subjectTemplate: templateEditor.subjectTemplate, bodyTemplate: templateEditor.bodyTemplate, isDefault: true, isActive: true }, templateId || undefined);
        setTemplates((current) => templateId ? current.map((item) => item.id === saved.id ? saved : item) : [...current, saved]);
        setTemplateId(saved.id);
      } catch (cause: unknown) {
        setError(cause instanceof Error ? cause.message : 'Unable to save template.');
      } finally {
        setSaving(false);
      }
    }}>Save reusable template</button>
  </details>
  {selectedOffer && <div className="offer-detail-summary"><p className="eyebrow">Selected offer</p><h3>{selectedOffer.candidateName}</h3><p>{selectedOffer.designation} · {selectedOffer.offerStatus}</p>{selectedOffer.offerStatus === 'DRAFT' && <button className="secondary-button" type="button" onClick={() => void transition('PENDING_APPROVAL')} disabled={saving}>Submit for approval</button>}  {selectedOffer.offerStatus === 'PENDING_APPROVAL' && <button className="secondary-button" type="button" onClick={() => void transition('APPROVED')} disabled={saving}>Approve offer</button>}{selectedOffer.offerStatus === 'APPROVED' && <button className="primary-button" type="button" onClick={() => void transition('SENT')} disabled={saving}>Send offer to candidate</button>}{['DRAFT', 'PENDING_APPROVAL', 'APPROVED'].includes(selectedOffer.offerStatus) && <button className="text-button" type="button" onClick={() => void transition('WITHDRAWN')} disabled={saving}>Withdraw offer</button>}</div>}</aside></div></>;
}

function LegacyOffersScreen() {
  const [offers, setOffers] = useState<Awaited<ReturnType<typeof fetchOffers>>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    fetchOffers(controller.signal).then(setOffers).catch((cause: unknown) => {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'Unable to load offers.');
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, []);

  return <><ScreenHeading eyebrow="Offer management" title="Offers" description="Create, approve, and send offers after a hiring decision." action="Create offer" /><section className="panel table-panel"><div className="table-summary"><strong>Offers</strong><span>{offers.length} offers from the database</span></div>{loading && <p className="muted-text"><BusyIndicator label="Loading offers..." /></p>}{error && <div className="error-message">{error}</div>}{!loading && !error && offers.length === 0 && <p className="muted-text">No offers found.</p>}{offers.map((offer) => <article className="result-row" key={offer.id}><span className="activity-avatar blue">{offer.candidateName.split(' ').map((part) => part[0]).join('').slice(0, 2).toUpperCase()}</span><div><strong>{offer.candidateName}</strong><small>{offer.jobTitle} · {offer.offerReferenceNumber}</small></div><div className="result-score"><strong>{offer.offerStatus}</strong><span>{offer.proposedJoiningDate ? `Joining ${offer.proposedJoiningDate}` : 'Joining date not set'}</span></div><div className="salary-value"><small>Annual compensation</small><strong>{new Intl.NumberFormat(undefined, { style: 'currency', currency: offer.currencyCode }).format(offer.annualCtc)}</strong></div></article>)}</section></>;
}

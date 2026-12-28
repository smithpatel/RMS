import {
  ArrowLeft,
  ArrowUpRight,
  BarChart3,
  BriefcaseBusiness,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Download,
  FilePenLine,
  Search,
  Send,
  SlidersHorizontal,
  TrendingUp,
  Trash2,
  UserPlus,
} from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import {
  createCandidate,
  createJob,
  deleteCandidate,
  fetchAssignableRecruiters,
  fetchJobDetail,
  fetchDashboardSummary,
  fetchCandidateDetail,
  fetchCandidateReview,
  fetchCandidateRows,
  fetchInterviews,
  fetchJobRows,
  publishJob,
  updateCandidate,
  updateCandidateReview,
  updateCandidateStatus,
  updateJob,
  type CandidateEditDetails,
  type CandidateReviewApplication,
  type DashboardSummary,
  type CreateJobInput,
  type JobRecruiterAssignment,
  type RecruiterOption,
} from "../../app/api";
import {
  Activity,
  BusyIndicator,
  Metric,
  Progress,
  ScreenHeading,
  Toolbar,
} from "../shared/ScreenPrimitives";
import "./RecruiterScreens.css";

export function OverviewScreen({
  query,
  setQuery,
  userId,
  onCreateRole,
}: {
  query: string;
  setQuery: (value: string) => void;
  userId: string;
  onCreateRole: () => void;
}) {
  const [dashboard, setDashboard] = useState<DashboardSummary | null>(null);
  const [jobs, setJobs] = useState<import("../../app/types").RoleRow[]>([]);
  const [candidateTotal, setCandidateTotal] = useState(0);
  const [dashboardLoading, setDashboardLoading] = useState(true);
  const [dashboardError, setDashboardError] = useState("");
  const [publishError, setPublishError] = useState("");
  const [publishingRoleId, setPublishingRoleId] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      fetchDashboardSummary(controller.signal),
      fetchJobRows("", controller.signal),
      fetchCandidateRows(controller.signal),
    ])
      .then(([summary, jobResult, candidateResult]) => {
        setDashboard(summary);
        setJobs(jobResult.rows);
        setCandidateTotal(candidateResult.totalItems);
      })
      .catch((cause: unknown) => {
        if (cause instanceof DOMException && cause.name === "AbortError")
          return;
        setDashboardError(
          cause instanceof Error
            ? cause.message
            : "Unable to load dashboard metrics.",
        );
      })
      .finally(() => setDashboardLoading(false));
    return () => controller.abort();
  }, []);

  const publishRole = async (job: import("../../app/types").RoleRow) => {
    if (
      !window.confirm(
        `Publish ${job.title}? It will become open and use an active role seat.`,
      )
    )
      return;
    setPublishError("");
    setPublishingRoleId(job.id);
    try {
      await publishJob(job.id);
      setJobs((current) =>
        current.map((row) =>
          row.id === job.id
            ? { ...row, jobStatus: "OPEN", stage: "Open", tone: "green" }
            : row,
        ),
      );
    } catch (cause: unknown) {
      setPublishError(
        cause instanceof Error ? cause.message : "Unable to publish role.",
      );
    } finally {
      setPublishingRoleId(null);
    }
  };

  const metricValue = (value: number | undefined) =>
    dashboardLoading ? "..." : value === undefined ? "--" : String(value);
  const metricDetail = dashboardError ? "Unavailable" : "Live from database";
  const visibleJobs = jobs.filter((job) =>
    `${job.title} ${job.team}`.toLowerCase().includes(query.toLowerCase()),
  );
  const applicationTotal =
    dashboard?.pipeline.reduce((total, item) => total + item.total, 0) ?? 0;
  const pipelineRows = dashboard?.pipeline ?? [];
  const statusLabel = (status: string) =>
    status
      .replaceAll("_", " ")
      .toLowerCase()
      .replace(/\b\w/g, (letter) => letter.toUpperCase());
  const reportDate = dashboard?.generatedAt
    ? new Date(dashboard.generatedAt).toLocaleDateString(undefined, {
        weekday: "long",
        month: "long",
        day: "numeric",
        year: "numeric",
      })
    : null;

  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">
            {reportDate ??
              (dashboardLoading ? (
                <BusyIndicator label="Loading dashboard..." />
              ) : (
                "Dashboard unavailable"
              ))}
          </p>
          <h1>Good morning, {userId}</h1>
          <p className="lede">
            Your hiring pipeline is moving well. Here is what needs your
            attention today.
          </p>
        </div>
        <button
          className="primary-button"
          title="Create a role"
          onClick={onCreateRole}
        >
          + Create a role
        </button>
      </div>
      <div className="metric-grid">
        <Metric
          label="Open roles"
          value={metricValue(dashboard?.summary.openJobs)}
          detail={metricDetail}
          tone="blue"
        />
        <Metric
          label="Active candidates"
          value={metricValue(dashboard?.summary.candidates)}
          detail={metricDetail}
          tone="green"
        />
        <Metric
          label="Interviews this week"
          value={metricValue(dashboard?.summary.interviewsThisWeek)}
          detail={metricDetail}
          tone="amber"
        />
        <Metric
          label="Applications"
          value={metricValue(applicationTotal)}
          detail={metricDetail}
          tone="plum"
        />
      </div>
      <div className="dashboard-grid">
        <section className="panel pipeline-panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">Hiring pipeline</p>
              <h2>Roles that need you</h2>
            </div>
            <button className="text-button" title="View all roles">
              View all <ChevronRight size={16} />
            </button>
          </div>
          <div className="search-box">
            <Search size={17} />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search roles or teams"
            />
          </div>
          {publishError && (
            <div className="error-message" role="alert">
              {publishError}
            </div>
          )}
          <div className="role-list">
            {visibleJobs.map((job) => (
              <article className="role-row" key={job.id}>
                <div className={`role-icon ${job.tone}`}>
                  <BriefcaseBusiness size={18} />
                </div>
                <div className="role-copy">
                  <strong>{job.title}</strong>
                  <span>
                    {job.team} <i /> {job.candidates} candidates
                  </span>
                  {job.recruiters.length > 0 && (
                    <small className="role-recruiters">
                      Recruiters: {job.recruiters.join(", ")}
                    </small>
                  )}
                </div>
                <span className={`status-pill ${job.tone}`}>{job.stage}</span>
                <div className="role-row-actions">
                  {job.jobStatus === "DRAFT" && (
                    <button
                      className="icon-button"
                      aria-label={`Publish ${job.title}`}
                      title={`Publish ${job.title}`}
                      onClick={() => void publishRole(job)}
                      disabled={publishingRoleId !== null}
                    >
                      <Send size={17} />
                    </button>
                  )}
                  <ChevronRight size={18} className="muted-icon" />
                </div>
              </article>
            ))}
            {!dashboardLoading && visibleJobs.length === 0 && (
              <p className="empty-state">No roles match this search.</p>
            )}
          </div>
        </section>
        <section className="panel activity-panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">Activity</p>
              <h2>Recent movement</h2>
            </div>
            <button className="icon-button" aria-label="Open activity">
              •••
            </button>
          </div>
          {pipelineRows.length === 0 && (
            <p className="empty-state">No application activity recorded.</p>
          )}
          {pipelineRows.slice(0, 3).map((item, index) => (
            <Activity
              key={item.status}
              name={`${item.total} candidate${item.total === 1 ? "" : "s"}`}
              action="currently in pipeline"
              role={statusLabel(item.status)}
              time={
                dashboard?.generatedAt
                  ? new Date(dashboard.generatedAt).toLocaleDateString()
                  : ""
              }
              color={index === 0 ? "green" : index === 1 ? "blue" : "amber"}
            />
          ))}
        </section>
      </div>
      <section className="bottom-banner">
        <div>
          <p className="eyebrow">Candidate experience</p>
          <h2>{candidateTotal} candidates are in the database.</h2>
          <p>
            Review candidate records and keep every application moving through
            the hiring pipeline.
          </p>
        </div>
        <button className="secondary-button">
          Open review queue <ChevronRight size={16} />
        </button>
      </section>
    </>
  );
}

export function RolesScreen({
  onCreateRole,
  onEditRole,
}: {
  onCreateRole: () => void;
  onEditRole: (jobId: string) => void;
}) {
  const [rows, setRows] = useState<import("../../app/types").RoleRow[]>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [publishError, setPublishError] = useState("");
  const [publishingRoleId, setPublishingRoleId] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    fetchJobRows(search, controller.signal)
      .then((result) => {
        setRows(result.rows);
        setTotalItems(result.totalItems);
      })
      .catch((cause: unknown) => {
        if (cause instanceof DOMException && cause.name === "AbortError")
          return;
        setError(
          cause instanceof Error ? cause.message : "Unable to load roles.",
        );
      })
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, [search, reloadToken]);

  const publishRole = async (row: import("../../app/types").RoleRow) => {
    if (
      !window.confirm(
        `Publish ${row.title}? It will become open and use an active role seat.`,
      )
    )
      return;
    setPublishError("");
    setPublishingRoleId(row.id);
    try {
      await publishJob(row.id);
      setReloadToken((token) => token + 1);
    } catch (cause: unknown) {
      setPublishError(
        cause instanceof Error ? cause.message : "Unable to publish role.",
      );
    } finally {
      setPublishingRoleId(null);
    }
  };

  return (
    <>
      <ScreenHeading
        eyebrow="Hiring workspace"
        title="Open roles"
        description="Keep every search moving from intake to offer."
        action="Create a role"
        onAction={onCreateRole}
      />
      <Toolbar
        placeholder="Search roles, teams, or owners"
        value={search}
        onChange={setSearch}
      />
      <section className="panel table-panel">
        <div className="table-summary">
          <strong>
            {loading ? (
              <BusyIndicator label="Loading roles..." />
            ) : (
              `${totalItems} roles`
            )}
          </strong>
          <span>
            {error ? "Unable to connect" : "Live from tenant database"}
          </span>
        </div>
        {publishError && (
          <div className="error-message" role="alert">
            {publishError}
          </div>
        )}
        {error ? (
          <div className="error-message">{error}</div>
        ) : (
          <div className="data-table" role="table">
            <div className="table-row table-header" role="row">
              <span>Role</span>
              <span>Recruiters</span>
              <span>Candidates</span>
              <span>Stage</span>
              <span>Last activity</span>
              <span />
            </div>
            {rows.map((row) => (
              <div className="table-row" role="row" key={row.id}>
                <div className="role-cell">
                  <span className={`role-icon ${row.tone}`}>
                    <BriefcaseBusiness size={17} />
                  </span>
                  <span>
                    <strong>{row.title}</strong>
                    <small>
                      {row.team} · {row.location}
                    </small>
                  </span>
                </div>
                <span>{row.owner}</span>
                <span>{row.candidates}</span>
                <span>
                  <span className={`status-pill ${row.tone}`}>{row.stage}</span>
                </span>
                <span className="muted-text">{row.activity}</span>
                <div className="role-row-actions">
                  {row.jobStatus === "DRAFT" && (
                    <button
                      className="icon-button"
                      aria-label={`Publish ${row.title}`}
                      title={`Publish ${row.title}`}
                      onClick={() => void publishRole(row)}
                      disabled={publishingRoleId !== null}
                    >
                      <Send size={17} />
                    </button>
                  )}
                  <button
                    className="icon-button"
                    aria-label={`Edit ${row.title}`}
                    title={`Edit ${row.title}`}
                    onClick={() => onEditRole(row.id)}
                  >
                    <FilePenLine size={18} />
                  </button>
                </div>
              </div>
            ))}
            {!loading && rows.length === 0 && (
              <div className="table-row" role="row">
                <span>No roles found for this tenant.</span>
              </div>
            )}
          </div>
        )}
      </section>
    </>
  );
}

export function AddRoleScreen({
  onBack,
  jobId,
}: {
  onBack: () => void;
  jobId?: string;
}) {
  const [form, setForm] = useState<{
    jobTitle: string;
    department: string;
    employmentType: CreateJobInput["employmentType"];
    workMode: CreateJobInput["workMode"];
    minExperienceYears: string;
    maxExperienceYears: string;
    description: string;
    responsibilities: string;
    qualifications: string;
    locationCity: string;
    locationState: string;
    locationCountryCode: string;
    numberOfPositions: string;
  }>({
    jobTitle: "",
    department: "",
    employmentType: "FULL_TIME" as CreateJobInput["employmentType"],
    workMode: "OFFICE" as CreateJobInput["workMode"],
    minExperienceYears: "",
    maxExperienceYears: "",
    description: "",
    responsibilities: "",
    qualifications: "",
    locationCity: "",
    locationState: "",
    locationCountryCode: "",
    numberOfPositions: "1",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(Boolean(jobId));
  const [recruiters, setRecruiters] = useState<RecruiterOption[]>([]);
  const [existingRecruiters, setExistingRecruiters] = useState<
    JobRecruiterAssignment[]
  >([]);
  const [recruiterUserIds, setRecruiterUserIds] = useState<string[]>([]);
  const [recruitersLoading, setRecruitersLoading] = useState(true);
  const [recruitersError, setRecruitersError] = useState("");
  const updateField = (field: keyof typeof form, value: string) =>
    setForm((current) => ({ ...current, [field]: value }));

  useEffect(() => {
    const controller = new AbortController();
    fetchAssignableRecruiters(controller.signal)
      .then(setRecruiters)
      .catch((cause: unknown) => {
        if (cause instanceof DOMException && cause.name === "AbortError")
          return;
        setRecruitersError(
          cause instanceof Error ? cause.message : "Unable to load recruiters.",
        );
      })
      .finally(() => setRecruitersLoading(false));
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!jobId) return;
    fetchJobDetail(jobId)
      .then((job) => {
        setForm({
          jobTitle: job.jobTitle,
          department: job.department ?? "",
          employmentType: job.employmentType,
          workMode: job.workMode,
          minExperienceYears: String(job.minExperienceYears),
          maxExperienceYears:
            job.maxExperienceYears === undefined
              ? ""
              : String(job.maxExperienceYears),
          description: job.description,
          responsibilities: job.responsibilities ?? "",
          qualifications: job.qualifications ?? "",
          locationCity: job.locationCity ?? "",
          locationState: job.locationState ?? "",
          locationCountryCode: job.locationCountryCode ?? "",
          numberOfPositions: String(job.numberOfPositions),
        });
        setExistingRecruiters(job.recruiters ?? []);
        setRecruiterUserIds(job.recruiterUserIds ?? []);
        setVersion(job.version);
      })
      .catch((cause: unknown) =>
        setError(
          cause instanceof Error ? cause.message : "Unable to load role.",
        ),
      )
      .finally(() => setLoading(false));
  }, [jobId]);
  const [version, setVersion] = useState<number | undefined>();
  const activeRecruiterIds = new Set(
    recruiters.map((recruiter) => recruiter.userId),
  );
  const unavailableAssignedRecruiters = existingRecruiters.filter(
    (recruiter) => !activeRecruiterIds.has(recruiter.userId),
  );

  const toggleRecruiter = (userId: string) => {
    setRecruiterUserIds((current) =>
      current.includes(userId)
        ? current.filter((value) => value !== userId)
        : [...current, userId],
    );
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const minExperience = Number(form.minExperienceYears);
    const maxExperience = form.maxExperienceYears
      ? Number(form.maxExperienceYears)
      : undefined;
    const positions = Number(form.numberOfPositions);
    if (
      form.jobTitle.trim().length < 2 ||
      form.description.trim().length < 20
    ) {
      setError(
        "Enter a role title and a description of at least 20 characters.",
      );
      return;
    }
    if (
      !Number.isFinite(minExperience) ||
      minExperience < 0 ||
      minExperience > 60 ||
      (maxExperience !== undefined &&
        (!Number.isFinite(maxExperience) ||
          maxExperience < minExperience ||
          maxExperience > 60))
    ) {
      setError(
        "Experience values must be between 0 and 60 years, with maximum experience no less than minimum.",
      );
      return;
    }
    if (!Number.isInteger(positions) || positions < 1 || positions > 1000) {
      setError("Number of positions must be between 1 and 1000.");
      return;
    }
    if (
      form.locationCountryCode &&
      !/^[A-Za-z]{2}$/.test(form.locationCountryCode)
    ) {
      setError("Country code must contain two letters, such as US or IN.");
      return;
    }
    if (recruitersLoading) {
      setError("Wait for the recruiter list to finish loading before saving.");
      return;
    }
    if (recruitersError) {
      setError("Unable to load recruiters. Reload this screen before saving.");
      return;
    }
    if (recruiterUserIds.length === 0) {
      setError("Select at least one recruiter for this role.");
      return;
    }
    if (recruiterUserIds.some((userId) => !activeRecruiterIds.has(userId))) {
      setError(
        "Replace unavailable recruiter assignments with active recruiters before saving.",
      );
      return;
    }
    setSaving(true);
    setError("");
    try {
      const input = {
        jobTitle: form.jobTitle.trim(),
        ...(form.department.trim()
          ? { department: form.department.trim() }
          : {}),
        employmentType: form.employmentType,
        workMode: form.workMode,
        minExperienceYears: minExperience,
        ...(maxExperience !== undefined
          ? { maxExperienceYears: maxExperience }
          : {}),
        description: form.description.trim(),
        ...(form.responsibilities.trim()
          ? { responsibilities: form.responsibilities.trim() }
          : {}),
        ...(form.qualifications.trim()
          ? { qualifications: form.qualifications.trim() }
          : {}),
        ...(form.locationCity.trim()
          ? { locationCity: form.locationCity.trim() }
          : {}),
        ...(form.locationState.trim()
          ? { locationState: form.locationState.trim() }
          : {}),
        ...(form.locationCountryCode.trim()
          ? {
              locationCountryCode: form.locationCountryCode
                .trim()
                .toUpperCase(),
            }
          : {}),
        numberOfPositions: positions,
        recruiterUserIds,
      };
      if (jobId && version !== undefined)
        await updateJob(jobId, { ...input, version });
      else await createJob(input);
      setSaved(true);
    } catch (cause: unknown) {
      setError(
        cause instanceof Error ? cause.message : "Unable to create role.",
      );
    } finally {
      setSaving(false);
    }
  };

  if (saved)
    return (
      <section className="panel form-panel">
        <div className="success-message">
          <CheckCircle2 size={18} /> Role {jobId ? "updated" : "created"}{" "}
          successfully.
        </div>
        <button className="secondary-button" onClick={onBack}>
          Back to roles <ArrowLeft size={16} />
        </button>
      </section>
    );
  if (loading)
    return (
      <section className="panel form-panel">
        <BusyIndicator label="Loading role..." />
      </section>
    );
  return (
    <>
      <div className="page-heading screen-heading">
        <div>
          <p className="eyebrow">Hiring workspace</p>
          <h1>{jobId ? "Edit role" : "Create a role"}</h1>
          <p className="lede">
            Define the role brief and keep the hiring team aligned.
          </p>
        </div>
        <button className="secondary-button" onClick={onBack}>
          <ArrowLeft size={16} /> Back to roles
        </button>
      </div>
      <section className="panel form-panel">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">Role profile</p>
            <h2>Position details</h2>
          </div>
          <BriefcaseBusiness size={20} />
        </div>
        <form onSubmit={submit}>
          <div className="form-grid">
            <label className="field-label">
              Role title
              <input
                className="form-input"
                required
                value={form.jobTitle}
                onChange={(event) =>
                  updateField("jobTitle", event.target.value)
                }
              />
            </label>
            <label className="field-label">
              Department
              <input
                className="form-input"
                value={form.department}
                onChange={(event) =>
                  updateField("department", event.target.value)
                }
              />
            </label>
            <label className="field-label">
              Employment type
              <select
                className="form-input"
                value={form.employmentType}
                onChange={(event) =>
                  updateField("employmentType", event.target.value)
                }
              >
                <option value="FULL_TIME">Full time</option>
                <option value="PART_TIME">Part time</option>
                <option value="CONTRACT">Contract</option>
                <option value="TEMPORARY">Temporary</option>
              </select>
            </label>
            <label className="field-label">
              Work mode
              <select
                className="form-input"
                value={form.workMode}
                onChange={(event) =>
                  updateField("workMode", event.target.value)
                }
              >
                <option value="OFFICE">Office</option>
                <option value="REMOTE">Remote</option>
                <option value="HYBRID">Hybrid</option>
              </select>
            </label>
            <label className="field-label">
              Minimum experience (years)
              <input
                className="form-input"
                required
                type="number"
                min="0"
                max="60"
                step="0.01"
                value={form.minExperienceYears}
                onChange={(event) =>
                  updateField("minExperienceYears", event.target.value)
                }
              />
            </label>
            <label className="field-label">
              Maximum experience (years)
              <input
                className="form-input"
                type="number"
                min="0"
                max="60"
                step="0.01"
                value={form.maxExperienceYears}
                onChange={(event) =>
                  updateField("maxExperienceYears", event.target.value)
                }
              />
            </label>
            <label className="field-label">
              Number of positions
              <input
                className="form-input"
                required
                type="number"
                min="1"
                max="1000"
                step="1"
                value={form.numberOfPositions}
                onChange={(event) =>
                  updateField("numberOfPositions", event.target.value)
                }
              />
            </label>
            <label className="field-label">
              City
              <input
                className="form-input"
                value={form.locationCity}
                onChange={(event) =>
                  updateField("locationCity", event.target.value)
                }
              />
            </label>
            <label className="field-label">
              State or region
              <input
                className="form-input"
                value={form.locationState}
                onChange={(event) =>
                  updateField("locationState", event.target.value)
                }
              />
            </label>
            <label className="field-label">
              Country code
              <input
                className="form-input"
                maxLength={2}
                value={form.locationCountryCode}
                onChange={(event) =>
                  updateField("locationCountryCode", event.target.value)
                }
                placeholder="US"
              />
            </label>
          </div>{" "}
          <fieldset className="job-recruiters-fieldset">
            <legend>Recruiters</legend>
            <p>
              Select at least one active recruiter. Assignments are required
              before the role can be published.
            </p>
            {recruitersLoading ? (
              <p>
                <BusyIndicator label="Loading recruiters..." />
              </p>
            ) : recruitersError ? (
              <div className="error-message">{recruitersError}</div>
            ) : recruiters.length === 0 ? (
              <p>
                No active recruiters are available. Ask an admin to assign the
                Recruiter role.
              </p>
            ) : (
              <div className="job-recruiters-options">
                {recruiters.map((recruiter) => (
                  <label
                    className="job-recruiter-option"
                    key={recruiter.userId}
                  >
                    <input
                      type="checkbox"
                      aria-label={`${recruiter.displayName} (${recruiter.email})`}
                      checked={recruiterUserIds.includes(recruiter.userId)}
                      onChange={() => toggleRecruiter(recruiter.userId)}
                    />
                    <span>
                      <strong>{recruiter.displayName}</strong>
                      <small>{recruiter.email}</small>
                    </span>
                  </label>
                ))}
                {unavailableAssignedRecruiters.map((recruiter) => (
                  <label
                    className="job-recruiter-option unavailable"
                    key={recruiter.userId}
                  >
                    <input
                      type="checkbox"
                      aria-label={`${recruiter.displayName} (unavailable)`}
                      checked={recruiterUserIds.includes(recruiter.userId)}
                      onChange={() => toggleRecruiter(recruiter.userId)}
                    />
                    <span>
                      <strong>{recruiter.displayName} (unavailable)</strong>
                      <small>{recruiter.email}</small>
                    </span>
                  </label>
                ))}
              </div>
            )}
          </fieldset>
          <label className="field-label">
            Description
            <textarea
              className="form-input"
              required
              rows={5}
              value={form.description}
              onChange={(event) =>
                updateField("description", event.target.value)
              }
              placeholder="Describe the role, team, and expected impact."
            />
          </label>
          <label className="field-label">
            Responsibilities
            <textarea
              className="form-input"
              rows={4}
              value={form.responsibilities}
              onChange={(event) =>
                updateField("responsibilities", event.target.value)
              }
            />
          </label>
          <label className="field-label">
            Qualifications
            <textarea
              className="form-input"
              rows={4}
              value={form.qualifications}
              onChange={(event) =>
                updateField("qualifications", event.target.value)
              }
            />
          </label>
          {error && <div className="error-message">{error}</div>}
          <button
            className="primary-button"
            type="submit"
            disabled={
              saving ||
              recruitersLoading ||
              Boolean(recruitersError) ||
              recruiters.length === 0
            }
          >
            {saving
              ? jobId
                ? "Saving changes..."
                : "Creating role..."
              : jobId
                ? "Save changes"
                : "Create role"}{" "}
            <BriefcaseBusiness size={16} />
          </button>
        </form>
      </section>
    </>
  );
}

export function CandidatesScreen({
  onAddCandidate,
}: {
  onAddCandidate: () => void;
}) {
  const [rows, setRows] = useState<import("../../app/types").CandidateRow[]>(
    [],
  );
  const [totalItems, setTotalItems] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reviewing, setReviewing] = useState<
    import("../../app/types").CandidateRow | null
  >(null);
  const [applications, setApplications] = useState<
    CandidateReviewApplication[]
  >([]);
  const [application, setApplication] =
    useState<CandidateReviewApplication | null>(null);
  const [reviewStatus, setReviewStatus] = useState("UNDER_REVIEW");
  const [reviewStage, setReviewStage] = useState("TECHNICAL_REVIEW");
  const [candidateStatus, setCandidateStatus] = useState("SCREENING");
  const [reviewNotes, setReviewNotes] = useState("");
  const [reviewLoading, setReviewLoading] = useState(false);
  const [reviewSaving, setReviewSaving] = useState(false);
  const [reviewError, setReviewError] = useState("");
  const [reviewSaved, setReviewSaved] = useState(false);
  const [editingCandidate, setEditingCandidate] =
    useState<CandidateEditDetails | null>(null);
  const [editLoading, setEditLoading] = useState(false);
  const [editError, setEditError] = useState("");
  const [candidateSearch, setCandidateSearch] = useState("");
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState("");
  const [candidateStage, setCandidateStage] = useState("");
  const [dashboard, setDashboard] = useState<DashboardSummary | null>(null);
  const [dashboardLoading, setDashboardLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setDashboardLoading(true);
    setError("");
    Promise.all([
      fetchCandidateRows(controller.signal),
      fetchDashboardSummary(controller.signal),
    ])
      .then(([candidateResult, dashboardResult]) => {
        if (controller.signal.aborted) return;
        setRows(candidateResult.rows);
        setTotalItems(candidateResult.totalItems);
        setDashboard(dashboardResult);
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        setError(
          cause instanceof Error ? cause.message : "Unable to load candidates.",
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
          setDashboardLoading(false);
        }
      });
    return () => controller.abort();
  }, []);

  const openReview = async (row: import("../../app/types").CandidateRow) => {
    setReviewing(row);
    setReviewLoading(true);
    setReviewError("");
    setReviewSaved(false);
    try {
      const result = await fetchCandidateReview(row.id);
      setApplications(result);
      const first = result[0] ?? null;
      setApplication(first);
      setReviewStatus(first?.applicationStatus ?? "UNDER_REVIEW");
      setReviewStage(first?.currentStage ?? "TECHNICAL_REVIEW");
      setCandidateStatus(row.status);
      setReviewNotes(first?.recruiterNotes ?? "");
    } catch (cause: unknown) {
      setReviewError(
        cause instanceof Error
          ? cause.message
          : "Unable to load the review workflow.",
      );
    } finally {
      setReviewLoading(false);
    }
  };

  const saveReview = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setReviewSaving(true);
    setReviewError("");
    setReviewSaved(false);
    try {
      if (application) {
        await updateCandidateReview(application.id, {
          applicationStatus: reviewStatus,
          currentStage: reviewStage,
          recruiterNotes: reviewNotes,
          version: application.version,
        });
        setApplication({
          ...application,
          applicationStatus: reviewStatus,
          currentStage: reviewStage,
          recruiterNotes: reviewNotes,
          version: application.version + 1,
        });
      } else if (reviewing) {
        await updateCandidateStatus(reviewing.id, candidateStatus);
        setReviewing({
          ...reviewing,
          status: candidateStatus,
          stage: candidateStatus.toLowerCase().replace(/_/g, " "),
        });
      }
      setReviewSaved(true);
    } catch (cause: unknown) {
      setReviewError(
        cause instanceof Error ? cause.message : "Unable to update the review.",
      );
    } finally {
      setReviewSaving(false);
    }
  };

  const openCandidateEditor = async (
    row?: import("../../app/types").CandidateRow,
  ) => {
    const candidate = row ?? reviewing;
    if (!candidate) return;
    if (row) setReviewing(row);
    setEditLoading(true);
    setEditError("");
    try {
      setEditingCandidate(await fetchCandidateDetail(candidate.id));
    } catch (cause: unknown) {
      setEditError(
        cause instanceof Error
          ? cause.message
          : "Unable to load candidate details.",
      );
    } finally {
      setEditLoading(false);
    }
  };

  const normalizedSearch = candidateSearch.trim().toLowerCase();
  const removeCandidate = async (
    row: import("../../app/types").CandidateRow,
  ) => {
    if (!window.confirm(`Delete ${row.name}? This cannot be undone.`)) return;
    setDeleteError("");
    setDeletingId(row.id);
    try {
      await deleteCandidate(row.id);
      setRows((current) => current.filter((item) => item.id !== row.id));
      setTotalItems((total) => Math.max(0, total - 1));
      if (reviewing?.id === row.id) setReviewing(null);
      if (editingCandidate?.id === row.id) setEditingCandidate(null);
    } catch (cause: unknown) {
      setDeleteError(
        cause instanceof Error ? cause.message : "Unable to delete candidate.",
      );
    } finally {
      setDeletingId(null);
    }
  };
  const visibleRows = rows.filter((row) => {
    const matchesSearch =
      !normalizedSearch ||
      [row.name, row.email, row.phone, row.id, row.reference].some((value) =>
        String(value ?? "")
          .toLowerCase()
          .includes(normalizedSearch),
      );
    return matchesSearch && (!candidateStage || row.status === candidateStage);
  });
  const screeningCount = rows.filter(
    (row) => row.status === "SCREENING",
  ).length;
  const interviewingCount = (dashboard?.interviews ?? []).reduce(
    (total, item) => total + item.total,
    0,
  );
  const finalReviewCount = (dashboard?.pipeline ?? [])
    .filter((item) =>
      ["SHORTLISTED", "FINAL_REVIEW", "OFFER"].includes(item.status),
    )
    .reduce((total, item) => total + item.total, 0);
  const healthPercent = (count: number) =>
    totalItems > 0 ? `${Math.round((count / totalItems) * 100)}%` : "0%";

  return (
    <>
      <ScreenHeading
        eyebrow="Talent pipeline"
        title="Candidates"
        description="Review the people and next steps across your open searches."
        action="Add candidate"
        onAction={onAddCandidate}
      />
      <Toolbar
        placeholder="Search name, email, ID, or phone"
        filterOptions={[
          { value: "", label: "All stages" },
          { value: "SCREENING", label: "Screening" },
          { value: "INTERVIEWING", label: "Interviewing" },
          { value: "SHORTLISTED", label: "Shortlisted" },
          { value: "FINAL_REVIEW", label: "Final review" },
          { value: "OFFER", label: "Offer" },
          { value: "REJECTED", label: "Rejected" },
        ]}
        filterValue={candidateStage}
        onFilterChange={setCandidateStage}
        value={candidateSearch}
        onChange={setCandidateSearch}
      />
      <div className="candidate-layout">
        <section className="panel table-panel">
          <div className="table-summary">
            <strong>
              {loading
                ? "Candidate records"
                : `${visibleRows.length} of ${totalItems} active candidates`}
            </strong>
            <span>
              {error
                ? "Unable to connect"
                : loading
                  ? "Loading candidate records..."
                  : "Live from candidate API"}
            </span>
          </div>
          {error ? (
            <div className="error-message">{error}</div>
          ) : (
            <>
              {loading && (
                <div className="candidate-list-loading">
                  <BusyIndicator
                    label={
                      rows.length > 0
                        ? "Refreshing candidates..."
                        : "Loading candidates..."
                    }
                  />
                </div>
              )}
              <div className="candidate-list" aria-busy={loading}>
                {deleteError && (
                  <div className="error-message">{deleteError}</div>
                )}
                {visibleRows.map((row) => (
                  <article className="candidate-row" key={row.id}>
                    <span className={`activity-avatar ${row.tone}`}>
                      {row.name
                        .split(" ")
                        .map((part) => part[0])
                        .join("")}
                    </span>
                    <div className="candidate-copy">
                      <strong>{row.name}</strong>
                      <span>{row.role}</span>
                      <small>
                        {row.activity} <i /> {row.time}
                      </small>
                    </div>
                    <span className={`status-pill ${row.tone}`}>
                      {row.stage}
                    </span>
                    <button
                      className="secondary-button compact-button"
                      onClick={() => void openReview(row)}
                    >
                      Review <ArrowUpRight size={14} />
                    </button>
                    <button
                      className="secondary-button compact-button"
                      onClick={() => void openCandidateEditor(row)}
                    >
                      Edit <FilePenLine size={14} />
                    </button>
                    <button
                      className="icon-button"
                      aria-label={`Delete ${row.name}`}
                      title={
                        row.hasOpenApplications
                          ? "Close open applications before deleting this candidate"
                          : "Delete candidate"
                      }
                      onClick={() => void removeCandidate(row)}
                      disabled={
                        deletingId === row.id || row.hasOpenApplications
                      }
                    >
                      <Trash2 size={16} />
                    </button>
                  </article>
                ))}
                {!loading && visibleRows.length === 0 && (
                  <div className="candidate-empty-state">
                    <strong>No candidates match your search.</strong>
                    <span>
                      Try a different name, email, ID, phone number, or stage.
                    </span>
                  </div>
                )}
              </div>
            </>
          )}
        </section>
        <section className="panel side-summary">
          {editingCandidate ? (
            <CandidateEditForm
              candidate={editingCandidate}
              onCancel={() => setEditingCandidate(null)}
              onSaved={() => {
                setEditingCandidate(null);
                setReviewSaved(true);
              }}
            />
          ) : reviewing ? (
            <>
              <p className="eyebrow">Candidate review</p>
              <h2>{reviewing.name}</h2>
              <button
                className="secondary-button compact-button"
                onClick={() => void openCandidateEditor()}
                disabled={editLoading}
              >
                {editLoading ? (
                  <BusyIndicator label="Loading details..." />
                ) : (
                  "Edit details"
                )}
              </button>
              {editError && <div className="error-message">{editError}</div>}
              {reviewLoading ? (
                <p className="muted-text">
                  <BusyIndicator label="Loading review details..." />
                </p>
              ) : applications.length === 0 ? (
                <form onSubmit={saveReview}>
                  <p className="muted-text">
                    No job application yet. Update the candidate pipeline status
                    while the profile is being reviewed.
                  </p>
                  <label className="field-label">
                    Candidate status
                    <select
                      className="form-input"
                      value={candidateStatus}
                      onChange={(event) =>
                        setCandidateStatus(event.target.value)
                      }
                    >
                      <option value="SCREENING">Screening</option>
                      <option value="ACTIVE">Active</option>
                      <option value="ON_HOLD">On hold</option>
                      <option value="REJECTED">Rejected</option>
                    </select>
                  </label>
                  {reviewError && (
                    <div className="error-message">{reviewError}</div>
                  )}
                  {reviewSaved && (
                    <div className="success-message">
                      <CheckCircle2 size={16} /> Review updated.
                    </div>
                  )}
                  <button
                    className="primary-button"
                    type="submit"
                    disabled={reviewSaving}
                  >
                    {reviewSaving ? "Saving..." : "Update review"}
                  </button>
                </form>
              ) : (
                <form onSubmit={saveReview}>
                  <label className="field-label">
                    Application
                    <select
                      className="form-input"
                      value={application?.id ?? ""}
                      onChange={(event) => {
                        const next = applications.find(
                          (item) => item.id === event.target.value,
                        );
                        setApplication(next ?? null);
                        setReviewStatus(
                          next?.applicationStatus ?? "UNDER_REVIEW",
                        );
                        setReviewStage(
                          next?.currentStage ?? "TECHNICAL_REVIEW",
                        );
                        setReviewNotes(next?.recruiterNotes ?? "");
                      }}
                    >
                      {applications.map((item) => (
                        <option value={item.id} key={item.id}>
                          {item.jobTitle}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="field-label">
                    Review status
                    <select
                      className="form-input"
                      value={reviewStatus}
                      onChange={(event) => setReviewStatus(event.target.value)}
                    >
                      <option value="UNDER_REVIEW">Under review</option>
                      <option value="SHORTLISTED">Shortlisted</option>
                      <option value="REJECTED">Rejected</option>
                      <option value="ON_HOLD">On hold</option>
                    </select>
                  </label>
                  <label className="field-label">
                    Review stage
                    <select
                      className="form-input"
                      value={reviewStage}
                      onChange={(event) => setReviewStage(event.target.value)}
                    >
                      <option value="TECHNICAL_REVIEW">Technical review</option>
                      <option value="PANEL_INTERVIEW">Panel interview</option>
                      <option value="HR_REVIEW">HR review</option>
                      <option value="OFFER">Offer</option>
                    </select>
                  </label>
                  <label className="field-label">
                    Reviewer notes
                    <textarea
                      className="form-input"
                      rows={5}
                      value={reviewNotes}
                      onChange={(event) => setReviewNotes(event.target.value)}
                      placeholder="Capture the decision, risks, and next step."
                    />
                  </label>
                  {reviewError && (
                    <div className="error-message">{reviewError}</div>
                  )}
                  {reviewSaved && (
                    <div className="success-message">
                      <CheckCircle2 size={16} /> Review updated.
                    </div>
                  )}
                  <button
                    className="primary-button"
                    type="submit"
                    disabled={reviewSaving}
                  >
                    {reviewSaving ? "Saving..." : "Update review"}
                  </button>
                </form>
              )}
            </>
          ) : (
            <>
              <p className="eyebrow">Pipeline health</p>
              <h2>
                {dashboardLoading
                  ? "Loading pipeline"
                  : "Live candidate pipeline"}
              </h2>
              <Progress
                label="Screening"
                value={healthPercent(screeningCount)}
                width={healthPercent(screeningCount)}
              />
              <Progress
                label="Interviewing"
                value={healthPercent(interviewingCount)}
                width={healthPercent(interviewingCount)}
              />
              <Progress
                label="Final review"
                value={healthPercent(finalReviewCount)}
                width={healthPercent(finalReviewCount)}
              />
              <button className="text-button">
                View pipeline report <ChevronRight size={16} />
              </button>
            </>
          )}
        </section>
      </div>
    </>
  );
  /*
  return (
    <>
      <ScreenHeading
        eyebrow="Talent pipeline"
        title="Candidates"
        description="Review the people and next steps across your open searches."
        action="Add candidate"
        onAction={onAddCandidate}
      />
      <Toolbar placeholder="Search candidates or roles" filter="All stages" />
      <div className="candidate-layout">
        <section className="panel table-panel">
          <div className="table-summary">
            <strong>
              {loading
                ? "Loading candidates..."
                : `${totalItems} active candidates`}
            </strong>
            <span>
              {error ? "Unable to connect" : "Live from candidate API"}
            </span>
          </div>
          {error ? (
            <div className="error-message">{error}</div>
          ) : (
            <div className="candidate-list">
              {rows.map((row) => (
                <article className="candidate-row" key={row.id}>
                  <span className={`activity-avatar ${row.tone}`}>
                    {row.name
                      .split(" ")
                      .map((part) => part[0])
                      .join("")}
                  </span>
                  <div className="candidate-copy">
                    <strong>{row.name}</strong>
                    <span>{row.role}</span>
                    <small>
                      {row.activity} <i /> {row.time}
                    </small>
                  </div>
                  <span className={`status-pill ${row.tone}`}>{row.stage}</span>
                  <button
                    className="secondary-button compact-button"
                    onClick={() => void openReview(row)}
                  >
                    Review <ArrowUpRight size={14} />
                  </button>
                </article>
              ))}
            </div>
          )}
        </section>
        <section className="panel side-summary">
          {editingCandidate ? (
            <CandidateEditForm
              candidate={editingCandidate}
              onCancel={() => setEditingCandidate(null)}
              onSaved={() => {
                setEditingCandidate(null);
                setReviewSaved(true);
              }}
            />
          ) : reviewing ? (
            <>
              <p className="eyebrow">Candidate review</p>
              <h2>{reviewing.name}</h2>
              <button
                className="secondary-button compact-button"
                onClick={() => void openCandidateEditor()}
                disabled={editLoading}
              >
                {editLoading ? "Loading details..." : "Edit details"}
              </button>
              {editError && <div className="error-message">{editError}</div>}
              {reviewLoading ? (
                <p className="muted-text">Loading review details...</p>
              ) : applications.length === 0 ? (
                <form onSubmit={saveReview}>
                  <p className="muted-text">
                    No job application yet. Update the candidate pipeline status
                    while the profile is being reviewed.
                  </p>
                  <label className="field-label">
                    Candidate status
                    <select
                      className="form-input"
                      value={candidateStatus}
                      onChange={(event) =>
                        setCandidateStatus(event.target.value)
                      }
                    >
                      <option value="SCREENING">Screening</option>
                      <option value="ACTIVE">Active</option>
                      <option value="ON_HOLD">On hold</option>
                      <option value="REJECTED">Rejected</option>
                    </select>
                  </label>
                  {reviewError && (
                    <div className="error-message">{reviewError}</div>
                  )}
                  {reviewSaved && (
                    <div className="success-message">
                      <CheckCircle2 size={16} /> Review updated.
                    </div>
                  )}
                  <button
                    className="primary-button"
                    type="submit"
                    disabled={reviewSaving}
                  >
                    {reviewSaving ? "Saving..." : "Update review"}
                  </button>
                </form>
              ) : (
                <form onSubmit={saveReview}>
                  <label className="field-label">
                    Application
                    <select
                      className="form-input"
                      value={application?.id ?? ""}
                      onChange={(event) => {
                        const next = applications.find(
                          (item) => item.id === event.target.value,
                        );
                        setApplication(next ?? null);
                        setReviewStatus(
                          next?.applicationStatus ?? "UNDER_REVIEW",
                        );
                        setReviewStage(
                          next?.currentStage ?? "TECHNICAL_REVIEW",
                        );
                        setReviewNotes(next?.recruiterNotes ?? "");
                      }}
                    >
                      {applications.map((item) => (
                        <option value={item.id} key={item.id}>
                          {item.jobTitle}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="field-label">
                    Review status
                    <select
                      className="form-input"
                      value={reviewStatus}
                      onChange={(event) => setReviewStatus(event.target.value)}
                    >
                      <option value="UNDER_REVIEW">Under review</option>
                      <option value="SHORTLISTED">Shortlisted</option>
                      <option value="REJECTED">Rejected</option>
                      <option value="ON_HOLD">On hold</option>
                    </select>
                  </label>
                  <label className="field-label">
                    Review stage
                    <select
                      className="form-input"
                      value={reviewStage}
                      onChange={(event) => setReviewStage(event.target.value)}
                    >
                      <option value="TECHNICAL_REVIEW">Technical review</option>
                      <option value="PANEL_INTERVIEW">Panel interview</option>
                      <option value="HR_REVIEW">HR review</option>
                      <option value="OFFER">Offer</option>
                    </select>
                  </label>
                  <label className="field-label">
                    Reviewer notes
                    <textarea
                      className="form-input"
                      rows={5}
                      value={reviewNotes}
                      onChange={(event) => setReviewNotes(event.target.value)}
                      placeholder="Capture the decision, risks, and next step."
                    />
                  </label>
                  {reviewError && (
                    <div className="error-message">{reviewError}</div>
                  )}
                  {reviewSaved && (
                    <div className="success-message">
                      <CheckCircle2 size={16} /> Review updated.
                    </div>
                  )}
                  <button
                    className="primary-button"
                    type="submit"
                    disabled={reviewSaving}
                  >
                    {reviewSaving ? "Saving..." : "Update review"}
                  </button>
                </form>
              )}
            </>
          ) : (
            <>
              <p className="eyebrow">Pipeline health</p>
              <h2>Momentum is steady</h2>
              <Progress label="Screening" value="68%" width="68%" />
              <Progress label="Interviewing" value="42%" width="42%" />
              <Progress label="Final review" value="24%" width="24%" />
              <button className="text-button">
                View pipeline report <ChevronRight size={16} />
              </button>
            </>
          )}
        </section>
      </div>
    </>
  );
  */
}

type EmployeeInformationFormValues = {
  dateOfBirth: string;
  bloodGroup: string;
  address: string;
  employeeId: string;
  laptopSerialNumber: string;
  emergencyContactName: string;
  emergencyContactRelationship: string;
  emergencyContactNumber: string;
  bankAccountHolderName: string;
  bankName: string;
  bankBranchName: string;
  bankAccountNumber: string;
  bankIfscCode: string;
  employeeSignature: string;
  employeeDeclarationDate: string;
  employeeInformationConfirmed: boolean;
};

function EmployeeInformationFields({
  values,
  onTextChange,
  onConfirmedChange,
}: {
  values: EmployeeInformationFormValues;
  onTextChange: (
    field: keyof Omit<
      EmployeeInformationFormValues,
      "employeeInformationConfirmed"
    >,
    value: string,
  ) => void;
  onConfirmedChange: (value: boolean) => void;
}) {
  return (
    <div className="employee-information-fields">
      <fieldset className="employee-information-section">
        <legend>Personal details</legend>
        <div className="form-grid">
          <label className="field-label">
            Birthday
            <input
              className="form-input"
              type="date"
              value={values.dateOfBirth}
              onChange={(event) =>
                onTextChange("dateOfBirth", event.target.value)
              }
            />
          </label>
          <label className="field-label">
            Blood group
            <select
              className="form-input"
              value={values.bloodGroup}
              onChange={(event) =>
                onTextChange("bloodGroup", event.target.value)
              }
            >
              <option value="">Select blood group</option>
              {["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"].map(
                (group) => (
                  <option value={group} key={group}>
                    {group}
                  </option>
                ),
              )}
            </select>
          </label>
          <label className="field-label employee-information-wide">
            Address
            <textarea
              className="form-input"
              rows={3}
              value={values.address}
              onChange={(event) => onTextChange("address", event.target.value)}
            />
          </label>
        </div>
      </fieldset>

      <fieldset className="employee-information-section">
        <legend>Work details</legend>
        <div className="form-grid">
          <label className="field-label">
            Employee ID <span aria-hidden="true">*</span>
            <input
              className="form-input"
              required
              value={values.employeeId}
              maxLength={100}
              onChange={(event) =>
                onTextChange("employeeId", event.target.value)
              }
            />
          </label>
          <label className="field-label">
            Laptop serial number
            <input
              className="form-input"
              value={values.laptopSerialNumber}
              maxLength={200}
              onChange={(event) =>
                onTextChange("laptopSerialNumber", event.target.value)
              }
            />
          </label>
        </div>
      </fieldset>

      <fieldset className="employee-information-section">
        <legend>Emergency contact</legend>
        <div className="form-grid">
          <label className="field-label">
            Contact name
            <input
              className="form-input"
              value={values.emergencyContactName}
              maxLength={200}
              onChange={(event) =>
                onTextChange("emergencyContactName", event.target.value)
              }
            />
          </label>
          <label className="field-label">
            Relationship
            <input
              className="form-input"
              value={values.emergencyContactRelationship}
              maxLength={100}
              onChange={(event) =>
                onTextChange("emergencyContactRelationship", event.target.value)
              }
            />
          </label>
          <label className="field-label">
            Contact number
            <input
              className="form-input"
              type="tel"
              value={values.emergencyContactNumber}
              maxLength={20}
              onChange={(event) =>
                onTextChange("emergencyContactNumber", event.target.value)
              }
            />
          </label>
        </div>
      </fieldset>

      <fieldset className="employee-information-section">
        <legend>Bank details (for salary / reimbursement)</legend>
        <div className="form-grid">
          <label className="field-label">
            Account holder name <span aria-hidden="true">*</span>
            <input
              className="form-input"
              required
              value={values.bankAccountHolderName}
              maxLength={200}
              onChange={(event) =>
                onTextChange("bankAccountHolderName", event.target.value)
              }
            />
          </label>
          <label className="field-label">
            Bank name <span aria-hidden="true">*</span>
            <input
              className="form-input"
              required
              value={values.bankName}
              maxLength={200}
              onChange={(event) => onTextChange("bankName", event.target.value)}
            />
          </label>
          <label className="field-label">
            Branch name
            <input
              className="form-input"
              value={values.bankBranchName}
              maxLength={200}
              onChange={(event) =>
                onTextChange("bankBranchName", event.target.value)
              }
            />
          </label>
          <label className="field-label">
            Account number <span aria-hidden="true">*</span>
            <input
              className="form-input"
              required
              value={values.bankAccountNumber}
              maxLength={100}
              autoComplete="off"
              onChange={(event) =>
                onTextChange("bankAccountNumber", event.target.value)
              }
            />
          </label>
          <label className="field-label">
            IFSC code <span aria-hidden="true">*</span>
            <input
              className="form-input"
              required
              value={values.bankIfscCode}
              maxLength={11}
              pattern="[A-Za-z]{4}0[A-Za-z0-9]{6}"
              onChange={(event) =>
                onTextChange("bankIfscCode", event.target.value.toUpperCase())
              }
            />
          </label>
        </div>
      </fieldset>

      <fieldset className="employee-information-section">
        <legend>Declaration</legend>
        <p className="muted-text">
          I confirm that the information given above is correct.
        </p>
        <div className="form-grid">
          <label className="field-label">
            Employee signature
            <input
              className="form-input"
              value={values.employeeSignature}
              maxLength={500}
              placeholder="Type the employee's full name"
              onChange={(event) =>
                onTextChange("employeeSignature", event.target.value)
              }
            />
          </label>
          <label className="field-label">
            Date
            <input
              className="form-input"
              type="date"
              value={values.employeeDeclarationDate}
              onChange={(event) =>
                onTextChange("employeeDeclarationDate", event.target.value)
              }
            />
          </label>
        </div>
        <label className="role-check">
          <input
            type="checkbox"
            checked={values.employeeInformationConfirmed}
            onChange={(event) => onConfirmedChange(event.target.checked)}
          />
          <span>
            <strong>Employee information confirmed</strong>
            <small>
              The employee has reviewed and confirmed these details.
            </small>
          </span>
        </label>
      </fieldset>
    </div>
  );
}

function CandidateEditForm({
  candidate,
  onCancel,
  onSaved,
}: {
  candidate: CandidateEditDetails;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState({
    firstName: candidate.firstName,
    middleName: candidate.middleName ?? "",
    lastName: candidate.lastName,
    email: candidate.email,
    mobileNumber: candidate.mobileNumber,
    dateOfBirth: candidate.dateOfBirth ?? "",
    bloodGroup: candidate.bloodGroup ?? "",
    address: candidate.address ?? "",
    employeeId: candidate.employeeId ?? "",
    laptopSerialNumber: candidate.laptopSerialNumber ?? "",
    emergencyContactName: candidate.emergencyContactName ?? "",
    emergencyContactRelationship: candidate.emergencyContactRelationship ?? "",
    emergencyContactNumber: candidate.emergencyContactNumber ?? "",
    bankAccountHolderName: candidate.bankAccountHolderName ?? "",
    bankName: candidate.bankName ?? "",
    bankBranchName: candidate.bankBranchName ?? "",
    bankAccountNumber: candidate.bankAccountNumber ?? "",
    bankIfscCode: candidate.bankIfscCode ?? "",
    employeeSignature: candidate.employeeSignature ?? "",
    employeeDeclarationDate: candidate.employeeDeclarationDate ?? "",
    employeeInformationConfirmed: candidate.employeeInformationConfirmed,
    totalExperienceYears: String(candidate.totalExperienceYears),
    relevantExperienceYears: String(candidate.relevantExperienceYears),
    currentCompany: candidate.currentCompany ?? "",
    currentPosition: candidate.currentPosition ?? "",
    recruiterNotes: candidate.recruiterNotes ?? "",
    skills: candidate.skills.map((skill) => skill.skillName).join(", "),
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const updateField = (field: keyof typeof form, value: string) =>
    setForm((current) => ({ ...current, [field]: value }));
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await updateCandidate(candidate.id, {
        ...form,
        totalExperienceYears: Number(form.totalExperienceYears),
        relevantExperienceYears: Number(form.relevantExperienceYears),
        consentGiven: candidate.consentGiven,
        skills: form.skills
          .split(",")
          .map((skill) => ({ skillName: skill.trim() }))
          .filter((skill) => skill.skillName),
        version: candidate.version,
      });
      onSaved();
    } catch (cause: unknown) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to update candidate details.",
      );
    } finally {
      setSaving(false);
    }
  };
  return (
    <section className="panel form-panel">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">Candidate profile</p>
          <h2>Edit candidate details</h2>
        </div>
        <button
          className="secondary-button compact-button"
          type="button"
          onClick={onCancel}
        >
          Cancel
        </button>
      </div>
      <form onSubmit={submit}>
        <div className="form-grid">
          <label className="field-label">
            First name
            <input
              className="form-input"
              required
              value={form.firstName}
              onChange={(event) => updateField("firstName", event.target.value)}
            />
          </label>
          <label className="field-label">
            Last name
            <input
              className="form-input"
              required
              value={form.lastName}
              onChange={(event) => updateField("lastName", event.target.value)}
            />
          </label>
          <label className="field-label">
            Middle name
            <input
              className="form-input"
              value={form.middleName}
              onChange={(event) =>
                updateField("middleName", event.target.value)
              }
            />
          </label>
          <label className="field-label">
            Email
            <input
              className="form-input"
              required
              type="email"
              value={form.email}
              onChange={(event) => updateField("email", event.target.value)}
            />
          </label>
          <label className="field-label">
            Mobile number
            <input
              className="form-input"
              required
              value={form.mobileNumber}
              onChange={(event) =>
                updateField("mobileNumber", event.target.value)
              }
            />
          </label>
          <label className="field-label">
            Total experience (years)
            <input
              className="form-input"
              required
              type="number"
              min="0"
              max="60"
              step="0.01"
              value={form.totalExperienceYears}
              onChange={(event) =>
                updateField("totalExperienceYears", event.target.value)
              }
            />
          </label>
          <label className="field-label">
            Relevant experience (years)
            <input
              className="form-input"
              required
              type="number"
              min="0"
              max="60"
              step="0.01"
              value={form.relevantExperienceYears}
              onChange={(event) =>
                updateField("relevantExperienceYears", event.target.value)
              }
            />
          </label>
          <label className="field-label">
            Current company
            <input
              className="form-input"
              value={form.currentCompany}
              onChange={(event) =>
                updateField("currentCompany", event.target.value)
              }
            />
          </label>
          <label className="field-label">
            Current position
            <input
              className="form-input"
              value={form.currentPosition}
              onChange={(event) =>
                updateField("currentPosition", event.target.value)
              }
            />
          </label>
          <label className="field-label">
            Skills
            <input
              className="form-input"
              value={form.skills}
              onChange={(event) => updateField("skills", event.target.value)}
              placeholder="React, PostgreSQL, Hiring"
            />
          </label>
          <label className="field-label">
            Recruiter notes
            <textarea
              className="form-input"
              rows={4}
              value={form.recruiterNotes}
              onChange={(event) =>
                updateField("recruiterNotes", event.target.value)
              }
            />
          </label>
        </div>
        <EmployeeInformationFields
          values={form}
          onTextChange={(field, value) => updateField(field, value)}
          onConfirmedChange={(value) =>
            setForm((current) => ({
              ...current,
              employeeInformationConfirmed: value,
            }))
          }
        />
        {error && <div className="error-message">{error}</div>}
        <button className="primary-button" type="submit" disabled={saving}>
          {saving ? "Saving..." : "Save candidate details"}
        </button>
      </form>
    </section>
  );
}

export function AddCandidateScreen({ onBack }: { onBack: () => void }) {
  const [form, setForm] = useState({
    firstName: "",
    middleName: "",
    lastName: "",
    email: "",
    mobileNumber: "",
    dateOfBirth: "",
    bloodGroup: "",
    address: "",
    employeeId: "",
    laptopSerialNumber: "",
    emergencyContactName: "",
    emergencyContactRelationship: "",
    emergencyContactNumber: "",
    bankAccountHolderName: "",
    bankName: "",
    bankBranchName: "",
    bankAccountNumber: "",
    bankIfscCode: "",
    employeeSignature: "",
    employeeDeclarationDate: "",
    employeeInformationConfirmed: false,
    totalExperienceYears: "",
    relevantExperienceYears: "",
    currentCompany: "",
    currentPosition: "",
    skills: "",
    consentGiven: false,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  const updateField = (field: keyof typeof form, value: string) =>
    setForm((current) => ({ ...current, [field]: value }));
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const totalExperience = Number(form.totalExperienceYears);
    const relevantExperience = Number(form.relevantExperienceYears);
    if (
      !form.firstName.trim() ||
      !form.lastName.trim() ||
      !form.email.trim() ||
      !form.mobileNumber.trim() ||
      !form.totalExperienceYears.trim() ||
      !form.relevantExperienceYears.trim()
    ) {
      setError("Complete all required fields before adding the candidate.");
      return;
    }
    if (
      !Number.isFinite(totalExperience) ||
      totalExperience < 0 ||
      totalExperience > 60 ||
      !Number.isFinite(relevantExperience) ||
      relevantExperience < 0 ||
      relevantExperience > 60
    ) {
      setError("Experience values must be between 0 and 60 years.");
      return;
    }
    if (relevantExperience > totalExperience) {
      setError("Relevant experience cannot exceed total experience.");
      return;
    }
    if (!form.consentGiven) {
      setError("Candidate consent is required before adding the candidate.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const {
        skills,
        totalExperienceYears,
        relevantExperienceYears,
        ...candidate
      } = form;
      await createCandidate({
        ...candidate,
        totalExperienceYears: Number(totalExperienceYears),
        relevantExperienceYears: Number(relevantExperienceYears),
        ...(skills.trim()
          ? {
              skills: skills
                .split(",")
                .map((skill) => ({ skillName: skill.trim() }))
                .filter((skill) => skill.skillName),
            }
          : {}),
      });
      setSaved(true);
    } catch (cause: unknown) {
      setError(
        cause instanceof Error ? cause.message : "Unable to add candidate.",
      );
    } finally {
      setSaving(false);
    }
  };

  if (saved)
    return (
      <section className="panel form-panel">
        <div className="success-message">
          <CheckCircle2 size={18} /> Candidate added successfully.
        </div>
        <button className="secondary-button" onClick={onBack}>
          Back to candidates <ArrowLeft size={16} />
        </button>
      </section>
    );
  return (
    <>
      <div className="page-heading screen-heading">
        <div>
          <p className="eyebrow">Talent pipeline</p>
          <h1>Add candidate</h1>
          <p className="lede">
            Create a candidate profile and keep the hiring team moving.
          </p>
        </div>
        <button className="secondary-button" onClick={onBack}>
          <ArrowLeft size={16} /> Back to candidates
        </button>
      </div>
      <section className="panel form-panel">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">Candidate profile</p>
            <h2>Contact and experience</h2>
          </div>
          <UserPlus size={20} />
        </div>
        <form onSubmit={submit}>
          <div className="form-grid">
            <label className="field-label">
              First name
              <input
                className="form-input"
                required
                value={form.firstName}
                onChange={(event) =>
                  updateField("firstName", event.target.value)
                }
              />
            </label>
            <label className="field-label">
              Last name
              <input
                className="form-input"
                required
                value={form.lastName}
                onChange={(event) =>
                  updateField("lastName", event.target.value)
                }
              />
            </label>
            <label className="field-label">
              Middle name
              <input
                className="form-input"
                value={form.middleName}
                onChange={(event) =>
                  updateField("middleName", event.target.value)
                }
              />
            </label>
            <label className="field-label">
              Email
              <input
                className="form-input"
                required
                type="email"
                value={form.email}
                onChange={(event) => updateField("email", event.target.value)}
              />
            </label>
            <label className="field-label">
              Mobile number
              <input
                className="form-input"
                required
                value={form.mobileNumber}
                onChange={(event) =>
                  updateField("mobileNumber", event.target.value)
                }
                placeholder="+1 555 010 1234"
              />
            </label>
            <label className="field-label">
              Total experience (years)
              <input
                className="form-input"
                required
                type="number"
                min="0"
                max="60"
                step="0.01"
                value={form.totalExperienceYears}
                onChange={(event) =>
                  updateField("totalExperienceYears", event.target.value)
                }
              />
            </label>
            <label className="field-label">
              Relevant experience (years)
              <input
                className="form-input"
                required
                type="number"
                min="0"
                max="60"
                step="0.01"
                value={form.relevantExperienceYears}
                onChange={(event) =>
                  updateField("relevantExperienceYears", event.target.value)
                }
              />
            </label>
            <label className="field-label">
              Current company
              <input
                className="form-input"
                value={form.currentCompany}
                onChange={(event) =>
                  updateField("currentCompany", event.target.value)
                }
              />
            </label>
            <label className="field-label">
              Current position
              <input
                className="form-input"
                value={form.currentPosition}
                onChange={(event) =>
                  updateField("currentPosition", event.target.value)
                }
              />
            </label>
          </div>
          <EmployeeInformationFields
            values={form}
            onTextChange={(field, value) => updateField(field, value)}
            onConfirmedChange={(value) =>
              setForm((current) => ({
                ...current,
                employeeInformationConfirmed: value,
              }))
            }
          />
          <label className="field-label">
            Skills
            <input
              className="form-input"
              value={form.skills}
              onChange={(event) => updateField("skills", event.target.value)}
              placeholder="React, TypeScript, Product design"
            />
          </label>
          <label className="role-check">
            <input
              type="checkbox"
              checked={form.consentGiven}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  consentGiven: event.target.checked,
                }))
              }
            />
            <span>
              <strong>Candidate consent received</strong>
              <small>The candidate agreed to their data being processed.</small>
            </span>
          </label>
          {error && <div className="error-message">{error}</div>}
          <button
            className="primary-button"
            type="submit"
            disabled={saving || !form.consentGiven}
          >
            {saving ? "Adding candidate..." : "Add candidate"}{" "}
            <UserPlus size={16} />
          </button>
        </form>
      </section>
    </>
  );
}

export function InterviewsScreen() {
  const [interviews, setInterviews] = useState<
    Awaited<ReturnType<typeof fetchInterviews>>
  >([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    fetchInterviews(controller.signal)
      .then(setInterviews)
      .catch((cause: unknown) => {
        if (!controller.signal.aborted)
          setError(
            cause instanceof Error
              ? cause.message
              : "Unable to load interviews.",
          );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);

  const statusTone = (status: string) =>
    ["SUBMITTED", "EVALUATED"].includes(status)
      ? "green"
      : ["REVOKED", "EXPIRED", "CANCELLED"].includes(status)
        ? "plum"
        : "blue";
  const dateLabel = (value: string | null) =>
    value
      ? new Date(value).toLocaleString([], {
          dateStyle: "medium",
          timeStyle: "short",
        })
      : "Not scheduled";

  return (
    <>
      <ScreenHeading
        eyebrow="Team calendar"
        title="Interviews"
        description="A clear view of the conversations scheduled across your team."
        action="Schedule interview"
      />
      <div className="interview-summary">
        <Metric
          label="Total interviews"
          value={String(interviews.length)}
          detail="From the database"
          tone="blue"
        />
        <Metric
          label="Completed"
          value={String(
            interviews.filter((interview) =>
              ["SUBMITTED", "EVALUATED"].includes(interview.interviewStatus),
            ).length,
          )}
          detail="Submitted or evaluated"
          tone="green"
        />
        <Metric
          label="Needs feedback"
          value={String(
            interviews.filter(
              (interview) => interview.interviewStatus === "SUBMITTED",
            ).length,
          )}
          detail="Submitted interviews"
          tone="amber"
        />
      </div>
      <section className="panel table-panel">
        <div className="calendar-heading">
          <div>
            <p className="eyebrow">Live interview records</p>
            <h2>Interview schedule</h2>
          </div>
          <button className="filter-button">
            <CalendarDays size={16} /> This week <ChevronRight size={14} />
          </button>
        </div>
        {loading && (
          <p className="muted-text">
            <BusyIndicator label="Loading interviews..." />
          </p>
        )}
        {error && <div className="error-message">{error}</div>}
        {!loading && !error && interviews.length === 0 && (
          <p className="muted-text">No interviews found.</p>
        )}
        <div className="interview-list">
          {interviews.map((interview) => (
            <article className="interview-row" key={interview.id}>
              <time>
                {dateLabel(interview.scheduledStartAt ?? interview.invitedAt)}
              </time>
              <span
                className={`activity-avatar ${statusTone(interview.interviewStatus)}`}
              >
                {interview.candidateName
                  .split(" ")
                  .map((part) => part[0])
                  .join("")}
              </span>
              <div>
                <strong>{interview.candidateName}</strong>
                <span>
                  {interview.interviewType} · {interview.jobTitle}
                </span>
              </div>
              <span className="interview-status">
                <CheckCircle2 size={16} /> {interview.interviewStatus}
              </span>
              <button
                className="icon-button"
                aria-label={`Open interview with ${interview.candidateName}`}
              >
                <ChevronRight size={18} />
              </button>
            </article>
          ))}
        </div>
      </section>
    </>
  );
}

export function ReportsScreen() {
  const [report, setReport] = useState<DashboardSummary | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fetchDashboardSummary()
      .then(setReport)
      .catch((cause: unknown) =>
        setError(
          cause instanceof Error ? cause.message : "Unable to load reports.",
        ),
      );
  }, []);

  const pipelineTotal =
    report?.pipeline.reduce((total, item) => total + item.total, 0) ?? 0;
  const interviewTotal =
    report?.interviews.reduce((total, item) => total + item.total, 0) ?? 0;
  const activeInterviewTotal =
    report?.interviews
      .filter(
        (item) => !["COMPLETED", "CANCELLED", "NO_SHOW"].includes(item.status),
      )
      .reduce((total, item) => total + item.total, 0) ?? 0;
  const offerTotal =
    report?.offers.reduce((total, item) => total + item.total, 0) ?? 0;
  const acceptedOffers =
    report?.offers.find((item) => item.status === "ACCEPTED")?.total ?? 0;
  const offerAcceptance = offerTotal
    ? Math.round((acceptedOffers / offerTotal) * 100)
    : 0;
  const pipelineRows =
    report?.pipeline.map((item, index) => ({
      label: item.status
        .toLowerCase()
        .replace(/_/g, " ")
        .replace(/\b\w/g, (letter) => letter.toUpperCase()),
      count: item.total,
      percentage: pipelineTotal
        ? Math.round((item.total / pipelineTotal) * 100)
        : 0,
      tone: ["blue", "green", "amber", "plum"][index % 4],
    })) ?? [];

  return (
    <>
      <ScreenHeading
        eyebrow="Hiring intelligence"
        title="Reports"
        description="Understand where your hiring process is accelerating and where it needs attention."
        action="Export report"
      />
      <div className="report-toolbar">
        <button className="filter-button">
          <CalendarDays size={16} /> Last 30 days <ChevronRight size={14} />
        </button>
        <button className="secondary-button">
          <Download size={16} /> Download CSV
        </button>
      </div>
      {error && <div className="error-message">{error}</div>}
      {!report && !error && (
        <p className="muted-text">
          <BusyIndicator label="Loading reports..." />
        </p>
      )}
      {report && (
        <div className="metric-grid report-metrics">
          <Metric
            label="Candidates"
            value={String(report.summary.candidates)}
            detail={`${pipelineTotal} applications in pipeline`}
            tone="blue"
          />
          <Metric
            label="Open roles"
            value={String(report.summary.openJobs)}
            detail="Currently accepting applications"
            tone="green"
          />
          <Metric
            label="Active interviews"
            value={String(activeInterviewTotal)}
            detail={`${interviewTotal} total interviews`}
            tone="amber"
          />
          <Metric
            label="Offer acceptance"
            value={`${offerAcceptance}%`}
            detail={`${acceptedOffers} of ${offerTotal} offers accepted`}
            tone="plum"
          />
        </div>
      )}
      <div className="report-grid">
        <section className="panel chart-panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">Pipeline conversion</p>
              <h2>Candidate flow</h2>
            </div>
            <TrendingUp className="chart-trend" size={20} />
          </div>
          <div className="bar-chart" aria-label="Candidate flow by stage">
            {pipelineRows.map(({ label, percentage, count, tone }) => (
              <div className="bar-row" key={label}>
                <span>{label}</span>
                <span className="bar-track">
                  <span className={tone} style={{ width: `${percentage}%` }} />
                </span>
                <strong>
                  {count} · {percentage}%
                </strong>
              </div>
            ))}
          </div>
        </section>
        <section className="panel insight-panel">
          <p className="eyebrow">Team insight</p>
          <h2>Interview feedback is your next lever.</h2>
          <p>
            Feedback is arriving 1.6 days faster than last month, but six
            interviews still need a scorecard.
          </p>
          <button className="text-button">
            Open feedback queue <ChevronRight size={16} />
          </button>
        </section>
      </div>
    </>
  );
}

import {
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FilePenLine,
  Search,
  Save,
  Video,
  X,
} from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import {
  fetchEvaluationReview,
  fetchFileDownload,
  fetchInterviews,
  submitEvaluation,
  type EvaluationReview,
  type InterviewListItem,
} from "../../app/api";
import { BusyIndicator, SavedNote, ScreenHeading } from "../shared/ScreenPrimitives";

export function QuestionSetsScreen() {
  const [questionType, setQuestionType] = useState("Single choice");
  const [questions, setQuestions] = useState([
    "How would you improve this product experience?",
  ]);
  const [saved, setSaved] = useState(false);
  return (
    <>
      <ScreenHeading
        eyebrow="Assessment studio"
        title="Question sets"
        description="Build consistent, candidate-safe interview assessments with timed questions."
        action="Publish set"
      />
      <div className="question-layout">
        <section className="panel question-list">
          <div className="table-summary">
            <strong>Product designer interview</strong>
            <span className="status-pill amber">Draft v3</span>
          </div>
          {questions.map((question, index) => (
            <button
              className={
                index === 0 ? "question-item selected" : "question-item"
              }
              key={question}
            >
              <span>{String(index + 1).padStart(2, "0")}</span>
              <div>
                <strong>{question}</strong>
                <small>
                  {index === 0 ? questionType : "Descriptive"} ·{" "}
                  {index === 0 ? "02:00" : "05:00"}
                </small>
              </div>
              <ChevronRight size={16} />
            </button>
          ))}
          <button
            className="add-question"
            onClick={() =>
              setQuestions([...questions, "New interview question"])
            }
          >
            <FilePenLine size={16} /> Add question
          </button>
        </section>
        <section className="panel question-editor">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">Question 01</p>
              <h2>Question details</h2>
            </div>
            <button className="icon-button" aria-label="Close editor">
              <X size={18} />
            </button>
          </div>
          <label className="field-label">
            Prompt
            <textarea
              className="form-input textarea"
              defaultValue={questions[0]}
            />
          </label>
          <div className="form-grid">
            <label className="field-label">
              Question type
              <select
                className="form-input"
                value={questionType}
                onChange={(event) => setQuestionType(event.target.value)}
              >
                <option>Single choice</option>
                <option>Multiple choice</option>
                <option>Video response</option>
                <option>Descriptive</option>
              </select>
            </label>
            <label className="field-label">
              Answer timer
              <select className="form-input" defaultValue="02:00">
                <option>01:00</option>
                <option>02:00</option>
                <option>05:00</option>
                <option>10:00</option>
              </select>
            </label>
          </div>
          {(questionType === "Single choice" ||
            questionType === "Multiple choice") && (
            <div className="option-editor">
              <div className="editor-label">
                Answer options{" "}
                <small>
                  {questionType === "Multiple choice"
                    ? "Select all correct options"
                    : "Select one correct option"}
                </small>
              </div>
              {[
                "A clean, measurable outcome",
                "A faster workflow",
                "A visual redesign",
              ].map((option, index) => (
                <label className="option-row" key={option}>
                  <input
                    type={
                      questionType === "Multiple choice" ? "checkbox" : "radio"
                    }
                    name="answer"
                    defaultChecked={index === 0}
                  />
                  <span>{option}</span>
                  <Check size={15} />
                </label>
              ))}
            </div>
          )}
          {questionType === "Video response" && (
            <div className="video-setting">
              <Video size={20} />
              <div>
                <strong>Candidate video response</strong>
                <span>
                  Camera and microphone permission is requested before
                  recording.
                </span>
              </div>
            </div>
          )}
          <label className="field-label">
            Reviewer guidance
            <textarea
              className="form-input textarea"
              placeholder="What should the interviewer look for?"
            />
          </label>
          <button className="primary-button" onClick={() => setSaved(true)}>
            <Save size={16} /> Save question
          </button>
          {saved && <SavedNote>Saved as draft</SavedNote>}
        </section>
      </div>
    </>
  );
}

export function EvaluationScreen({
  candidateMode = false,
}: {
  candidateMode?: boolean;
}) {
  const [interviews, setInterviews] = useState<InterviewListItem[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [candidateSearch, setCandidateSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [candidatePage, setCandidatePage] = useState(1);
  const [activeEvaluationPanel, setActiveEvaluationPanel] = useState<"answers" | "scorecard">("answers");
  const [review, setReview] = useState<EvaluationReview | null>(null);
  const [technicalRating, setTechnicalRating] = useState("4");
  const [communicationRating, setCommunicationRating] = useState("4");
  const [problemSolvingRating, setProblemSolvingRating] = useState("4");
  const [culturalFitRating, setCulturalFitRating] = useState("4");
  const [overallRating, setOverallRating] = useState("4");
  const [recommendation, setRecommendation] = useState("HIRE");
  const [recommendFurtherInterview, setRecommendFurtherInterview] = useState(false);
  const [strengths, setStrengths] = useState("");
  const [weaknesses, setWeaknesses] = useState("");
  const [comments, setComments] = useState<Record<string, string>>({});
  const [questionCorrectness, setQuestionCorrectness] = useState<Record<string, string>>({});
  const [videoUrls, setVideoUrls] = useState<Record<string, string>>({});
  const [finalComments, setFinalComments] = useState("");
  const [loading, setLoading] = useState(true);
  const [reviewLoading, setReviewLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    fetchInterviews()
      .then((rows) => {
        setInterviews(rows);
        setSelectedId(
          rows.find((row) =>
            ["SUBMITTED", "EVALUATED"].includes(
              String(row.interviewStatus).toUpperCase(),
            ),
          )?.id ?? "",
        );
      })
      .catch((cause: unknown) =>
        setError(
          cause instanceof Error
            ? cause.message
            : "Unable to load submitted interviews.",
        ),
      )
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!selectedId) return;
    setReviewLoading(true);
    setSaved(false);
    setError("");
    setReview(null);
    setTechnicalRating("4");
    setCommunicationRating("4");
    setProblemSolvingRating("4");
    setCulturalFitRating("4");
    setOverallRating("4");
    setRecommendation("HIRE");
    setRecommendFurtherInterview(false);
    setStrengths("");
    setWeaknesses("");
    setFinalComments("");
    setVideoUrls({});
    fetchEvaluationReview(selectedId)
      .then((result) => {
        setReview(result);
        const savedEvaluation = result.evaluation;
        setTechnicalRating(String(savedEvaluation?.technicalRating ?? 4));
        setCommunicationRating(String(savedEvaluation?.communicationRating ?? 4));
        setProblemSolvingRating(String(savedEvaluation?.problemSolvingRating ?? 4));
        setCulturalFitRating(String(savedEvaluation?.culturalFitRating ?? 4));
        setOverallRating(String(savedEvaluation?.overallRating ?? 4));
        setRecommendation(savedEvaluation?.recommendation ?? "HIRE");
        setRecommendFurtherInterview(savedEvaluation?.recommendFurtherInterview ?? false);
        setStrengths(savedEvaluation?.strengths ?? "");
        setWeaknesses(savedEvaluation?.weaknesses ?? "");
        setFinalComments(savedEvaluation?.finalComments ?? "");
        setComments(
          Object.fromEntries(result.questions.map((question) => {
            const evaluation = savedEvaluation?.questionEvaluations.find((item) => item.interviewAnswerId === question.answerId);
            return [question.id, evaluation?.comments ?? ""];
          })),
        );
        setQuestionCorrectness(
          Object.fromEntries(result.questions.filter((question) => question.answerId).map((question) => {
            const evaluation = savedEvaluation?.questionEvaluations.find((item) => item.interviewAnswerId === question.answerId);
            return [question.id, evaluation?.isCorrect == null ? "" : String(evaluation.isCorrect)];
          })),
        );
        void Promise.all(
          result.questions
            .filter((question) => question.videoResponse)
            .map(async (question) => {
              const download = await fetchFileDownload(question.videoResponse!.fileAssetId);
              return [question.id, download.url] as const;
            }),
        ).then((downloads) => setVideoUrls(Object.fromEntries(downloads))).catch((cause: unknown) =>
          setError(cause instanceof Error ? cause.message : "Unable to load video responses."),
        );
      })
      .catch((cause: unknown) =>
        setError(
          cause instanceof Error
            ? cause.message
            : "Unable to load interview answers.",
        ),
      )
      .finally(() => setReviewLoading(false));
  }, [selectedId]);

  const saveEvaluation = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!review) return;
    const scores = {
      technicalRating: Number(technicalRating),
      communicationRating: Number(communicationRating),
      problemSolvingRating: Number(problemSolvingRating),
      culturalFitRating: Number(culturalFitRating),
      overallRating: Number(overallRating),
    };
    if (Object.values(scores).some((score) => !Number.isInteger(score) || score < 1 || score > 5)) {
      setError("Choose a rating from 1 to 5 for every scorecard field.");
      return;
    }
    if (!["STRONG_HIRE", "HIRE", "NO_HIRE", "STRONG_NO_HIRE", "ON_HOLD"].includes(recommendation)) {
      setError("Choose a valid recommendation before submitting the evaluation.");
      return;
    }
    if (strengths.length > 2000 || weaknesses.length > 2000) {
      setError("Strengths and weaknesses must be 2000 characters or fewer.");
      return;
    }
    if (!finalComments.trim()) {
      setError("Add final comments before submitting the evaluation.");
      return;
    }
    if (finalComments.trim().length > 5000) {
      setError("Final comments must be 5000 characters or fewer.");
      return;
    }
    if (Object.values(comments).some((comment) => comment.length > 2000)) {
      setError("Question comments must be 2000 characters or fewer.");
      return;
    }
    const unansweredEvaluations = review.questions.filter(
      (question) => question.answerId && !["true", "false"].includes(questionCorrectness[question.id] ?? ""),
    );
    if (unansweredEvaluations.length > 0) {
      setError("Choose Correct or Not correct for every submitted answer.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await submitEvaluation(review.interviewId, {
        ...scores,
        recommendation,
        recommendFurtherInterview,
        strengths: strengths.trim() || undefined,
        weaknesses: weaknesses.trim() || undefined,
        finalComments: finalComments.trim(),
        questionEvaluations: review.questions
          .filter((question) => question.answerId)
          .map((question) => ({
            interviewAnswerId: question.answerId as string,
            ratingType: "CORRECT_INCORRECT",
            isCorrect: questionCorrectness[question.id] === "true",
            comments: comments[question.id] ?? "",
          })),
      });
      setSaved(true);
    } catch (cause: unknown) {
      setError(
        cause instanceof Error ? cause.message : "Unable to save evaluation.",
      );
    } finally {
      setSaving(false);
    }
  };

  const normalizedSearch = candidateSearch.trim().toLowerCase();
  const filteredInterviews = interviews.filter((interview) => {
    const matchesSearch = !normalizedSearch || [interview.candidateName, interview.jobTitle, interview.interviewReferenceNumber]
      .some((value) => value.toLowerCase().includes(normalizedSearch));
    const matchesStatus = statusFilter === "ALL" || interview.interviewStatus.toUpperCase() === statusFilter;
    const matchesType = typeFilter === "ALL" || interview.interviewType.toUpperCase() === typeFilter;
    return matchesSearch && matchesStatus && matchesType;
  });
  const candidatePageSize = 6;
  const candidatePageCount = Math.max(1, Math.ceil(filteredInterviews.length / candidatePageSize));
  const visibleInterviews = filteredInterviews.slice((candidatePage - 1) * candidatePageSize, candidatePage * candidatePageSize);

  return (
    <>
      <ScreenHeading
        eyebrow={candidateMode ? "Interview panel" : "Reviewer workspace"}
        title={candidateMode ? "My interviews" : "Evaluations"}
        description="Review submitted answers and save a scorecard against the immutable interview snapshot."
        action="Save evaluation"
        onAction={() =>
          void document
            .querySelector<HTMLFormElement>("#evaluation-form")
            ?.requestSubmit()
        }
      />
      <div className="evaluation-layout">
        <section className="panel candidate-answer">
          <div className="evaluation-inbox-header">
            <div>
              <p className="eyebrow">Review queue</p>
              <strong>
              {loading
                ? <BusyIndicator label="Loading interviews..." />
                : `${filteredInterviews.length} of ${interviews.length} interviews`}
              </strong>
            </div>
            <span className="live-indicator"><i /> Live data</span>
          </div>
          <div className="evaluation-search-panel">
            <label className="evaluation-search-field">
              <Search size={16} />
              <input
                value={candidateSearch}
                onChange={(event) => { setCandidateSearch(event.target.value); setCandidatePage(1); }}
                placeholder="Search candidate, role, or reference"
                aria-label="Search candidates, applied roles, or interview references"
              />
              {candidateSearch && (
                <button type="button" className="search-clear-button" onClick={() => { setCandidateSearch(""); setCandidatePage(1); }} aria-label="Clear search">
                  <X size={14} />
                </button>
              )}
            </label>
            <select className="evaluation-filter-select" value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setCandidatePage(1); }} aria-label="Filter by interview status">
              <option value="ALL">All statuses</option>
              {[...new Set(interviews.map((interview) => interview.interviewStatus.toUpperCase()))].map((status) => <option value={status} key={status}>{status.replace(/_/g, " ")}</option>)}
            </select>
            <select className="evaluation-filter-select" value={typeFilter} onChange={(event) => { setTypeFilter(event.target.value); setCandidatePage(1); }} aria-label="Filter by interview type">
              <option value="ALL">All types</option>
              {[...new Set(interviews.map((interview) => interview.interviewType.toUpperCase()))].map((type) => <option value={type} key={type}>{type.replace(/_/g, " ")}</option>)}
            </select>
          </div>
          <div className="evaluation-inbox-list candidate-grid">
            {visibleInterviews.map((interview) => {
            const reviewable = ["SUBMITTED", "EVALUATED"].includes(
              String(interview.interviewStatus).toUpperCase(),
            );
              return (
                <article
                  className={selectedId === interview.id ? "candidate-card selected" : "candidate-card"}
                  key={interview.id}
                >
                  <div className="candidate-card-copy">
                    <span className="candidate-avatar">{interview.candidateName.slice(0, 1).toUpperCase()}</span>
                    <div>
                      <strong>{interview.candidateName}</strong>
                      <small>{interview.jobTitle}</small>
                      {interview.evaluation && (
                        <small className="candidate-evaluation-result">
                          Result: {interview.evaluation.recommendation.replace(/_/g, " ")}
                          {interview.evaluation.overallRating != null && ` · ${interview.evaluation.overallRating}/5`}
                        </small>
                      )}
                    </div>
                  </div>
                  <div className="candidate-card-footer">
                    <span className={`candidate-status ${reviewable ? "ready" : "pending"}`}>
                      {interview.interviewStatus}
                    </span>
                    <button
                      className="candidate-review-button"
                      type="button"
                      disabled={!reviewable}
                      onClick={() => setSelectedId(interview.id)}
                    >
                      Review <ChevronRight size={14} />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
          {candidatePageCount > 1 && (
            <div className="candidate-pagination">
              <button type="button" className="pagination-button" onClick={() => setCandidatePage((page) => Math.max(1, page - 1))} disabled={candidatePage === 1} aria-label="Previous candidate page">
                <ChevronLeft size={14} /> Previous
              </button>
              <span>Page {candidatePage} of {candidatePageCount}</span>
              <button type="button" className="pagination-button" onClick={() => setCandidatePage((page) => Math.min(candidatePageCount, page + 1))} disabled={candidatePage === candidatePageCount} aria-label="Next candidate page">
                Next <ChevronRight size={14} />
              </button>
            </div>
          )}
          {review && (
            <div className="evaluation-view-tabs" role="tablist" aria-label="Evaluation detail views">
              <button
                type="button"
                className={activeEvaluationPanel === "answers" ? "evaluation-view-tab active" : "evaluation-view-tab"}
                onClick={() => setActiveEvaluationPanel("answers")}
                role="tab"
                aria-selected={activeEvaluationPanel === "answers"}
              >
                Review answers
              </button>
              <button
                type="button"
                className={activeEvaluationPanel === "scorecard" ? "evaluation-view-tab active" : "evaluation-view-tab"}
                onClick={() => setActiveEvaluationPanel("scorecard")}
                role="tab"
                aria-selected={activeEvaluationPanel === "scorecard"}
              >
                Scorecard
              </button>
            </div>
          )}
          {!loading && filteredInterviews.length === 0 && (
            <p className="empty-state">No interviews are available.</p>
          )}
          {!loading && interviews.length > 0 && !selectedId && (
            <p className="empty-state">
              Answers become available after the candidate submits the
              interview.
            </p>
          )}
          {review && activeEvaluationPanel === "answers" && (
            <div className="review-answer-list">
              {review.questions.map((question) => (
                <article className="question-block" key={question.id}>
                  <div className="question-block-heading">
                    <p className="eyebrow">
                      Question {String(question.displayOrder).padStart(2, "0")}
                    </p>
                    <span className="answer-type">{question.type}</span>
                  </div>
                  <h2>{question.prompt}</h2>
                  {question.answer ? (
                    <blockquote>{question.answer}</blockquote>
                  ) : question.selectedOptions.length ? (
                    <blockquote>
                      {question.selectedOptions.join(", ")}
                    </blockquote>
                  ) : (
                    <p className="muted-text">No answer submitted.</p>
                  )}
                  {question.videoResponse && (
                    <div className="video-review-response">
                      <div className="video-review-heading">
                        <strong>Video response</strong>
                        <span>{question.videoResponse.processingStatus}</span>
                      </div>
                      {videoUrls[question.id] ? (
                        <video className="candidate-video" controls preload="metadata" src={videoUrls[question.id]} aria-label={`Video response for question ${question.displayOrder}`} />
                      ) : (
                        <p className="muted-text"><BusyIndicator label="Loading video response..." /></p>
                      )}
                      <small className="video-review-meta">
                        {question.videoResponse.durationSeconds == null ? "Duration unavailable" : `${question.videoResponse.durationSeconds}s recorded`}
                      </small>
                      {question.videoResponse.transcript && <blockquote>{question.videoResponse.transcript}</blockquote>}
                    </div>
                  )}
                  {question.answerId && (
                    <div className="question-review-controls">
                      <fieldset className="question-result-fieldset" disabled={saved}>
                        <legend>Answer result</legend>
                        <div className="question-result-options">
                          <label className="question-result-option">
                            <input
                              type="radio"
                              name={`review-answer-${question.id}`}
                              value="true"
                              checked={questionCorrectness[question.id] === "true"}
                              onChange={(event) => setQuestionCorrectness((current) => ({ ...current, [question.id]: event.target.value }))}
                              required
                            />
                            <span><strong>Correct</strong><small>Answer meets expectations</small></span>
                          </label>
                          <label className="question-result-option">
                            <input
                              type="radio"
                              name={`review-answer-${question.id}`}
                              value="false"
                              checked={questionCorrectness[question.id] === "false"}
                              onChange={(event) => setQuestionCorrectness((current) => ({ ...current, [question.id]: event.target.value }))}
                            />
                            <span><strong>Not correct</strong><small>Answer needs improvement</small></span>
                          </label>
                        </div>
                      </fieldset>
                      <label className="field-label question-comment-field">
                        Reviewer comment
                        <textarea
                          className="form-input textarea"
                          value={comments[question.id] ?? ""}
                          onChange={(event) => setComments((current) => ({ ...current, [question.id]: event.target.value }))}
                          disabled={saved}
                          maxLength={2000}
                          placeholder="Add context for this answer..."
                        />
                      </label>
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
        <section className={`panel evaluation-form ${activeEvaluationPanel === "answers" ? "evaluation-form-below" : ""}`}>
          {error && <div className="error-message">{error}</div>}
          {reviewLoading ? (
            <p className="muted-text"><BusyIndicator label="Loading answers..." /></p>
          ) : review ? (
            <form
              id="evaluation-form"
              onSubmit={(event) => void saveEvaluation(event)}
            >
              <div className="scorecard-header">
                <div>
                  <p className="eyebrow">Scorecard</p>
                  <h2>{review.candidateName}</h2>
                  <p className="muted-text">{review.jobTitle}</p>
                </div>
                <span className="scorecard-lock">Reviewer only</span>
              </div>
              <div className="scorecard-section">
                <div className="section-label">Core ratings <span>1 to 5</span></div>
                <div className="form-grid">
                {[
                  ["Technical rating", technicalRating, setTechnicalRating],
                  ["Communication rating", communicationRating, setCommunicationRating],
                  ["Problem-solving rating", problemSolvingRating, setProblemSolvingRating],
                  ["Cultural-fit rating", culturalFitRating, setCulturalFitRating],
                  ["Overall rating", overallRating, setOverallRating],
                ].map(([label, value, setter]) => (
                  <div className="rating-field" key={label as string}>
                    <span className="rating-field-label">{label as string}</span>
                    <div className="rating-choice-group" role="radiogroup" aria-label={label as string}>
                      {[1, 2, 3, 4, 5].map((score) => (
                        <button
                          className={value === String(score) ? "rating-choice active" : "rating-choice"}
                          key={score}
                          type="button"
                          onClick={() => (setter as (next: string) => void)(String(score))}
                          disabled={saved}
                          aria-pressed={value === String(score)}
                          title={["Needs evidence", "Developing", "Meets expectations", "Strong", "Exceptional"][score - 1]}
                        >
                          {score}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
                </div>
              </div>
              <div className="scorecard-section">
                <div className="section-label">Decision</div>
                <div className="form-grid">
                <label className="field-label">
                  Recommendation
                  <select className="form-input" value={recommendation} onChange={(event) => setRecommendation(event.target.value)} disabled={saved}>
                    <option value="STRONG_HIRE">Strong hire</option>
                    <option value="HIRE">Hire</option>
                    <option value="ON_HOLD">On hold</option>
                    <option value="NO_HIRE">No hire</option>
                    <option value="STRONG_NO_HIRE">Strong no hire</option>
                  </select>
                </label>
                <label className="check-label">
                  <input type="checkbox" checked={recommendFurtherInterview} onChange={(event) => setRecommendFurtherInterview(event.target.checked)} disabled={saved} />
                  Recommend further interview
                </label>
                </div>
              </div>
              <div className="scorecard-section">
                <div className="section-label">Written assessment</div>
                <label className="field-label">
                Strengths
                <textarea className="form-input textarea" value={strengths} onChange={(event) => setStrengths(event.target.value)} disabled={saved} maxLength={2000} />
                </label>
                <label className="field-label">
                Weaknesses
                <textarea className="form-input textarea" value={weaknesses} onChange={(event) => setWeaknesses(event.target.value)} disabled={saved} maxLength={2000} />
                </label>
              </div>
              <label className="field-label">
                Final comments
                <textarea
                  className="form-input textarea"
                  value={finalComments}
                  onChange={(event) => setFinalComments(event.target.value)}
                  disabled={saved}
                  required
                  minLength={1}
                  maxLength={5000}
                />
              </label>
              {saved && (
                <div className="success-message">
                  <CheckCircle2 size={16} /> Evaluation saved.
                </div>
              )}
              <button
                className="primary-button"
                type="submit"
                disabled={saving || saved}
              >
                {saving ? "Saving..." : "Save evaluation"}
              </button>
            </form>
          ) : (
            <p className="muted-text">
              Select a submitted interview to review.
            </p>
          )}
        </section>
      </div>
    </>
  );
}

function LegacyEvaluationScreen({
  candidateMode = false,
}: {
  candidateMode?: boolean;
}) {
  const [rating, setRating] = useState("4");
  const [submitted, setSubmitted] = useState(false);
  return (
    <>
      <ScreenHeading
        eyebrow={candidateMode ? "Interview panel" : "Reviewer workspace"}
        title={candidateMode ? "My interviews" : "Evaluations"}
        description={
          candidateMode
            ? "Open your assigned interviews and complete scorecards."
            : "Score each response against the immutable question snapshot."
        }
        action={candidateMode ? "Open next interview" : "Save evaluation"}
      />
      <div className="evaluation-layout">
        <section className="panel candidate-answer">
          <div className="answer-heading">
            <span className="activity-avatar blue">SR</span>
            <div>
              <strong>Sam Rivera</strong>
              <span>Platform Engineer · Interview completed</span>
            </div>
            <span className="status-pill green">Submitted</span>
          </div>
          <div className="question-block">
            <p className="eyebrow">Question 02 · Descriptive</p>
            <h2>
              Tell us about a tradeoff you made while improving system
              reliability.
            </h2>
            <blockquote>
              “I chose a staged rollout with clear rollback signals so the team
              could measure impact without risking the full customer base.”
            </blockquote>
          </div>
        </section>
        <section className="panel evaluation-form">
          <p className="eyebrow">Reviewer-only scorecard</p>
          <h2>Rate this response</h2>
          <label className="field-label">
            Rating
            <select
              className="form-input"
              value={rating}
              onChange={(event) => setRating(event.target.value)}
              disabled={submitted}
            >
              <option value="1">1 · Needs evidence</option>
              <option value="2">2 · Developing</option>
              <option value="3">3 · Meets expectations</option>
              <option value="4">4 · Strong</option>
              <option value="5">5 · Exceptional</option>
            </select>
          </label>
          <label className="field-label">
            Comments
            <textarea
              className="form-input textarea"
              defaultValue="Clear ownership and a thoughtful risk-management approach."
              disabled={submitted}
            />
          </label>
          <label className="salary-check">
            <input type="checkbox" defaultChecked disabled={submitted} /> I have
            salary access for this job
          </label>
          <label className="field-label">
            Expected salary
            <span className="input-prefix">
              $
              <input
                className="form-input"
                defaultValue="125,000"
                disabled={submitted}
              />
            </span>
          </label>
          <button
            className="primary-button"
            onClick={() => setSubmitted(true)}
            disabled={submitted}
          >
            {submitted ? (
              <>
                <CheckCircle2 size={16} /> Submitted and locked
              </>
            ) : (
              <>
                <Save size={16} /> Submit evaluation
              </>
            )}
          </button>
        </section>
      </div>
    </>
  );
}

import {
  Check,
  CheckCircle2,
  ChevronRight,
  Clock3,
  ListChecks,
  LockKeyhole,
  Save,
  Timer,
  Video,
} from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  openCandidateInterview,
  saveCandidateAnswer,
  submitCandidateInterview,
  uploadCandidateVideo,
} from "../../app/api";
import { BusyIndicator, ScreenHeading } from "../shared/ScreenPrimitives";

type InterviewQuestion = {
  id: string;
  prompt: string;
  type:
    | "Descriptive response"
    | "Single choice"
    | "Multiple choice"
    | "Video response";
  timer: number | null;
  options: Array<{ label: string; text: string }>;
  maxAnswerCharacters: number | null;
};

type CandidateAnswer = string | string[];

function hasAnswer(answer: CandidateAnswer | undefined) {
  return Array.isArray(answer) ? answer.length > 0 : Boolean(answer?.trim());
}

const INTERVIEW_TERMS = `Interview terms and conditions

1. Consent and eligibility: I confirm that I am the invited candidate and consent to completing this assessment for the stated hiring process.
2. Accuracy: I will provide truthful, original answers and will not impersonate another person or submit another person's work.
3. Recording: Where video or audio is requested, I consent to the recording being captured and reviewed by the hiring team for recruitment purposes.
4. Privacy: My answers, recordings, technical information, and submission history may be processed by the employer and its service providers to administer and evaluate this interview.
5. Confidentiality: I will not copy, share, publish, or reproduce interview questions or materials.
6. Technical requirements: I am responsible for a supported browser, stable internet connection, and required camera or microphone permissions. I understand that refreshing or leaving the page may affect progress.
7. Timing and finality: Timed answers lock when their timer expires. Once I submit the interview, I cannot change my answers unless the hiring team reopens the attempt.
8. Accessibility: I may contact the hiring team before starting to request a reasonable accommodation or report a technical issue.
9. Review and retention: The hiring team may review and retain this submission according to its recruitment and privacy policies. I may contact the hiring team with questions about my data or this assessment.

Select OK only if you have read and agree to these terms.`;

export function CandidateInterviewScreen() {
  const [candidateQuestions, setCandidateQuestions] = useState<
    InterviewQuestion[]
  >([]);
  const [interviewTitle, setInterviewTitle] = useState("Your interview");
  const [companyName, setCompanyName] = useState("Your company");
  const [instructions, setInstructions] = useState("");
  const [allowResume, setAllowResume] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [interviewToken, setInterviewToken] = useState("");
  const [tokenInput, setTokenInput] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [started, setStarted] = useState(false);
  const [refreshAcknowledged, setRefreshAcknowledged] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [remainingByQuestion, setRemainingByQuestion] = useState<
    Record<number, number | null>
  >({});
  const [answers, setAnswers] = useState<Record<number, CandidateAnswer>>({});
  const question = candidateQuestions[currentIndex];
  const remaining =
    remainingByQuestion[currentIndex] ?? question?.timer ?? null;
  const currentAnswer = answers[currentIndex];
  const answered = hasAnswer(currentAnswer);
  const locked = started && question?.timer !== null && remaining === 0;
  const token = new URLSearchParams(window.location.search).get("token") ?? "";

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError("");
    setSubmitError("");
    setSubmitted(false);
    setStarted(false);
    setRefreshAcknowledged(false);
    setCurrentIndex(0);
    setRemainingByQuestion({});
    setAnswers({});
    setCandidateQuestions([]);
    if (!token) {
      setLoadError("A valid interview link is required.");
      setLoading(false);
      setInterviewToken("");
      return;
    }
    setInterviewToken(token);
    openCandidateInterview(token)
      .then((data) => {
        if (!active) return;
        setCompanyName(data.session.companyName);
        setInterviewTitle(data.session.jobTitle);
        setInstructions(data.session.instructions ?? "");
        setAllowResume(data.session.allowResume);
        setCurrentIndex(data.session.currentQuestionIndex ?? 0);
        setStarted(data.session.status === "IN_PROGRESS" && data.session.allowResume);
        setCandidateQuestions(
          data.questions.map((item) => ({
            id: item.id,
            prompt: item.questionText,
            type:
              item.questionType === "VIDEO_RECORDING"
                ? "Video response"
                : item.questionType === "DESCRIPTIVE"
                  ? "Descriptive response"
                  : item.questionType === "MULTIPLE_CHOICE"
                    ? "Multiple choice"
                    : "Single choice",
            timer: item.timerSeconds,
            options: item.options.map((option) => ({
              label: option.label,
              text: option.text,
            })),
            maxAnswerCharacters: item.maxAnswerCharacters,
          })),
        );
        setAnswers(
          Object.fromEntries(
            data.questions.map((item, index) => [
              index,
              item.questionType === "MULTIPLE_CHOICE"
                ? item.answer.selectedOptionLabels
                : item.answer.descriptiveAnswer ??
                  item.answer.selectedOptionLabels[0] ??
                  "",
            ]),
          ),
        );
      })
      .catch((cause: unknown) => {
        if (!active) return;
        setLoadError(
          cause instanceof Error
            ? cause.message
            : "Unable to load this interview.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  useEffect(() => {
    if (
      !started ||
      !question ||
      question.timer === null ||
      remaining === null ||
      remaining <= 0
    )
      return;
    const interval = window.setInterval(
      () =>
        setRemainingByQuestion((current) => ({
          ...current,
          [currentIndex]:
            current[currentIndex] === null
              ? null
              : Math.max(0, (current[currentIndex] ?? 0) - 1),
        })),
      1000,
    );
    return () => window.clearInterval(interval);
  }, [started, currentIndex, question, remaining]);

  const startInterview = () => {
    if (!refreshAcknowledged || !question || !window.confirm(INTERVIEW_TERMS))
      return;
    setStarted(true);
    setRemainingByQuestion({ 0: question.timer });
  };
  const openQuestion = (index: number) => {
    setCurrentIndex(index);
    setRemainingByQuestion((current) =>
      index in current
        ? current
        : { ...current, [index]: candidateQuestions[index].timer },
    );
  };
  const updateAnswer = (value: CandidateAnswer) => {
    setAnswers((current) => ({ ...current, [currentIndex]: value }));
    if (question && interviewToken) {
      const selectedOptions = Array.isArray(value)
        ? value
        : question.type === "Single choice"
          ? [value]
          : [];
      void saveCandidateAnswer(
        interviewToken,
        question.id,
        selectedOptions.length ? "" : String(value),
        selectedOptions,
      ).catch((cause: unknown) =>
        setSubmitError(
          cause instanceof Error ? cause.message : "Unable to save answer.",
        ),
      );
    }
  };
  const saveVideoAnswer = async (blob: Blob, durationSeconds: number) => {
    if (!interviewToken || !question) throw new Error("Interview session is not ready.");
    await uploadCandidateVideo(interviewToken, question.id, blob, durationSeconds);
    setAnswers((current) => ({ ...current, [currentIndex]: "Video response recorded" }));
  };
  const finishInterview = async () => {
    if (!interviewToken) return;
    try {
      setSubmitError("");
      await submitCandidateInterview(interviewToken);
      setSubmitted(true);
    } catch (cause: unknown) {
      setSubmitError(
        cause instanceof Error ? cause.message : "Unable to submit interview.",
      );
    }
  };

  const submitTokenLogin = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const enteredToken = tokenInput.trim();
    if (!enteredToken) return;
    const interviewUrl = new URL(window.location.href);
    interviewUrl.searchParams.set("token", enteredToken);
    window.location.assign(interviewUrl.toString());
  };

  if (loading)
    return (
      <div className="candidate-session">
        <p className="muted-text"><BusyIndicator label="Loading your interview..." /></p>
      </div>
    );
  if (!token)
    return (
      <div className="auth-shell">
        <form className="auth-card login-card" onSubmit={submitTokenLogin}>
          <div className="brand auth-brand"><span className="brand-mark">H</span><span>HireFlow</span></div>
          <div className="auth-icon"><LockKeyhole size={22} /></div>
          <p className="eyebrow">Secure interview access</p>
          <h1>Enter your interview token</h1>
          <p className="auth-copy">Paste the secure token from your interview invitation to continue.</p>
          <label className="field-label">Interview token<input className="form-input" value={tokenInput} onChange={(event) => setTokenInput(event.target.value)} placeholder="Paste token" autoComplete="off" autoFocus /></label>
          <button className="primary-button full-button" type="submit" disabled={!tokenInput.trim()}>Continue</button>
          <p className="security-note"><LockKeyhole size={14} /> Your token is used only to open this interview.</p>
        </form>
      </div>
    );
  if (loadError || !question)
    return (
      <div className="candidate-session">
        <div className="error-message">
          {loadError || "No interview questions are available."}
        </div>
      </div>
    );
  if (submitted)
    return (
      <div className="candidate-session">
        <section className="panel interview-confirmation">
          <CheckCircle2 size={26} />
          <h1>Interview submitted</h1>
          <p>Your answers were submitted successfully.</p>
        </section>
      </div>
    );

  if (!started)
    return (
      <div className="candidate-session">
        <div className="session-top">
          <div>
            <p className="eyebrow">
              {companyName} · {interviewTitle}
            </p>
            <h1>Your interview</h1>
          </div>
          <span className="status-pill blue">Ready to start</span>
        </div>
        <section className="panel interview-confirmation">
          <div className="confirmation-icon">
            <Video size={25} />
          </div>
          <p className="eyebrow">Before you begin</p>
          <h2>Set aside time for your interview.</h2>
          <p>
            You will answer {candidateQuestions.length} questions in order. Some
            questions have a visible timer; untimed questions remain open until
            you move forward.
          </p>
          {instructions && <div className="interview-instructions"><p className="eyebrow">Instructions from the hiring team</p><p>{instructions}</p></div>}
          <div className="confirmation-details">
            <span>
              <ListChecks size={16} /> {candidateQuestions.length} questions
            </span>
            <span>
              <Clock3 size={16} /> Timed questions are locked at zero
            </span>
            <span>
              <Save size={16} /> Answers save as you go
            </span>
            <span>{allowResume ? "You may resume this interview" : "Complete this interview in one session"}</span>
          </div>
          <label className="refresh-check">
            <input
              type="checkbox"
              checked={refreshAcknowledged}
              onChange={(event) => setRefreshAcknowledged(event.target.checked)}
            />{" "}
            Do not refresh this page during the interview; refreshing may lose
            your progress.
          </label>
          <button
            className="primary-button"
            onClick={startInterview}
            disabled={!refreshAcknowledged}
          >
            Start interview <ChevronRight size={16} />
          </button>
        </section>
        <p className="candidate-safe">
          <LockKeyhole size={14} /> Your answers are private and only shared
          with the hiring team after submission.
        </p>
      </div>
    );

  return (
    <div className="candidate-session">
      <div className="session-top">
        <div>
          <p className="eyebrow">
            {companyName} · {interviewTitle}
          </p>
          <h1>Your interview</h1>
        </div>
        {question.timer !== null && (
          <div className={locked ? "session-timer expired" : "session-timer"}>
            <Timer size={17} />
            <strong>
              {Math.floor((remaining ?? 0) / 60)}:
              {String((remaining ?? 0) % 60).padStart(2, "0")}
            </strong>
            <span>{locked ? "time expired" : "remaining"}</span>
          </div>
        )}
      </div>
      <div className="session-progress">
        <span>
          Question {currentIndex + 1} of {candidateQuestions.length}
        </span>
        <span>
          {locked
            ? "Answer locked"
            : answered
              ? "Answer saved"
              : "Not answered"}
        </span>
        <span>
          <i
            style={{
              width: `${((currentIndex + 1) / candidateQuestions.length) * 100}%`,
            }}
          />
        </span>
      </div>
      <div className="question-navigation" aria-label="Question navigation">
        {candidateQuestions.map((item, index) => (
          <button
            key={item.id}
            className={
              index === currentIndex
                ? "question-marker current"
                : hasAnswer(answers[index])
                  ? "question-marker answered"
                  : "question-marker"
            }
            onClick={() => openQuestion(index)}
            aria-label={`Question ${index + 1}${hasAnswer(answers[index]) ? ", answered" : ", unanswered"}`}
          >
            <span>{index + 1}</span>
            {hasAnswer(answers[index]) && <Check size={13} />}
          </button>
        ))}
      </div>
      <section
        className={
          locked
            ? "panel session-question question-locked"
            : "panel session-question"
        }
      >
        <p className="eyebrow">
          Question {String(currentIndex + 1).padStart(2, "0")} · {question.type}
        </p>
        <h2>{question.prompt}</h2>
        {question.type === "Video response" ? (
          <VideoResponseRecorder
            disabled={locked}
            value={
              typeof answers[currentIndex] === "string"
                ? answers[currentIndex]
                : ""
            }
            onRecorded={saveVideoAnswer}
          />
        ) : question.type === "Single choice" ? (
          <div className="candidate-options">
            {question.options.map((option) => (
              <label className="candidate-option" key={option.label}>
                <input
                  type="radio"
                  name="candidate-answer"
                  checked={currentAnswer === option.label}
                  onChange={() => updateAnswer(option.label)}
                  disabled={locked}
                />
                <span>{option.text}</span>
              </label>
            ))}
          </div>
        ) : question.type === "Multiple choice" ? (
          <div className="candidate-options">
            {question.options.map((option) => {
              const selectedOptions = Array.isArray(currentAnswer)
                ? currentAnswer
                : [];
              return (
                <label className="candidate-option" key={option.label}>
                  <input
                    type="checkbox"
                    checked={selectedOptions.includes(option.label)}
                    onChange={() =>
                      updateAnswer(
                        selectedOptions.includes(option.label)
                          ? selectedOptions.filter((selected) => selected !== option.label)
                          : [...selectedOptions, option.label],
                      )
                    }
                    disabled={locked}
                  />
                  <span>{option.text}</span>
                </label>
              );
            })}
          </div>
        ) : (
          <textarea
            className="form-input session-answer"
            value={typeof currentAnswer === "string" ? currentAnswer : ""}
            onChange={(event) => updateAnswer(event.target.value)}
            placeholder="Write your response here..."
            maxLength={question.maxAnswerCharacters ?? undefined}
            disabled={locked}
          />
        )}
        {locked && (
          <div className="timeout-message">
            <Clock3 size={17} /> Time expired. This answer is now locked and
            cannot be changed.
          </div>
        )}
        {submitError && <div className="error-message">{submitError}</div>}
        <div className="session-actions">
          <button
            className="secondary-button"
            disabled={currentIndex === 0}
            onClick={() => openQuestion(Math.max(0, currentIndex - 1))}
          >
            Previous
          </button>
          <button
            className="primary-button"
            onClick={() =>
              currentIndex < candidateQuestions.length - 1
                ? openQuestion(currentIndex + 1)
                : void finishInterview()
            }
          >
            {currentIndex === candidateQuestions.length - 1
              ? "Submit interview"
              : "Next question"}{" "}
            <ChevronRight size={16} />
          </button>
        </div>
      </section>
      <p className="candidate-safe">
        <LockKeyhole size={14} /> Your answers are private and only shared with
        the hiring team after submission.
      </p>
    </div>
  );
}

function VideoResponseRecorder({
  disabled,
  value,
  onRecorded,
}: {
  disabled: boolean;
  value: string;
  onRecorded: (blob: Blob, durationSeconds: number) => Promise<void>;
}) {
  const [recording, setRecording] = useState(false);
  const [previewUrl, setPreviewUrl] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const liveVideoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    if (recording && liveVideoRef.current && streamRef.current)
      liveVideoRef.current.srcObject = streamRef.current;
  }, [recording]);

  useEffect(
    () => () => {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    },
    [previewUrl],
  );

  const stopTracks = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  };
  const startRecording = async () => {
    if (
      disabled ||
      !navigator.mediaDevices?.getUserMedia ||
      !window.MediaRecorder
    ) {
      setError("Video recording is not supported in this browser.");
      return;
    }
    try {
      setError("");
      const stream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: true,
      });
      streamRef.current = stream;
      const chunks: Blob[] = [];
      const startedAt = Date.now();
      const recorder = new MediaRecorder(stream);
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunks.push(event.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunks, { type: "video/webm" });
        const url = URL.createObjectURL(blob);
        setPreviewUrl(url);
        stopTracks();
        setSaving(true);
        void onRecorded(blob, Math.max(1, Math.round((Date.now() - startedAt) / 1000)))
          .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Unable to save video response."))
          .finally(() => setSaving(false));
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setError("Camera and microphone access is required to record an answer.");
      stopTracks();
    }
  };
  const stopRecording = () => {
    recorderRef.current?.stop();
    recorderRef.current = null;
    setRecording(false);
  };

  return (
    <div className="video-recorder">
      {recording ? (
        <video
          className="video-preview live"
          ref={liveVideoRef}
          autoPlay
          muted
          playsInline
        />
      ) : previewUrl ? (
        <video
          className="video-preview"
          src={previewUrl}
          controls
          preload="metadata"
          playsInline
        />
      ) : (
        <div className="video-placeholder">
          <Video size={28} />
          <span>Your recorded response will appear here.</span>
        </div>
      )}
      <div className="video-recorder-actions">
        {recording ? (
          <button
            className="secondary-button recording-button"
            onClick={stopRecording}
          >
            <span /> Stop recording
          </button>
        ) : (
          <button
            className="primary-button"
            onClick={startRecording}
            disabled={disabled || saving}
          >
            <Video size={16} />{" "}
            {saving ? "Saving video..." : previewUrl ? "Record again" : "Start recording"}
          </button>
        )}
        {value && !recording && !saving && (
          <span className="saved-note">
            <CheckCircle2 size={15} /> Video response saved
          </span>
        )}
      </div>
      {error && (
        <div className="recording-error">
          <LockKeyhole size={15} /> {error}
        </div>
      )}
    </div>
  );
}

export function CandidateProfileScreen() {
  return (
    <>
      <ScreenHeading
        eyebrow="Candidate account"
        title="My profile"
        description="Keep your contact details current for the recruiting team."
        action="Save profile"
      />
      <section className="panel form-panel profile-form">
        <div className="form-grid">
          <label className="field-label">
            Full name
            <input className="form-input" defaultValue="Sam Rivera" />
          </label>
          <label className="field-label">
            Email
            <input className="form-input" defaultValue="sam@example.com" />
          </label>
          <label className="field-label">
            Phone
            <input className="form-input" defaultValue="+1 212 555 0198" />
          </label>
          <label className="field-label">
            Location
            <input className="form-input" defaultValue="New York, NY" />
          </label>
        </div>
        <label className="field-label">
          Professional summary
          <textarea
            className="form-input textarea"
            defaultValue="Platform engineer focused on reliable systems and thoughtful developer experience."
          />
        </label>
        <button className="primary-button">
          <Save size={16} /> Save changes
        </button>
      </section>
    </>
  );
}

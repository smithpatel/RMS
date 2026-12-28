import {
  CheckCircle2,
  Eye,
  FilePenLine,
  History,
  LoaderCircle,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Plus,
  Save,
  Search,
  Send,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  addQuestionToVersion,
  createQuestion,
  createQuestionSet,
  createQuestionSetVersion,
  fetchQuestionBank,
  fetchQuestionDetail,
  fetchQuestionSetRows,
  fetchQuestionSetVersion,
  fetchQuestionSetVersions,
  publishQuestionSetVersion,
  removeQuestionFromVersion,
  updateQuestionInVersion,
  updateQuestion,
  updateQuestionSet,
  updateQuestionSetVersion,
  type QuestionBankSummary,
  type QuestionBankDetail,
  type QuestionSetSummary,
  type QuestionSetVersion,
  type QuestionSetVersionSummary,
  type QuestionTypeCode,
} from "../../app/api";
import { BusyIndicator, ScreenHeading } from "../shared/ScreenPrimitives";
import "./QuestionSetScreen.css";
import "./QuestionSetEditing.css";
import "./QuestionSetLibrary.css";

const QUESTION_TYPES: Array<{ code: QuestionTypeCode; label: string }> = [
  { code: "SINGLE_CHOICE", label: "Single choice" },
  { code: "MULTIPLE_CHOICE", label: "Multiple choice" },
  { code: "DESCRIPTIVE", label: "Written response" },
  { code: "VIDEO_RECORDING", label: "Video response" },
];

const OPTION_LABELS = ["A", "B", "C", "D"];

function displayStatus(status: string): string {
  return status
    .toLowerCase()
    .replace(/_/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 1) return "Enter a timer value";
  const wholeSeconds = Math.floor(seconds);
  const minutes = Math.floor(wholeSeconds / 60);
  const remainder = wholeSeconds % 60;
  const minuteLabel = `${minutes} min${minutes === 1 ? "" : "s"}`;
  const secondLabel = `${remainder} sec${remainder === 1 ? "" : "s"}`;
  return minutes > 0 ? `${minuteLabel} ${secondLabel}` : secondLabel;
}

export function QuestionSetsScreen() {
  const [sets, setSets] = useState<QuestionSetSummary[]>([]);
  const [selectedSetId, setSelectedSetId] = useState("");
  const [version, setVersion] = useState<QuestionSetVersion | null>(null);
  const [versions, setVersions] = useState<QuestionSetVersionSummary[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [selectedVersionId, setSelectedVersionId] = useState("");
  const [reviewMode, setReviewMode] = useState(false);
  const [listLoading, setListLoading] = useState(true);
  const [versionLoading, setVersionLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [reloadToken, setReloadToken] = useState(0);
  const [libraryExpanded, setLibraryExpanded] = useState(false);
  const [showSetForm, setShowSetForm] = useState(false);
  const [setName, setSetName] = useState("");
  const [setDescription, setSetDescription] = useState("");
  const [creatingSet, setCreatingSet] = useState(false);
  const [editingSet, setEditingSet] = useState(false);
  const [editingSetName, setEditingSetName] = useState("");
  const [editingSetDescription, setEditingSetDescription] = useState("");
  const [savingSet, setSavingSet] = useState(false);
  const [bankSearch, setBankSearch] = useState("");
  const [bankRows, setBankRows] = useState<QuestionBankSummary[]>([]);
  const [bankLoading, setBankLoading] = useState(true);
  const [bankReloadToken, setBankReloadToken] = useState(0);
  const [showQuestionForm, setShowQuestionForm] = useState(true);
  const [editingBankQuestion, setEditingBankQuestion] = useState<QuestionBankDetail | null>(null);
  const [editingVersionQuestionTarget, setEditingVersionQuestionTarget] = useState<QuestionSetVersion["questions"][number] | null>(null);
  const [loadingBankQuestionId, setLoadingBankQuestionId] = useState("");
  const [questionCode, setQuestionCode] = useState("");
  const [questionText, setQuestionText] = useState("");
  const [questionType, setQuestionType] =
    useState<QuestionTypeCode>("DESCRIPTIVE");
  const [questionTimer, setQuestionTimer] = useState("120");
  const [questionScore, setQuestionScore] = useState("5");
  const [questionDifficulty, setQuestionDifficulty] = useState<"EASY" | "MEDIUM" | "HARD" | "EXPERT">("MEDIUM");
  const [options, setOptions] = useState(["", "", "", ""]);
  const [optionLabels, setOptionLabels] = useState(OPTION_LABELS);
  const [correctOptions, setCorrectOptions] = useState<string[]>([]);
  const [creatingQuestion, setCreatingQuestion] = useState(false);
  const [addingQuestionId, setAddingQuestionId] = useState("");
  const [sectionName, setSectionName] = useState("");
  const [publishing, setPublishing] = useState(false);
  const [savingVersionSettings, setSavingVersionSettings] = useState(false);
  const [versionSettings, setVersionSettings] = useState({ timeLimitMinutes: "", passingScore: "", navigationMode: "ONE_AT_A_TIME" as QuestionSetVersion["navigationMode"], shuffleQuestions: false, shuffleOptions: true, allowResume: true, instructions: "" });
  const [editingVersionQuestionId, setEditingVersionQuestionId] = useState("");
  const [versionQuestionDraft, setVersionQuestionDraft] = useState({ points: "5", displayOrder: "1", timerSecondsOverride: "", sectionName: "", isMandatory: true });
  const [savingVersionQuestion, setSavingVersionQuestion] = useState(false);
  const [removingVersionQuestionId, setRemovingVersionQuestionId] = useState("");
  const selectedSet = sets.find((set) => set.id === selectedSetId) ?? null;
  const versionId = selectedVersionId || selectedSet?.draftVersionId || selectedSet?.currentVersionId || null;
  const activeQuestionIds = useMemo(
    () =>
      new Set(version?.questions.map((question) => question.questionId) ?? []),
    [version],
  );
  const visibleBankRows = useMemo(
    () =>
      bankRows.filter(
        (question) => question.isActive && !activeQuestionIds.has(question.id),
      ),
    [activeQuestionIds, bankRows],
  );
  const isChoiceQuestion =
    questionType === "SINGLE_CHOICE" || questionType === "MULTIPLE_CHOICE";

  useEffect(() => {
    const controller = new AbortController();
    setListLoading(true);
    setError("");
    fetchQuestionSetRows(controller.signal)
      .then(({ rows }) => {
        setSets(rows);
        setSelectedSetId((current) =>
          rows.some((set) => set.id === current)
            ? current
            : (rows[0]?.id ?? ""),
        );
      })
      .catch((cause: unknown) => {
        if (cause instanceof DOMException && cause.name === "AbortError")
          return;
        setError(
          cause instanceof Error
            ? cause.message
            : "Unable to load question sets.",
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setListLoading(false);
      });
    return () => controller.abort();
  }, [reloadToken]);

  useEffect(() => {
    const controller = new AbortController();
    if (!versionId) {
      setVersion(null);
      setVersionLoading(false);
      return () => controller.abort();
    }
    setVersion(null);
    setVersionLoading(true);
    fetchQuestionSetVersion(versionId, controller.signal)
      .then(setVersion)
      .catch((cause: unknown) => {
        if (cause instanceof DOMException && cause.name === "AbortError")
          return;
        setError(
          cause instanceof Error
            ? cause.message
            : "Unable to load this question-set version.",
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setVersionLoading(false);
      });
    return () => controller.abort();
  }, [versionId]);

  useEffect(() => {
    if (!selectedSetId) {
      setVersions([]);
      return;
    }
    const controller = new AbortController();
    setHistoryLoading(true);
    fetchQuestionSetVersions(selectedSetId, controller.signal)
      .then(setVersions)
      .catch((cause: unknown) => {
        if (cause instanceof DOMException && cause.name === "AbortError") return;
        setError(cause instanceof Error ? cause.message : "Unable to load version history.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setHistoryLoading(false);
      });
    return () => controller.abort();
  }, [selectedSetId, reloadToken]);

  useEffect(() => {
    if (!version) return;
    setVersionSettings({
      timeLimitMinutes: version.timeLimitMinutes === null ? "" : String(version.timeLimitMinutes),
      passingScore: version.passingScore === null ? "" : String(version.passingScore),
      navigationMode: version.navigationMode,
      shuffleQuestions: version.shuffleQuestions,
      shuffleOptions: version.shuffleOptions,
      allowResume: version.allowResume,
      instructions: version.instructions ?? "",
    });
  }, [version?.id]);

  useEffect(() => {
    const controller = new AbortController();
    setBankLoading(true);
    fetchQuestionBank(bankSearch, controller.signal)
      .then(setBankRows)
      .catch((cause: unknown) => {
        if (cause instanceof DOMException && cause.name === "AbortError")
          return;
        setError(
          cause instanceof Error
            ? cause.message
            : "Unable to load the question bank.",
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setBankLoading(false);
      });
    return () => controller.abort();
  }, [bankSearch, bankReloadToken]);

  const createSet = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setCreatingSet(true);
    setError("");
    setNotice("");
    try {
      const created = await createQuestionSet({
        name: setName.trim(),
        ...(setDescription.trim()
          ? { description: setDescription.trim() }
          : {}),
      });
      setSets((current) => [created, ...current]);
      setSelectedSetId(created.id);
      setSelectedVersionId("");
      setSetName("");
      setSetDescription("");
      setShowSetForm(false);
      setNotice("Draft set created. Add questions before publishing.");
    } catch (cause: unknown) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to create question set.",
      );
    } finally {
      setCreatingSet(false);
    }
  };

  const beginEditSet = () => {
    if (!selectedSet) return;
    setEditingSetName(selectedSet.name);
    setEditingSetDescription(selectedSet.description ?? "");
    setEditingSet(true);
    setError("");
  };

  const saveSet = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedSet) return;
    setSavingSet(true);
    setError("");
    setNotice("");
    try {
      const updated = await updateQuestionSet(selectedSet.id, {
        name: editingSetName.trim(),
        description: editingSetDescription.trim(),
        version: selectedSet.version,
      });
      setSets((current) => current.map((set) => set.id === updated.id ? updated : set));
      setEditingSet(false);
      setNotice("Question set details updated.");
      setReloadToken((token) => token + 1);
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : "Unable to update question set.");
    } finally {
      setSavingSet(false);
    }
  };

  const startNewVersion = async () => {
    if (!selectedSet) return;
    setError("");
    setNotice("");
    setVersionLoading(true);
    try {
      const draft = await createQuestionSetVersion(selectedSet.id);
      setVersion(draft);
      setReloadToken((token) => token + 1);
      setNotice(`Draft version ${draft.versionNumber} created.`);
    } catch (cause: unknown) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to create a draft version.",
      );
    } finally {
      setVersionLoading(false);
    }
  };

  const addQuestion = async (question: QuestionBankSummary) => {
    if (!version?.isEditable) return;
    setError("");
    setNotice("");
    setAddingQuestionId(question.id);
    try {
      const updated = await addQuestionToVersion(version.id, {
        questionId: question.id,
        displayOrder: version.questions.length + 1,
        isMandatory: true,
        ...(sectionName.trim() ? { sectionName: sectionName.trim() } : {}),
      });
      setVersion(updated);
      setNotice("Question added to the draft.");
    } catch (cause: unknown) {
      setError(
        cause instanceof Error ? cause.message : "Unable to add this question.",
      );
    } finally {
      setAddingQuestionId("");
    }
  };

  const openQuestionEditor = async (question: QuestionBankSummary) => {
    if (question.usedInSetCount > 0) return;
    setLoadingBankQuestionId(question.id);
    setError("");
    setNotice("");
    try {
      const detail = await fetchQuestionDetail(question.id);
      const sortedOptions = [...detail.options].sort((a, b) => a.displayOrder - b.displayOrder);
      setEditingBankQuestion(detail);
      setQuestionCode(detail.questionCode);
      setQuestionText(detail.questionText);
      setQuestionType(detail.questionType);
      setQuestionTimer(String(detail.timerSeconds ?? detail.maxVideoSeconds ?? 120));
      setQuestionScore(String(detail.maxScore));
      setQuestionDifficulty(detail.difficultyLevel);
      setOptionLabels(sortedOptions.length > 0 ? sortedOptions.map((option) => option.optionLabel) : OPTION_LABELS);
      setOptions(sortedOptions.length > 0 ? sortedOptions.map((option) => option.optionText) : ["", "", "", ""]);
      setCorrectOptions(detail.correctOptionLabels);
      setShowQuestionForm(true);
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : "Unable to load question for editing.");
    } finally {
      setLoadingBankQuestionId("");
    }
  };

  const openVersionQuestionEditor = async (question: QuestionSetVersion["questions"][number]) => {
    setLoadingBankQuestionId(question.questionId);
    setError("");
    setNotice("");
    try {
      const detail = await fetchQuestionDetail(question.questionId);
      const sortedOptions = [...detail.options].sort((a, b) => a.displayOrder - b.displayOrder);
      setEditingBankQuestion(detail);
      setEditingVersionQuestionTarget(question);
      setQuestionCode(`${detail.questionCode.slice(0, 40)}_V${detail.questionVersion + 1}`);
      setQuestionText(detail.questionText);
      setQuestionType(detail.questionType);
      setQuestionTimer(String(detail.timerSeconds ?? detail.maxVideoSeconds ?? 120));
      setQuestionScore(String(detail.maxScore));
      setQuestionDifficulty(detail.difficultyLevel);
      setOptionLabels(sortedOptions.length > 0 ? sortedOptions.map((option) => option.optionLabel) : OPTION_LABELS);
      setOptions(sortedOptions.length > 0 ? sortedOptions.map((option) => option.optionText) : ["", "", "", ""]);
      setCorrectOptions(detail.correctOptionLabels);
      setShowQuestionForm(true);
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : "Unable to load question for editing.");
    } finally {
      setLoadingBankQuestionId("");
    }
  };

  const cancelQuestionEditor = () => {
    setEditingBankQuestion(null);
    setEditingVersionQuestionTarget(null);
    setQuestionCode("");
    setQuestionText("");
    setQuestionType("DESCRIPTIVE");
    setQuestionTimer("120");
    setQuestionScore("5");
    setQuestionDifficulty("MEDIUM");
    setOptionLabels(OPTION_LABELS);
    setOptions(["", "", "", ""]);
    setCorrectOptions([]);
    setShowQuestionForm(false);
  };

  const beginEditVersionQuestion = (question: QuestionSetVersion["questions"][number]) => {
    setEditingVersionQuestionId(question.id);
    setVersionQuestionDraft({
      points: String(question.points),
      displayOrder: String(question.displayOrder),
      timerSecondsOverride: question.timerSecondsOverride === null ? "" : String(question.timerSecondsOverride),
      sectionName: question.sectionName ?? "",
      isMandatory: question.isMandatory,
    });
  };

  const saveVersionQuestion = async (question: QuestionSetVersion["questions"][number]) => {
    if (!version?.isEditable) return;
    setSavingVersionQuestion(true);
    setError("");
    setNotice("");
    try {
      const updated = await updateQuestionInVersion(version.id, question.id, {
        points: Number(versionQuestionDraft.points),
        displayOrder: Number(versionQuestionDraft.displayOrder),
        timerSecondsOverride: versionQuestionDraft.timerSecondsOverride ? Number(versionQuestionDraft.timerSecondsOverride) : null,
        isMandatory: versionQuestionDraft.isMandatory,
        sectionName: versionQuestionDraft.sectionName.trim() || null,
        version: question.version,
      });
      setVersion(updated);
      setEditingVersionQuestionId("");
      setNotice("Question settings updated.");
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : "Unable to update question settings.");
    } finally {
      setSavingVersionQuestion(false);
    }
  };

  const removeVersionQuestion = async (question: QuestionSetVersion["questions"][number]) => {
    if (!version?.isEditable || !window.confirm(`Remove ${question.questionCode} from this draft?`)) return;
    setRemovingVersionQuestionId(question.id);
    setError("");
    setNotice("");
    try {
      setVersion(await removeQuestionFromVersion(version.id, question.id));
      setNotice("Question removed from the draft.");
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : "Unable to remove question.");
    } finally {
      setRemovingVersionQuestionId("");
    }
  };

  const saveQuestion = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedOptions = options
      .map((text, index) => ({
        optionLabel: optionLabels[index],
        optionText: text.trim(),
        displayOrder: index + 1,
      }))
      .filter((option) => option.optionText.length > 0);
    if (isChoiceQuestion && trimmedOptions.length < 2) {
      setError("Choice questions need at least two answer options.");
      return;
    }
    const validCorrectOptions = correctOptions.filter((label) =>
      trimmedOptions.some((option) => option.optionLabel === label),
    );
    if (
      isChoiceQuestion &&
      (validCorrectOptions.length === 0 ||
        (questionType === "SINGLE_CHOICE" && validCorrectOptions.length !== 1))
    ) {
      setError(
        questionType === "SINGLE_CHOICE"
          ? "Choose exactly one correct answer."
          : "Choose at least one correct answer.",
      );
      return;
    }
    setCreatingQuestion(true);
    setError("");
    setNotice("");
    try {
      const input = {
        questionCode: editingBankQuestion ? questionCode.trim() : `Q_${Date.now().toString(36).toUpperCase()}`,
        questionText: questionText.trim(),
        questionType,
        difficultyLevel: questionDifficulty,
        ratingType: isChoiceQuestion ? "CORRECT_INCORRECT" : editingBankQuestion?.questionType === questionType ? editingBankQuestion.ratingType : "ONE_TO_FIVE",
        maxScore: Number(questionScore),
        ...(Number(questionTimer) > 0
          ? { timerSeconds: Number(questionTimer) }
          : {}),
        ...(questionType === "VIDEO_RECORDING"
          ? { maxVideoSeconds: Math.min(editingBankQuestion?.maxVideoSeconds ?? (Number(questionTimer) || 120), 900) }
          : {}),
        autoScored: isChoiceQuestion ? true : editingBankQuestion?.questionType === questionType ? editingBankQuestion.autoScored : false,
        ...(editingBankQuestion?.questionHtml ? { questionHtml: editingBankQuestion.questionHtml } : {}),
        ...(editingBankQuestion?.technologyEntryId ? { technologyEntryId: editingBankQuestion.technologyEntryId } : {}),
        ...(editingBankQuestion?.category ? { category: editingBankQuestion.category } : {}),
        ...(editingBankQuestion?.maxAnswerCharacters ? { maxAnswerCharacters: editingBankQuestion.maxAnswerCharacters } : {}),
        ...(editingBankQuestion?.reviewerExplanation ? { reviewerExplanation: editingBankQuestion.reviewerExplanation } : {}),
        ...(editingBankQuestion?.modelAnswer ? { modelAnswer: editingBankQuestion.modelAnswer } : {}),
        ...(editingBankQuestion?.tags.length ? { tags: editingBankQuestion.tags } : {}),
        ...(isChoiceQuestion
          ? {
              options: trimmedOptions,
              correctOptionLabels: validCorrectOptions,
            }
          : {}),
      };
      if (editingVersionQuestionTarget && version) {
        const updated = await updateQuestionInVersion(version.id, editingVersionQuestionTarget.id, {
          question: input,
          points: editingVersionQuestionTarget.points,
          displayOrder: editingVersionQuestionTarget.displayOrder,
          timerSecondsOverride: editingVersionQuestionTarget.timerSecondsOverride,
          isMandatory: editingVersionQuestionTarget.isMandatory,
          sectionName: editingVersionQuestionTarget.sectionName,
          version: editingVersionQuestionTarget.version,
        });
        setVersion(updated);
        setBankReloadToken((token) => token + 1);
        setNotice("Question updated in this draft. The source question and published versions are unchanged.");
      } else if (editingBankQuestion) {
        const updated = await updateQuestion(editingBankQuestion.id, { ...input, version: editingBankQuestion.version });
        setBankRows((current) => current.map((row) => row.id === updated.id ? updated : row));
        setNotice("Question updated in the bank.");
      } else {
        const created = await createQuestion(input);
        setBankRows((current) => [created, ...current]);
        setNotice("Question saved to the bank. Add it to the draft when ready.");
      }
      cancelQuestionEditor();
      setBankReloadToken((token) => token + 1);
    } catch (cause: unknown) {
      setError(
        cause instanceof Error ? cause.message : "Unable to save question.",
      );
    } finally {
      setCreatingQuestion(false);
    }
  };

  const publish = async () => {
    if (!version?.isEditable || version.questions.length === 0) return;
    if (
      !window.confirm(
        `Publish version ${version.versionNumber}? Published versions cannot be edited.`,
      )
    )
      return;
    setPublishing(true);
    setError("");
    setNotice("");
    try {
      const published = await publishQuestionSetVersion(version.id);
      setVersion(published);
      setReloadToken((token) => token + 1);
      setNotice(
        `Version ${published.versionNumber} published and ready for invitations.`,
      );
    } catch (cause: unknown) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to publish this version.",
      );
    } finally {
      setPublishing(false);
    }
  };

  const saveVersionSettings = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!version?.isEditable) return;
    setSavingVersionSettings(true);
    setError("");
    setNotice("");
    try {
      const updated = await updateQuestionSetVersion(version.id, {
        version: version.version,
        timeLimitMinutes: versionSettings.timeLimitMinutes ? Number(versionSettings.timeLimitMinutes) : null,
        passingScore: versionSettings.passingScore ? Number(versionSettings.passingScore) : null,
        navigationMode: versionSettings.navigationMode,
        shuffleQuestions: versionSettings.shuffleQuestions,
        shuffleOptions: versionSettings.shuffleOptions,
        allowResume: versionSettings.allowResume,
        instructions: versionSettings.instructions.trim() || null,
      });
      setVersion(updated);
      setNotice("Draft assessment settings saved.");
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : "Unable to save draft settings.");
    } finally {
      setSavingVersionSettings(false);
    }
  };

  return (
    <>
      <ScreenHeading
        eyebrow="Assessment studio"
        title="Question sets"
        description="Build reusable assessments from your question bank and publish immutable versions."
        action="New set"
        onAction={() => {
          setLibraryExpanded(true);
          setShowSetForm((visible) => !visible);
          setError("");
        }}
      />
      {error && (
        <div className="error-message question-set-alert" role="alert">
          {error}
        </div>
      )}
      {notice && (
        <div className="success-message question-set-alert" role="status">
          <CheckCircle2 size={17} />
          {notice}
        </div>
      )}
      <div className={`question-set-workspace ${libraryExpanded ? "" : "library-collapsed"}`}>
        <aside className="panel question-set-sidebar">
          <div
            className="question-set-sidebar-heading"
          >
            <span className="question-set-sidebar-title">
              <strong>Assessment sets</strong>
            </span>
            <span className="question-set-sidebar-count">{sets.length}</span>
          </div>
          {libraryExpanded && (
            <>
          {showSetForm && (
            <form
              className="question-set-create-form"
              onSubmit={(event) => void createSet(event)}
            >
              <label className="field-label">
                Set name
                <input
                  className="form-input"
                  required
                  maxLength={100}
                  value={setName}
                  onChange={(event) => setSetName(event.target.value)}
                  placeholder="e.g. Product design interview"
                />
              </label>
              <label className="field-label">
                Description
                <textarea
                  className="form-input textarea"
                  maxLength={5000}
                  value={setDescription}
                  onChange={(event) => setSetDescription(event.target.value)}
                  placeholder="What this assessment measures"
                />
              </label>
              <button
                className="primary-button"
                type="submit"
                disabled={creatingSet}
              >
                {creatingSet ? (
                  <LoaderCircle className="spin" size={16} />
                ) : (
                  <Plus size={16} />
                )}{" "}
                Create draft
              </button>
            </form>
          )}
          {listLoading ? (
            <p className="muted-text question-set-empty"><BusyIndicator label="Loading sets..." /></p>
          ) : sets.length === 0 ? (
            <div className="question-set-empty">
              <Sparkles size={20} />
              <strong>No sets yet</strong>
              <span>Create a set to start an assessment.</span>
            </div>
          ) : (
            <div className="question-set-list">
              {sets.map((set) => (
                <button
                  key={set.id}
                  className={
                    selectedSetId === set.id
                      ? "question-set-row selected"
                      : "question-set-row"
                  }
                  onClick={() => {
                    setSelectedSetId(set.id);
                    setSelectedVersionId("");
                    setReviewMode(false);
                    setEditingSet(false);
                    setShowQuestionForm(true);
                    setError("");
                    setNotice("");
                  }}
                >
                  <span className="question-set-row-copy">
                    <strong>{set.name}</strong>
                    <small>
                      {set.setCode} · v{set.latestVersionNumber}
                    </small>
                  </span>
                  <span
                    className={`status-pill ${set.status === "PUBLISHED" ? "green" : set.status === "RETIRED" ? "plum" : "amber"}`}
                  >
                    {displayStatus(set.draftVersionId ? "DRAFT" : set.status)}
                  </span>
                </button>
              ))}
            </div>
          )}
            </>
          )}
        </aside>

        <section className="panel question-set-editor">
          {!selectedSet ? (
            <div className="question-set-empty editor-empty">
              <FilePenLine size={24} />
              <strong>Select or create an assessment set</strong>
              <span>
                Your question list and publishing controls will appear here.
              </span>
            </div>
          ) : (
            <>
              <div className="question-set-editor-heading">
                <div>
                  <p className="eyebrow">
                    {selectedSet.setCode} · Assessment set
                  </p>
                  <h2>{selectedSet.name}</h2>
                  {selectedSet.description && (
                    <p className="question-set-description">
                      {selectedSet.description}
                    </p>
                  )}
                </div>
                <div className="question-set-heading-actions">
                  <button className="secondary-button" onClick={() => setLibraryExpanded((expanded) => !expanded)}>
                    {libraryExpanded ? <PanelLeftClose size={16} /> : <PanelLeftOpen size={16} />}
                    {libraryExpanded ? "Hide sets" : "Show sets"}
                  </button>
                  {!editingSet && selectedSet.status !== "RETIRED" && (
                    <button className="icon-button" aria-label="Edit question set details" title="Edit set details" onClick={beginEditSet}>
                      <FilePenLine size={17} />
                    </button>
                  )}
                  {version && !reviewMode && (
                    <button className="secondary-button" onClick={() => setReviewMode(true)}>
                      <Eye size={16} /> Review
                    </button>
                  )}
                  {version?.isEditable && (
                    <button
                      className="primary-button"
                      onClick={() => void publish()}
                      disabled={publishing || version.questions.length === 0}
                    >
                      {publishing ? (
                        <LoaderCircle className="spin" size={16} />
                      ) : (
                        <Send size={16} />
                      )}{" "}
                      Publish version
                    </button>
                  )}
                  {!selectedSet.draftVersionId &&
                    selectedSet.status !== "RETIRED" && (
                      <button
                        className="secondary-button"
                        onClick={() => void startNewVersion()}
                        disabled={versionLoading}
                      >
                        <Plus size={16} /> New version
                      </button>
                    )}
                </div>
              </div>
              {editingSet && (
                <form className="question-set-edit-form" onSubmit={(event) => void saveSet(event)}>
                  <label className="field-label">Set name<input className="form-input" required maxLength={100} value={editingSetName} onChange={(event) => setEditingSetName(event.target.value)} /></label>
                  <label className="field-label">Description<textarea className="form-input textarea" maxLength={5000} value={editingSetDescription} onChange={(event) => setEditingSetDescription(event.target.value)} /></label>
                  <div className="form-row question-form-actions"><button className="primary-button" type="submit" disabled={savingSet}>{savingSet ? <LoaderCircle className="spin" size={16} /> : <Save size={16} />} Save details</button><button className="secondary-button" type="button" onClick={() => setEditingSet(false)}>Cancel</button></div>
                </form>
              )}
              {versionLoading ? (
                <p className="muted-text"><BusyIndicator label="Loading version..." /></p>
              ) : version ? (
                <>
                  <div className="version-summary">
                    <span
                      className={`status-pill ${version.isEditable ? "amber" : "green"}`}
                    >
                      {version.isEditable ? "Draft" : "Published"} v
                      {version.versionNumber}
                    </span>
                    <span>
                      {version.totalQuestions}{" "}
                      {version.totalQuestions === 1 ? "question" : "questions"}
                    </span>
                    <span>{version.totalScore} points</span>
                    {version.timeLimitMinutes && (
                      <span>{version.timeLimitMinutes} min</span>
                    )}
                    {!version.isEditable && version.publishedAt && (
                      <span>
                        Published{" "}
                        {new Date(version.publishedAt).toLocaleDateString()}
                      </span>
                    )}
                  </div>
                  <section className="version-history">
                    <div className="set-section-heading"><div><p className="eyebrow">Review past work</p><h3><History size={16} /> Version history</h3></div>{historyLoading && <BusyIndicator label="Loading version history..." />}</div>
                    <div className="version-history-list">
                      {versions.map((item) => {
                        const activeId = selectedVersionId || selectedSet.draftVersionId || selectedSet.currentVersionId;
                        return <button key={item.id} className={activeId === item.id ? "version-history-item selected" : "version-history-item"} onClick={() => { setSelectedVersionId(item.id); setReviewMode(false); }}><strong>v{item.versionNumber}</strong><span className={`status-pill ${item.status === "PUBLISHED" ? "green" : item.status === "RETIRED" ? "plum" : "amber"}`}>{displayStatus(item.status)}</span><small>{item.totalQuestions} questions · {item.totalScore} pts</small></button>;
                      })}
                    </div>
                  </section>
                  {reviewMode ? (
                    <section className="assessment-review">
                      <div className="set-section-heading"><div><p className="eyebrow">Read-only preview</p><h3>Review version {version.versionNumber}</h3></div><button className="secondary-button" onClick={() => setReviewMode(false)}>Back to editor</button></div>
                      <div className="review-checklist"><span><CheckCircle2 size={16} /> {version.questions.length} questions in order</span><span><CheckCircle2 size={16} /> {version.totalScore} total points</span><span><CheckCircle2 size={16} /> {version.navigationMode.replace(/_/g, " ")}</span><span>{version.allowResume ? "Candidates can resume" : "Resume disabled"}</span></div>
                      {version.questions.length === 0 ? <p className="question-set-empty compact-empty">Add at least one question before publishing.</p> : <ol className="review-question-list">{version.questions.map((question) => <li key={question.id}><span className="set-question-number">{String(question.displayOrder).padStart(2, "0")}</span><div className="set-question-copy"><strong>{question.questionText}</strong><small>{question.questionCode} · {QUESTION_TYPES.find((item) => item.code === question.questionType)?.label ?? question.questionType}{question.sectionName ? ` · ${question.sectionName}` : ""}</small></div><span className="set-question-points">{question.points} pts{question.isMandatory ? " · Required" : " · Optional"}</span></li>)}</ol>}
                      {version.isEditable && <button className="primary-button review-publish-button" onClick={() => void publish()} disabled={publishing || version.questions.length === 0}>{publishing ? <LoaderCircle className="spin" size={16} /> : <Send size={16} />} Publish reviewed version</button>}
                    </section>
                  ) : <>
                  <section className="set-questions-section">
                    <div className="set-section-heading">
                      <div>
                        <p className="eyebrow">Version contents</p>
                        <h3>Questions</h3>
                      </div>
                      <span>{version.questions.length} added</span>
                    </div>
                    {version.questions.length === 0 ? (
                      <p className="question-set-empty compact-empty">
                        No questions in this draft yet.
                      </p>
                    ) : (
                      <ol className="set-question-list">
                        {version.questions.map((question) => (
                          <li key={question.id}>
                            {editingVersionQuestionId === question.id ? (
                              <div className="version-question-edit-form">
                                <strong>{question.questionText}</strong>
                                <div className="version-question-edit-fields">
                                  <label>Order<input className="form-input" type="number" min="1" value={versionQuestionDraft.displayOrder} onChange={(event) => setVersionQuestionDraft((current) => ({ ...current, displayOrder: event.target.value }))} /></label>
                                  <label>Points<input className="form-input" type="number" min="1" max="100" step="0.25" value={versionQuestionDraft.points} onChange={(event) => setVersionQuestionDraft((current) => ({ ...current, points: event.target.value }))} /></label>
                                  <label>Timer override<input className="form-input" type="number" min="10" max="7200" value={versionQuestionDraft.timerSecondsOverride} onChange={(event) => setVersionQuestionDraft((current) => ({ ...current, timerSecondsOverride: event.target.value }))} placeholder="Use question timer" /></label>
                                  <label>Section<input className="form-input" maxLength={100} value={versionQuestionDraft.sectionName} onChange={(event) => setVersionQuestionDraft((current) => ({ ...current, sectionName: event.target.value }))} /></label>
                                  <label className="version-mandatory"><input type="checkbox" checked={versionQuestionDraft.isMandatory} onChange={(event) => setVersionQuestionDraft((current) => ({ ...current, isMandatory: event.target.checked }))} /> Required</label>
                                </div>
                                <div className="version-row-actions"><button className="primary-button compact-button" onClick={() => void saveVersionQuestion(question)} disabled={savingVersionQuestion}>{savingVersionQuestion ? <LoaderCircle className="spin" size={15} /> : <Save size={15} />} Save</button><button className="icon-button" aria-label="Cancel question edit" onClick={() => setEditingVersionQuestionId("")}><X size={16} /></button></div>
                              </div>
                            ) : (
                              <>
                                <span className="set-question-number">{String(question.displayOrder).padStart(2, "0")}</span>
                                <div className="set-question-copy"><strong>{question.questionText}</strong><small>{question.questionCode} · {QUESTION_TYPES.find((item) => item.code === question.questionType)?.label ?? question.questionType}{question.sectionName ? ` · ${question.sectionName}` : ""}{question.isMandatory ? " · Required" : " · Optional"}</small></div>
                                <span className="set-question-points">{question.points} pts</span>
                                {version.isEditable && <div className="version-row-actions"><button className="icon-button" aria-label={`Edit ${question.questionCode} content`} title="Edit question content" onClick={() => void openVersionQuestionEditor(question)} disabled={loadingBankQuestionId !== ""}>{loadingBankQuestionId === question.questionId ? <LoaderCircle className="spin" size={15} /> : <Pencil size={15} />}</button><button className="icon-button" aria-label={`Edit ${question.questionCode} settings`} title="Edit question settings" onClick={() => beginEditVersionQuestion(question)}><FilePenLine size={15} /></button><button className="icon-button danger-icon" aria-label={`Remove ${question.questionCode}`} title="Remove question" onClick={() => void removeVersionQuestion(question)} disabled={removingVersionQuestionId !== ""}>{removingVersionQuestionId === question.id ? <LoaderCircle className="spin" size={15} /> : <Trash2 size={15} />}</button></div>}
                              </>
                            )}
                          </li>
                        ))}
                      </ol>
                    )}
                  </section>
                  {version.isEditable && (
                    <section className="question-bank-section">
                      <div className="set-section-heading">
                        <div>
                          <p className="eyebrow">Question workspace</p>
                          <h3>{showQuestionForm ? (editingBankQuestion ? "Edit question" : "Add a question") : "Add from question bank"}</h3>
                        </div>
                        {showQuestionForm ? (
                          <button className="secondary-button compact-button" onClick={() => { cancelQuestionEditor(); setShowQuestionForm(false); setError(""); }}>
                            <Search size={15} /> Browse bank
                          </button>
                        ) : (
                          <button className="primary-button compact-button" onClick={() => { cancelQuestionEditor(); setShowQuestionForm(true); setError(""); }}>
                            <Plus size={15} /> New question
                          </button>
                        )}
                      </div>
                      {!showQuestionForm && <div className="question-bank-options">
                        <label className="search-box">
                          <Search size={16} />
                          <input
                            aria-label="Search question bank"
                            placeholder="Search question text or code"
                            value={bankSearch}
                            onChange={(event) =>
                              setBankSearch(event.target.value)
                            }
                          />
                        </label>
                        <label className="field-label">
                          Section
                          <input
                            className="form-input"
                            maxLength={100}
                            value={sectionName}
                            onChange={(event) =>
                              setSectionName(event.target.value)
                            }
                            placeholder="Optional"
                          />
                        </label>
                      </div>}
                      {showQuestionForm && (
                        <form
                          className="question-create-form"
                          onSubmit={(event) => void saveQuestion(event)}
                        >
                          <div className="set-section-heading">
                            <div>
                              <p className="eyebrow">Question bank</p>
                              <h3>{editingBankQuestion ? "Edit question" : "Create a question"}</h3>
                            </div>
                          </div>
                          {editingBankQuestion && (
                            <label className="field-label">
                              Question code
                              <input className="form-input" required maxLength={50} value={questionCode} onChange={(event) => setQuestionCode(event.target.value)} />
                            </label>
                          )}
                          <label className="field-label">
                            Prompt
                            <textarea
                              className="form-input textarea"
                              required
                              maxLength={10000}
                              value={questionText}
                              onChange={(event) =>
                                setQuestionText(event.target.value)
                              }
                              placeholder="Write a clear, candidate-safe prompt"
                            />
                          </label>
                          <div className="form-grid">
                            <label className="field-label">
                              Response type
                              <select
                                className="form-input"
                                value={questionType}
                                onChange={(event) => {
                                  setQuestionType(
                                    event.target.value as QuestionTypeCode,
                                  );
                                  setCorrectOptions([]);
                                }}
                              >
                                {QUESTION_TYPES.map((type) => (
                                  <option key={type.code} value={type.code}>
                                    {type.label}
                                  </option>
                                ))}
                              </select>
                            </label>
                            <label className="field-label">
                              Maximum score
                              <input
                                className="form-input"
                                type="number"
                                min="1"
                                max="100"
                                step="0.25"
                                required
                                value={questionScore}
                                onChange={(event) =>
                                  setQuestionScore(event.target.value)
                                }
                              />
                            </label>
                            <label className="field-label">
                              Difficulty
                              <select className="form-input" value={questionDifficulty} onChange={(event) => setQuestionDifficulty(event.target.value as "EASY" | "MEDIUM" | "HARD" | "EXPERT")}>
                                <option value="EASY">Easy</option>
                                <option value="MEDIUM">Medium</option>
                                <option value="HARD">Hard</option>
                                <option value="EXPERT">Expert</option>
                              </select>
                            </label>
                            <label className="field-label">
                              Timer (seconds)
                              <input
                                className="form-input"
                                type="number"
                                min="10"
                                max={questionType === "VIDEO_RECORDING" ? 900 : 7200}
                                value={questionTimer}
                                onChange={(event) =>
                                  setQuestionTimer(event.target.value)
                                }
                              />
                              <small className="muted-text">{formatDuration(Number(questionTimer))}</small>
                            </label>
                          </div>
                          {isChoiceQuestion && (
                            <fieldset className="question-options-fieldset">
                              <legend>Answer options</legend>
                              <p>
                                Select the correct answer
                                {questionType === "MULTIPLE_CHOICE" ? "s" : ""}.
                              </p>
                              {options.map((option, index) => (
                                <div
                                  className="question-option-row"
                                  key={`${optionLabels[index]}-${index}`}
                                >
                                  <label className="question-option-correct">
                                    <input
                                      type={
                                        questionType === "SINGLE_CHOICE"
                                          ? "radio"
                                          : "checkbox"
                                      }
                                      name="correct-answer"
                                      checked={correctOptions.includes(
                                        optionLabels[index],
                                      )}
                                      onChange={() =>
                                        setCorrectOptions((current) =>
                                          questionType === "SINGLE_CHOICE"
                                            ? [optionLabels[index]]
                                            : current.includes(
                                              optionLabels[index],
                                                )
                                              ? current.filter(
                                                  (label) =>
                                                    label !== optionLabels[index],
                                                )
                                              : [
                                                  ...current,
                                                  optionLabels[index],
                                                ],
                                        )
                                      }
                                      aria-label={`Mark option ${optionLabels[index]} correct`}
                                    />
                                  </label>
                                  <span>{optionLabels[index]}</span>
                                  <input
                                    className="form-input"
                                    value={option}
                                    onChange={(event) =>
                                      setOptions((current) =>
                                        current.map((item, itemIndex) =>
                                          itemIndex === index
                                            ? event.target.value
                                            : item,
                                        ),
                                      )
                                    }
                                    placeholder={`Option ${optionLabels[index]}`}
                                    maxLength={5000}
                                  />
                                </div>
                              ))}
                              {options.length < 20 && (
                                <button className="secondary-button compact-button" type="button" onClick={() => {
                                  const nextLabel = Array.from({ length: 26 }, (_, index) => String.fromCharCode(65 + index)).find((label) => !optionLabels.includes(label));
                                  if (nextLabel) {
                                    setOptionLabels((current) => [...current, nextLabel]);
                                    setOptions((current) => [...current, ""]);
                                  }
                                }}><Plus size={14} /> Add option</button>
                              )}
                            </fieldset>
                          )}
                          <div className="form-row question-form-actions">
                            <button
                              className="primary-button"
                              type="submit"
                              disabled={creatingQuestion}
                            >
                              {creatingQuestion ? (
                                <LoaderCircle className="spin" size={16} />
                              ) : (
                                <CheckCircle2 size={16} />
                              )}{" "}
                              {editingBankQuestion ? "Save changes" : "Save question"}
                            </button>
                            <button
                              className="secondary-button"
                              type="button"
                              onClick={cancelQuestionEditor}
                            >
                              Cancel
                            </button>
                          </div>
                        </form>
                      )}
                      {!showQuestionForm && (bankLoading ? (
                        <p className="muted-text"><BusyIndicator label="Loading question bank..." /></p>
                      ) : visibleBankRows.length === 0 ? (
                        <p className="question-set-empty compact-empty">
                          No available questions match this search.
                        </p>
                      ) : (
                        <div className="question-bank-list">
                          {visibleBankRows.map((question) => (
                            <div
                              className="question-bank-row"
                              key={question.id}
                            >
                              <div>
                                <strong>{question.questionText}</strong>
                                <small>
                                  {question.questionCode} ·{" "}
                                  {QUESTION_TYPES.find(
                                    (item) =>
                                      item.code === question.questionType,
                                  )?.label ?? question.questionType}{" "}
                                  · Max {question.maxScore} pts{question.usedInSetCount > 0 ? ` · Used in ${question.usedInSetCount} sets` : ""}
                                </small>
                              </div>
                              <div className="question-bank-actions">
                                <button className="icon-button" aria-label={`Edit ${question.questionCode}`} title={question.usedInSetCount > 0 ? "Questions already in a set are immutable" : "Edit question"} onClick={() => void openQuestionEditor(question)} disabled={question.usedInSetCount > 0 || loadingBankQuestionId !== ""}>
                                  {loadingBankQuestionId === question.id ? <LoaderCircle className="spin" size={16} /> : <FilePenLine size={16} />}
                                </button>
                                <button className="secondary-button compact-button" aria-label={`Add ${question.questionCode}`} title="Add question to this draft" onClick={() => void addQuestion(question)} disabled={addingQuestionId !== ""}>
                                  {addingQuestionId === question.id ? <LoaderCircle className="spin" size={15} /> : <Plus size={15} />} Add
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      ))}
                    </section>
                  )}
                  </>}
                </>
              ) : (
                <div className="question-set-empty compact-empty">
                  This set has no accessible version.
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </>
  );
}

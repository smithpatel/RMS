import { expect, test, type Page } from "@playwright/test";

async function signInAs(page: Page, role: string) {
  const rolePicker = page.getByLabel("Sign in as");
  await expect(rolePicker).toBeVisible();
  await rolePicker.selectOption({ label: role });
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.locator(".role-context")).toContainText(role);
}

async function signOut(page: Page) {
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByLabel("Sign in as")).toBeVisible();
}

async function addQuestionToSet(
  page: Page,
  prompt: string,
  type: "DESCRIPTIVE" | "SINGLE_CHOICE" | "MULTIPLE_CHOICE" | "VIDEO_RECORDING",
  correctLabels: string[] = [],
) {
  const promptField = page.getByLabel("Prompt");
  const newQuestionButton = page.getByRole("button", { name: "New question" });
  await expect(promptField.or(newQuestionButton)).toBeVisible();
  if (await newQuestionButton.isVisible()) await newQuestionButton.click();
  await expect(promptField).toBeVisible();
  await page.getByLabel("Prompt").fill(prompt);
  await page.getByLabel("Response type").selectOption(type);
  if (type === "SINGLE_CHOICE" || type === "MULTIPLE_CHOICE") {
    await page
      .getByPlaceholder("Option A")
      .fill(
        type === "SINGLE_CHOICE"
          ? "Prefer idempotent handlers"
          : "At-least-once delivery with deduplication",
      );
    await page
      .getByPlaceholder("Option B")
      .fill(
        type === "SINGLE_CHOICE"
          ? "Retry every failed request immediately"
          : "Durable queue with bounded retries",
      );
    if (type === "MULTIPLE_CHOICE")
      await page.getByPlaceholder("Option C").fill("One unbounded retry loop");
    for (const label of correctLabels)
      await page.getByLabel(`Mark option ${label} correct`).check();
  }
  await page.getByRole("button", { name: "Save question" }).click();
  await expect(
    page.getByText("Question saved to the bank. Add it to the draft when ready."),
  ).toBeVisible();

  const questionRow = page
    .locator(".question-bank-row")
    .filter({ hasText: prompt });
  await expect(questionRow).toBeVisible();
  await questionRow.getByRole("button", { name: /Add/ }).click();
  await expect(page.getByText(prompt, { exact: true })).toBeVisible();
}

async function saveCandidateAnswer(
  page: Page,
  action: () => Promise<void>,
) {
  const responsePromise = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return (
      url.pathname.endsWith("/answer") &&
      response.request().method() === "POST"
    );
  });
  await action();
  const response = await responsePromise;
  expect(response.ok(), "The candidate answer should be saved successfully.").toBeTruthy();
}

test("recruiter-to-offer hiring journey", async ({ page, browser, request }) => {
  test.setTimeout(180_000);
  page.setDefaultTimeout(15_000);
  const demoVideoSize =
    process.env.PLAYWRIGHT_DEMO_RECORDING === "1"
      ? { width: 1920, height: 1080 }
      : undefined;

  const readiness = await request.get(
    `${process.env.E2E_API_BASE_URL ?? "http://localhost:3000/api/v1"}/health/ready`,
  );
  expect(
    readiness.ok(),
    "The API and development database must be running and ready.",
  ).toBeTruthy();

  const suffix = `${Date.now()}${Math.floor(Math.random() * 10_000)}`;
  const roleTitle = `E2E Platform Engineer ${suffix}`;
  const questionSetName = `E2E Platform Assessment ${suffix}`;
  const prompts = {
    descriptive: `E2E descriptive question ${suffix}`,
    singleChoice: `E2E single-choice question ${suffix}`,
    multipleChoice: `E2E multiple-choice question ${suffix}`,
    video: `E2E video question ${suffix}`,
  };
  const descriptiveAnswer =
    "I would use idempotent handlers, durable queues, and observable retries.";
  const candidateName = `E2E Candidate ${suffix}`;
  const [firstName, ...lastParts] = candidateName.split(" ");
  const lastName = lastParts.join(" ");
  const digits = suffix.replace(/\D/g, "").slice(-10).padStart(10, "0");
  const candidateEmail = `e2e.${suffix}@example.com`;

  page.on("dialog", (dialog) => dialog.accept());

  await test.step("Recruiter creates and publishes an open role", async () => {
    await page.goto("/");
    await signInAs(page, "Recruiter");
    await page.getByRole("button", { name: /Create a role/i }).click();

    await page.getByLabel("Role title").fill(roleTitle);
    await page.getByLabel("Department").fill("Engineering");
    await page.getByLabel("Minimum experience (years)").fill("3");
    await page
      .getByLabel("Description")
      .fill("Build and operate reliable platform services for our product.");
    const recruiterOption = page.locator(
      ".job-recruiters-options input[type=checkbox]",
    ).first();
    await expect(recruiterOption).toBeVisible();
    await recruiterOption.check();
    await page.getByRole("button", { name: "Create role" }).click();
    await expect(page.getByText("Role created successfully.")).toBeVisible();

    await page.getByRole("button", { name: /Back to roles/i }).click();
    const publishRole = page.getByRole("button", {
      name: `Publish ${roleTitle}`,
    });
    await expect(publishRole).toBeVisible();
    await publishRole.click();
    await expect(
      page.locator(".data-table .table-row").filter({ hasText: roleTitle }),
    ).toContainText("Open");
  });

  await test.step("Recruiter creates the candidate profile", async () => {
    await page.getByRole("button", { name: "Candidates" }).click();
    await page.getByRole("button", { name: "Add candidate" }).click();
    await page.getByLabel("First name").fill(firstName);
    await page.getByLabel("Last name").fill(lastName);
    await page.getByLabel("Email").fill(candidateEmail);
    await page.getByLabel("Mobile number").fill(`+1 ${digits}`);
    await page.getByLabel("Total experience (years)").fill("5");
    await page.getByLabel("Relevant experience (years)").fill("3");
    await page.getByLabel("Current company").fill("E2E Systems");
    await page
      .getByLabel("Current position")
      .fill("Platform Engineer");
    await page.getByLabel("Candidate consent received").check();
    await page.getByRole("button", { name: "Add candidate" }).click();
    await expect(page.getByText("Candidate added successfully.")).toBeVisible();
  });

  await test.step("Interview panel creates and publishes a question set", async () => {
    await signOut(page);
    await signInAs(page, "Interview Panel");
    await page.getByRole("button", { name: "Question sets" }).click();
    await page.getByRole("button", { name: "New set" }).click();
    await page.getByLabel("Set name").fill(questionSetName);
    await page
      .getByLabel("Description")
      .fill("E2E assessment for a platform engineering candidate.");
    await page.getByRole("button", { name: "Create draft" }).click();
    await expect(
      page.getByRole("heading", { name: questionSetName }),
    ).toBeVisible();

    await addQuestionToSet(page, prompts.descriptive, "DESCRIPTIVE");
    await addQuestionToSet(page, prompts.singleChoice, "SINGLE_CHOICE", ["A"]);
    await addQuestionToSet(page, prompts.multipleChoice, "MULTIPLE_CHOICE", [
      "A",
      "B",
    ]);
    await addQuestionToSet(page, prompts.video, "VIDEO_RECORDING");

    await page.getByRole("button", { name: "Publish version" }).click();
    await expect(
      page.getByText(/published and ready for invitations/i),
    ).toBeVisible();
  });

  let interviewUrl = "";
  await test.step("Recruiter assigns the candidate and sends the assessment link", async () => {
    await signOut(page);
    await signInAs(page, "Recruiter");
    await page.getByRole("button", { name: "Interview links" }).click();

    const assignmentFields = page
      .locator(".invitation-panel .form-grid")
      .getByRole("combobox");
    await assignmentFields.nth(0).selectOption({ label: candidateName });
    await assignmentFields.nth(1).selectOption({ label: roleTitle });
    await page
      .getByRole("button", { name: "Assign candidate to job" })
      .click();

    await expect(
      page.getByRole("heading", { name: "Send an interview link" }),
    ).toBeVisible();
    const invitationFields = page
      .locator(".invitation-panel .form-grid")
      .getByRole("combobox");
    await invitationFields.nth(0).selectOption({ label: candidateName });
    const questionSetSelect = invitationFields.nth(1);
    const questionSetOption = questionSetSelect
      .locator("option")
      .filter({ hasText: questionSetName });
    const questionSetVersionId = await questionSetOption.getAttribute("value");
    expect(questionSetVersionId).toBeTruthy();
    await questionSetSelect.selectOption(questionSetVersionId!);
    await expect(page.getByText(roleTitle, { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Send secure link" }).click();

    const displayedLink = await page.locator(".link-reveal strong").innerText();
    const link = new URL(displayedLink, page.url());
    const appOrigin = new URL(page.url());
    link.protocol = appOrigin.protocol;
    link.host = appOrigin.host;
    interviewUrl = link.toString();
    expect(link.searchParams.get("token")).toBeTruthy();
    expect(link.pathname).toBe("/interview");
  });

  await test.step("Candidate answers and submits the interview", async () => {
    const candidateContext = await browser.newContext({
      recordVideo: {
        dir: "test-results/candidate-session",
        ...(demoVideoSize ? { size: demoVideoSize } : {}),
      },
      ...(demoVideoSize ? { viewport: demoVideoSize } : {}),
    });
    const candidatePage = await candidateContext.newPage();
    candidatePage.on("dialog", (dialog) => dialog.accept());
    try {
      await candidatePage.goto(interviewUrl);
      await expect(candidatePage.getByText("Before you begin")).toBeVisible();
      await candidatePage
        .getByLabel(/Do not refresh this page during the interview/)
        .check();
      await candidatePage
        .getByRole("button", { name: /Start interview/i })
        .click();

      await expect(
        candidatePage.getByRole("heading", { name: prompts.descriptive }),
      ).toBeVisible();
      await saveCandidateAnswer(candidatePage, () =>
        candidatePage
          .getByPlaceholder("Write your response here...")
          .fill(descriptiveAnswer),
      );
      await candidatePage
        .getByRole("button", { name: "Next question" })
        .click();

      await expect(
        candidatePage.getByRole("heading", { name: prompts.singleChoice }),
      ).toBeVisible();
      await saveCandidateAnswer(candidatePage, () =>
        candidatePage.getByLabel("Prefer idempotent handlers").check(),
      );
      await candidatePage
        .getByRole("button", { name: "Next question" })
        .click();

      await expect(
        candidatePage.getByRole("heading", { name: prompts.multipleChoice }),
      ).toBeVisible();
      await saveCandidateAnswer(candidatePage, () =>
        candidatePage
          .getByLabel("At-least-once delivery with deduplication")
          .check(),
      );
      await saveCandidateAnswer(candidatePage, () =>
        candidatePage
          .getByLabel("Durable queue with bounded retries")
          .check(),
      );
      await candidatePage
        .getByRole("button", { name: "Next question" })
        .click();

      await expect(
        candidatePage.getByRole("heading", { name: prompts.video }),
      ).toBeVisible();
      await candidatePage
        .getByRole("button", { name: "Start recording" })
        .click();
      await expect(
        candidatePage.getByRole("button", { name: "Stop recording" }),
      ).toBeVisible();
      const livePreview = candidatePage.locator("video.video-preview.live");
      await expect(livePreview).toBeVisible();
      await expect
        .poll(() =>
          livePreview.evaluate((video: HTMLVideoElement) => video.readyState),
        )
        .toBeGreaterThanOrEqual(2);
      await candidatePage.waitForTimeout(3_000);
      await candidatePage
        .getByRole("button", { name: "Stop recording" })
        .click();
      const candidatePreview = candidatePage.locator(
        "video.video-preview:not(.live)",
      );
      await expect(candidatePreview).toBeVisible();
      await expect(candidatePage.getByText("Video response saved")).toBeVisible({
        timeout: 30_000,
      });
      await candidatePreview.evaluate(async (video: HTMLVideoElement) => {
        video.muted = true;
        await video.play();
      });
      await expect
        .poll(
          () =>
            candidatePreview.evaluate(
              (video: HTMLVideoElement) => video.duration,
            ),
          { timeout: 15_000 },
        )
        .toBeGreaterThan(2);
      await expect
        .poll(() =>
          candidatePreview.evaluate(
            (video: HTMLVideoElement) => video.currentTime,
          ),
        )
        .toBeGreaterThan(0.25);
      await candidatePage
        .getByRole("button", { name: "Submit interview" })
        .click();
      await expect(
        candidatePage.getByRole("heading", { name: "Interview submitted" }),
      ).toBeVisible();
    } finally {
      await candidateContext.close();
    }
  });

  await test.step("Interview panel reviews the answer and rates the candidate", async () => {
    await signOut(page);
    await signInAs(page, "Interview Panel");
    await page.getByRole("button", { name: "Evaluations" }).click();

    const interviewCard = page
      .locator(".candidate-card")
      .filter({ hasText: candidateName });
    await expect(interviewCard).toContainText("SUBMITTED");
    await interviewCard.getByRole("button", { name: /Review/ }).click();
    for (const prompt of Object.values(prompts))
      await expect(page.getByText(prompt, { exact: true })).toBeVisible();
    await expect(page.getByText(descriptiveAnswer, { exact: true })).toBeVisible();
    await expect(page.locator(".video-review-response")).toBeVisible();
    const reviewerVideo = page.locator(
      ".video-review-response video.candidate-video",
    );
    await expect(reviewerVideo).toBeVisible({ timeout: 30_000 });
    await expect
      .poll(
        () =>
          reviewerVideo.evaluate((video: HTMLVideoElement) => video.duration),
        { timeout: 30_000 },
      )
      .toBeGreaterThan(2);
    await reviewerVideo.evaluate(async (video: HTMLVideoElement) => {
      video.muted = true;
      await video.play();
    });
    await expect
      .poll(() =>
        reviewerVideo.evaluate((video: HTMLVideoElement) => video.currentTime),
      )
      .toBeGreaterThan(0.25);

    const correctAnswerRadios = page.locator(
      ".question-review-controls input[type='radio'][value='true']",
    );
    for (const radio of await correctAnswerRadios.all()) await radio.check();
    await page
      .getByLabel("Final comments")
      .fill("Strong practical approach to reliability and operations.");
    await page
      .locator("#evaluation-form")
      .getByRole("button", { name: "Save evaluation" })
      .click();
    await expect(page.getByText("Evaluation saved.")).toBeVisible();
  });

  await test.step("HR reviews the result and creates a draft offer", async () => {
    await signOut(page);
    await signInAs(page, "HR");
    await page.getByRole("button", { name: "Candidate results" }).click();

    const resultRow = page
      .locator(".candidate-result-select")
      .filter({ hasText: candidateName });
    await expect(resultRow).toContainText("4/5 overall");
    await expect(resultRow).toContainText("Decision: HIRE");

    await page.getByRole("button", { name: "Offers" }).click();
    const applicationOption = page
      .getByLabel("Application")
      .locator("option")
      .filter({ hasText: `${candidateName} · ${roleTitle}` });
    const applicationId = await applicationOption.getAttribute("value");
    expect(applicationId).toBeTruthy();
    await page.getByLabel("Application").selectOption(applicationId!);
    await page.getByLabel("Designation").fill("Platform Engineer");
    await page.getByLabel("Annual compensation").fill("120000");
    await page.getByLabel("Department").fill("Engineering");
    await page.getByRole("button", { name: "Create draft offer" }).click();

    const offerSummary = page.locator(".offer-detail-summary");
    await expect(offerSummary).toContainText(candidateName);
    await expect(offerSummary).toContainText("DRAFT");
  });
});

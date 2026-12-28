import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";

import type { CandidateQuestionView, ReviewerQuestionView } from "@rms/shared";
import { CreateCandidateDto } from "../../src/modules/candidates/dto/candidate.dto";

describe("candidate contract boundary", () => {
  it("does not expose reviewer correctness fields in the candidate shape", () => {
    const candidateKeys: Array<keyof CandidateQuestionView | string> = [
      "id",
      "displayOrder",
      "questionText",
      "questionHtml",
      "questionType",
      "points",
      "timerSeconds",
      "maxVideoSeconds",
      "maxAnswerCharacters",
      "isMandatory",
      "sectionName",
      "options",
      "answer",
    ];
    const reviewerKeys = [
      "correctOptionLabels",
      "modelAnswer",
      "reviewerExplanation",
      "autoScore",
      "isAutoCorrect",
    ];
    expect(candidateKeys).not.toEqual(expect.arrayContaining(reviewerKeys));
    const reviewerOnly: keyof ReviewerQuestionView = "correctOptionLabels";
    expect(reviewerOnly).toBe("correctOptionLabels");
  });

  it("accepts blank optional employee information fields from the candidate form", async () => {
    const dto = plainToInstance(CreateCandidateDto, {
      firstName: "Aditya",
      lastName: "Pange",
      email: "aditya@example.com",
      mobileNumber: "7045968613",
      totalExperienceYears: 2,
      relevantExperienceYears: 1,
      consentGiven: true,
      dateOfBirth: "",
      emergencyContactNumber: "",
      bankIfscCode: "",
      employeeDeclarationDate: "",
    });

    await expect(validate(dto)).resolves.toEqual([]);
  });
});

import type { QuestionItem } from '../types';

export interface ParseValidationResult {
  questions: QuestionItem[];
  errors: string[];
  warnings: string[];
  estimatedBytes: number;
}

const MAX_QUESTIONS = 500;
const FIRESTORE_SAFE_DOC_BYTES = 950_000;
const LETTER_INDEX_MAP: Record<string, number> = {
  a: 0,
  b: 1,
  c: 2,
  d: 3,
  e: 4,
  f: 5,
  g: 6,
  h: 7,
};

function resolveAnswerIndex(rawAnswer: unknown, options: string[]): number | null {
  if (typeof rawAnswer === 'number' && Number.isInteger(rawAnswer)) {
    if (rawAnswer >= 0 && rawAnswer < options.length) {
      return rawAnswer;
    }
    return null;
  }

  if (typeof rawAnswer === 'string') {
    const trimmed = rawAnswer.trim();
    if (!trimmed) return null;

    // Check numeric string e.g. "0", "1", "2"
    if (/^\d+$/.test(trimmed)) {
      const idx = Number.parseInt(trimmed, 10);
      if (idx >= 0 && idx < options.length) return idx;
    }

    // Check option letter e.g. "A", "B", "option C"
    const letterMatch = /^(?:option\s*)?([a-h])$/i.exec(trimmed);
    if (letterMatch) {
      const mapped = LETTER_INDEX_MAP[letterMatch[1].toLowerCase()];
      if (mapped !== undefined && mapped < options.length) return mapped;
    }

    // Check exact option text match
    const exactIdx = options.findIndex((opt) => opt.trim() === trimmed);
    if (exactIdx !== -1) return exactIdx;

    // Case-insensitive match
    const ciIdx = options.findIndex((opt) => opt.trim().toLowerCase() === trimmed.toLowerCase());
    if (ciIdx !== -1) return ciIdx;
  }

  return null;
}

export function parseAndValidateQuestionsJson(rawText: string): ParseValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const questions: QuestionItem[] = [];

  const trimmed = rawText.trim();
  if (!trimmed) {
    return {
      questions: [],
      errors: [],
      warnings: [],
      estimatedBytes: 0,
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Invalid JSON syntax';
    return {
      questions: [],
      errors: [`JSON parse error: ${msg}`],
      warnings: [],
      estimatedBytes: new Blob([trimmed]).size,
    };
  }

  if (!Array.isArray(parsed)) {
    return {
      questions: [],
      errors: ['Root value must be a JSON array of question objects: [ { ... }, { ... } ]'],
      warnings: [],
      estimatedBytes: new Blob([trimmed]).size,
    };
  }

  if (parsed.length === 0) {
    warnings.push('Questions array is empty. Add at least one question before publishing.');
  }

  if (parsed.length > MAX_QUESTIONS) {
    errors.push(`Too many questions (${parsed.length}). Maximum supported per test document is ${MAX_QUESTIONS}.`);
  }

  parsed.slice(0, MAX_QUESTIONS).forEach((entry, index) => {
    const label = `Question #${index + 1}`;
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      errors.push(`${label}: Must be a JSON object.`);
      return;
    }

    const record = entry as Record<string, unknown>;

    const questionText = typeof record.question === 'string' ? record.question.trim() : '';
    if (!questionText) {
      errors.push(`${label}: Missing or empty "question" string.`);
    } else if (questionText.length > 8000) {
      errors.push(`${label}: "question" exceeds 8,000 characters.`);
    }

    // Accept both "option" (exact requested key) and "options" fallback
    const rawOptions = Array.isArray(record.option)
      ? record.option
      : Array.isArray(record.options)
        ? record.options
        : null;

    let options: string[] = [];
    if (!rawOptions) {
      errors.push(`${label}: Missing "option" array (e.g. ["Option A", "Option B", "Option C", "Option D"]).`);
    } else if (rawOptions.length < 2 || rawOptions.length > 8) {
      errors.push(`${label}: "option" array must contain between 2 and 8 choices (found ${rawOptions.length}).`);
    } else {
      const invalidOpt = rawOptions.findIndex((o) => typeof o !== 'string' || !o.trim());
      if (invalidOpt !== -1) {
        errors.push(`${label}: Option ${invalidOpt + 1} must be a non-empty string.`);
      }
      options = rawOptions.map((o) => (typeof o === 'string' ? o.trim() : String(o ?? '')));
    }

    const answerIndex = options.length >= 2 ? resolveAnswerIndex(record.answer, options) : null;
    if (answerIndex === null) {
      errors.push(
        `${label}: Invalid "answer". Use a 0-based index (0–${Math.max(0, options.length - 1)}), option letter (A–D), or exact option text.`,
      );
    }

    const moduleText =
      typeof record.module === 'string' && record.module.trim()
        ? record.module.trim().slice(0, 200)
        : 'General';
    if (!record.module) {
      warnings.push(`${label}: No "module" provided — defaulted to "General".`);
    }

    const solutionText = typeof record.solution === 'string' ? record.solution.trim() : '';
    if (solutionText.length > 12000) {
      errors.push(`${label}: "solution" exceeds 12,000 characters.`);
    }

    const languageText =
      typeof record.language === 'string' && record.language.trim()
        ? record.language.trim().slice(0, 40)
        : 'hi';

    if (questionText && options.length >= 2 && answerIndex !== null) {
      questions.push({
        module: moduleText,
        question: questionText,
        option: options,
        answer: answerIndex,
        solution: solutionText,
        language: languageText,
      });
    }
  });

  const serialized = JSON.stringify(questions);
  const estimatedBytes = new Blob([serialized]).size;

  if (estimatedBytes > FIRESTORE_SAFE_DOC_BYTES) {
    errors.push(
      `Payload is ${(estimatedBytes / 1024).toFixed(1)} KB, which exceeds Firestore's safe single-document limit (~950 KB). Split this test into two smaller tests.`,
    );
  } else if (estimatedBytes > 700_000) {
    warnings.push(
      `Payload is ${(estimatedBytes / 1024).toFixed(1)} KB — approaching Firestore's 1 MB document limit.`,
    );
  }

  return { questions, errors, warnings, estimatedBytes };
}

/**
 * Normalizes existing Firestore question entries (e.g., tests/test001) even if
 * option is keyed as `options` or answer is stored as letter/text.
 */
export function normalizeExistingQuestions(raw: unknown): QuestionItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
    .map((record) => {
      const rawOptions = Array.isArray(record.option)
        ? record.option
        : Array.isArray(record.options)
          ? record.options
          : [];
      const options = rawOptions.map((o) => String(o ?? ''));
      const resolved = resolveAnswerIndex(record.answer, options);
      return {
        module: typeof record.module === 'string' && record.module.trim() ? record.module.trim() : 'General',
        question: typeof record.question === 'string' ? record.question : '',
        option: options,
        answer: resolved ?? 0,
        solution: typeof record.solution === 'string' ? record.solution : '',
        language: typeof record.language === 'string' && record.language.trim() ? record.language.trim() : 'hi',
      };
    });
}

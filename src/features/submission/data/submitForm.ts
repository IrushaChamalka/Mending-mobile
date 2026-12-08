import { z } from 'zod';

/** App-only limit: the backend stores notes as unlimited text (API_CONTRACT Gap 13). */
export const NOTE_MAX_LENGTH = 500;
/** App-only sanity limit against typos; a day's work never reaches 100,000 pieces. */
export const QUANTITY_MAX_DIGITS = 5;

const OPTIONAL_WHOLE_NUMBER = new RegExp(`^\\d{0,${QUANTITY_MAX_DIGITS}}$`);

const NO_PIECES = 'Enter how many pieces you finished.';

/** One quantity field: empty counts as 0. */
const piecesSchema = z
  .string()
  .trim()
  .regex(OPTIONAL_WHOLE_NUMBER, { error: 'Use whole numbers only.' })
  .transform((value) => (value === '' ? 0 : Number(value)));

/**
 * Submit form rules, mirroring the backend's SubmitDailyWorkDto (API_CONTRACT §7): one whole number
 * ≥ 0 per service line of the task's order (a sample job has a single line), and a total above 0,
 * which the backend demands for ORDER tasks. App-only: a 500-character note.
 */
export const submitFormSchema = z
  .object({
    lines: z.array(z.object({ quantity: piecesSchema })).min(1),
    note: z
      .string()
      .trim()
      .max(NOTE_MAX_LENGTH, { error: `Keep the note under ${NOTE_MAX_LENGTH} characters.` })
      .transform((value) => (value === '' ? null : value)),
  })
  .refine((values) => values.lines.some((line) => line.quantity > 0), {
    error: NO_PIECES,
    path: ['lines', 0, 'quantity'],
  });

export type SubmitFormInput = z.input<typeof submitFormSchema>;
export type SubmitFormValues = z.output<typeof submitFormSchema>;

/** Empty form values for `lineCount` quantity fields. */
export function emptySubmitForm(lineCount: number): SubmitFormInput {
  return {
    lines: Array.from({ length: Math.max(1, lineCount) }, () => ({ quantity: '' })),
    note: '',
  };
}

/** Pieces in total. */
export function totalPieces(values: SubmitFormValues): number {
  return values.lines.reduce((sum, line) => sum + line.quantity, 0);
}

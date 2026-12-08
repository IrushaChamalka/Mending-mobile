import {
  emptySubmitForm,
  NOTE_MAX_LENGTH,
  submitFormSchema,
  totalPieces,
  type SubmitFormInput,
} from '../submitForm';

function parse(overrides: Partial<SubmitFormInput>): ReturnType<typeof submitFormSchema.safeParse> {
  return submitFormSchema.safeParse({
    lines: [{ quantity: '120' }],
    note: '',
    ...overrides,
  });
}

/** The first message on a path such as ['lines', 0, 'quantity'] or ['note']. */
function firstError(
  overrides: Partial<SubmitFormInput>,
  path: readonly (string | number)[],
): string {
  const result = parse(overrides);
  if (result.success) throw new Error('Expected the form to be invalid');
  return (
    result.error.issues.find((issue) => path.every((part, index) => issue.path[index] === part))
      ?.message ?? ''
  );
}

describe('submitFormSchema', () => {
  it('turns the fields into the backend values, leaving an empty note out', () => {
    const result = parse({ lines: [{ quantity: ' 120 ' }], note: '  ' });
    expect(result.success && result.data).toEqual({ lines: [{ quantity: 120 }], note: null });
  });

  it('reads an empty line as zero and keeps a trimmed note', () => {
    const result = parse({
      lines: [{ quantity: '118' }, { quantity: '' }],
      note: '  Two collars re-stitched. ',
    });
    expect(result.success && result.data).toEqual({
      lines: [{ quantity: 118 }, { quantity: 0 }],
      note: 'Two collars re-stitched.',
    });
  });

  it('needs some pieces in total, as the backend does for order tasks', () => {
    expect(firstError({ lines: [{ quantity: '' }] }, ['lines', 0, 'quantity'])).toBe(
      'Enter how many pieces you finished.',
    );
    expect(firstError({ lines: [{ quantity: '0' }, { quantity: '0' }] }, ['lines', 0])).toBe(
      'Enter how many pieces you finished.',
    );
    expect(parse({ lines: [{ quantity: '0' }, { quantity: '4' }] }).success).toBe(true);
  });

  it('allows whole numbers only', () => {
    expect(firstError({ lines: [{ quantity: '12.5' }] }, ['lines', 0, 'quantity'])).toBe(
      'Use whole numbers only.',
    );
    expect(firstError({ lines: [{ quantity: '-3' }] }, ['lines', 0, 'quantity'])).toBe(
      'Use whole numbers only.',
    );
    expect(
      firstError({ lines: [{ quantity: '4' }, { quantity: '1e3' }] }, ['lines', 1, 'quantity']),
    ).toBe('Use whole numbers only.');
  });

  it('limits the note to 500 characters', () => {
    expect(parse({ note: 'a'.repeat(NOTE_MAX_LENGTH) }).success).toBe(true);
    expect(firstError({ note: 'a'.repeat(NOTE_MAX_LENGTH + 1) }, ['note'])).toBe(
      'Keep the note under 500 characters.',
    );
  });
});

describe('emptySubmitForm and totalPieces', () => {
  it('has a field per line, and at least one', () => {
    expect(emptySubmitForm(3).lines).toHaveLength(3);
    expect(emptySubmitForm(0).lines).toHaveLength(1);
  });

  it('adds the lines up', () => {
    expect(totalPieces({ lines: [{ quantity: 120 }, { quantity: 12 }], note: null })).toBe(132);
  });
});

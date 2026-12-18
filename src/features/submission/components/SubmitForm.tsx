import type { JSX } from 'react';
import type { Control } from 'react-hook-form';
import { StyleSheet, View } from 'react-native';

import { spacing } from '@/shared/theme';
import { Banner, Card, FormTextField, PhotoThumbnailRow, StatTile } from '@/shared/ui';

import {
  QUANTITY_MAX_DIGITS,
  type SubmitFormInput,
  type SubmitFormValues,
} from '../data/submitForm';

export interface SubmitFormQuantityField {
  label: string;
  helper: string | null;
}

export interface SubmitFormProps {
  control: Control<SubmitFormInput, unknown, SubmitFormValues>;
  photoUri: string | null;
  photoSubtitle: string;
  orderLabel: string;
  dueLabel: string;
  /** One per form line: the order's service lines, or the task's single count. */
  quantityFields: readonly SubmitFormQuantityField[];
  noteMaxLength: number;
  submitError: string | null;
  isOnline: boolean;
  onChangePhoto: () => void;
  onQuantitySubmitEditing: (index: number) => void;
}

/**
 * M 4.3 adapted: summary tiles, the backend's fields (pieces per service line of the order, an
 * optional note) in place of the member table, then the attached-photo card with "Change".
 */
export function SubmitForm({
  control,
  photoUri,
  photoSubtitle,
  orderLabel,
  dueLabel,
  quantityFields,
  noteMaxLength,
  submitError,
  isOnline,
  onChangePhoto,
  onQuantitySubmitEditing,
}: SubmitFormProps): JSX.Element {
  return (
    <View style={styles.content}>
      {submitError ? (
        <Banner variant="alert" tone="danger" message={submitError} testID="submit-error" />
      ) : null}
      <Card>
        <View style={styles.tiles}>
          <StatTile label="Order" value={orderLabel} style={styles.tile} />
          <View style={styles.tileGap} />
          <StatTile label="Due" value={dueLabel} style={styles.tile} />
        </View>
      </Card>
      <Card>
        {quantityFields.map((field, index) => (
          <FormTextField
            // The fields follow the task's order lines, which do not change while the form is open.
            key={`line-${index}`}
            control={control}
            name={`lines.${index}.quantity`}
            label={field.label}
            helper={field.helper ?? undefined}
            placeholder="0"
            keyboardType="number-pad"
            valueStyle
            maxLength={QUANTITY_MAX_DIGITS}
            returnKeyType="next"
            onSubmitEditing={() => {
              onQuantitySubmitEditing(index);
            }}
            submitBehavior="submit"
            containerStyle={index > 0 ? styles.field : undefined}
            testID={`submit-quantity-${index}`}
          />
        ))}
        <FormTextField
          control={control}
          name="note"
          label="Note (optional)"
          placeholder="Anything your supervisor should know"
          multiline
          maxLength={noteMaxLength}
          showCount
          containerStyle={styles.field}
          testID="submit-note"
        />
      </Card>
      {photoUri !== null ? (
        <PhotoThumbnailRow
          source={photoUri}
          title="Tally sheet photo"
          subtitle={photoSubtitle}
          actionLabel="Change"
          onAction={onChangePhoto}
        />
      ) : null}
      <Banner
        tone={isOnline ? 'info' : 'warning'}
        icon={isOnline ? 'info' : 'cloud-off'}
        message={
          isOnline
            ? 'Saved on this device first. It uploads automatically when online.'
            : "You're offline. It's saved on this device and uploads automatically when you're back online."
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.lg, paddingTop: spacing.lg },
  tiles: { flexDirection: 'row' },
  tile: { flex: 1 },
  tileGap: { width: spacing.sm },
  field: { marginTop: spacing.lg },
});

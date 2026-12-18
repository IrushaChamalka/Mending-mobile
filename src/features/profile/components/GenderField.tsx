import type { JSX } from 'react';
import { Controller, type Control } from 'react-hook-form';
import { StyleSheet, View } from 'react-native';

import { spacing } from '@/shared/theme';
import { AppText, Chip } from '@/shared/ui';

import type { EditProfileFormValues } from '../data/profileForms';
import type { Gender } from '../domain/profileRules';

export interface GenderFieldProps {
  control: Control<EditProfileFormValues>;
  options: readonly { value: Gender; label: string }[];
  testID?: string;
}

/**
 * Gender as three chips: the backend takes MALE, FEMALE or OTHER only. Tapping the selected chip
 * clears it.
 */
export function GenderField({ control, options, testID }: GenderFieldProps): JSX.Element {
  return (
    <Controller
      control={control}
      name="gender"
      render={({ field, fieldState }) => (
        <View testID={testID}>
          <AppText variant="label" color="textBody" style={styles.label}>
            Gender
          </AppText>
          <View style={styles.chips} accessibilityRole="radiogroup">
            {options.map((option) => (
              <Chip
                key={option.value}
                label={option.label}
                selected={field.value === option.value}
                onPress={() => {
                  field.onChange(field.value === option.value ? '' : option.value);
                }}
                testID={testID ? `${testID}-${option.value}` : undefined}
              />
            ))}
          </View>
          {fieldState.error?.message ? (
            <AppText variant="caption" color="dangerText" style={styles.error}>
              {fieldState.error.message}
            </AppText>
          ) : null}
        </View>
      )}
    />
  );
}

// The same gaps as TextField's label and helper.
const styles = StyleSheet.create({
  label: { marginBottom: spacing.xs + spacing.xxs },
  chips: { flexDirection: 'row', gap: spacing.sm },
  error: { marginTop: spacing.xs + spacing.xxs },
});

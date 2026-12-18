import type { JSX } from 'react';
import { StyleSheet, View } from 'react-native';

import { spacing } from '@/shared/theme';
import { AppText, Button, PhotoFrame } from '@/shared/ui';

export interface PhotoReviewProps {
  photoUri: string;
  onRetake: () => void;
  onConfirm: () => void;
  /** Defaults to the tally sheet's title and advice. */
  title?: string;
  description?: string;
  confirmLabel?: string;
  /** Shows a spinner on the confirm button and blocks both buttons (e.g. while uploading). */
  isConfirming?: boolean;
}

/** The captured photo in the 350 × 250 frame of M 4.2, with Retake and Use photo. */
export function PhotoReview({
  photoUri,
  onRetake,
  onConfirm,
  title = 'Tally sheet photo',
  description = 'Check that every count on the sheet is sharp and readable. Retake it if anything is cut off or blurry.',
  confirmLabel = 'Use photo',
  isConfirming = false,
}: PhotoReviewProps): JSX.Element {
  return (
    <View>
      <AppText variant="heading">{title}</AppText>
      <AppText variant="bodySmall" color="textSecondary" style={styles.description}>
        {description}
      </AppText>
      <PhotoFrame source={photoUri} style={styles.frame} testID="capture-preview" />
      <View style={styles.actions}>
        <Button
          title="Retake"
          variant="outline"
          size="md"
          leftIcon="camera"
          onPress={onRetake}
          disabled={isConfirming}
          style={styles.action}
          testID="capture-retake"
        />
        <View style={styles.gap} />
        <Button
          title={confirmLabel}
          size="md"
          leftIcon="check"
          onPress={onConfirm}
          loading={isConfirming}
          style={styles.action}
          testID="capture-use"
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  description: { marginTop: spacing.md },
  frame: { marginTop: spacing.lg },
  actions: { flexDirection: 'row', marginTop: spacing.lg },
  action: { flex: 1 },
  gap: { width: spacing.md },
});

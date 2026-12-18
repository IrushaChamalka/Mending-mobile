import type { JSX } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, radius, sizes, spacing } from '@/shared/theme';
import { AppText, Button, Icon } from '@/shared/ui';

export interface BankDetailsPromptModalProps {
  visible: boolean;
  onUpdate: () => void;
  onClose: () => void;
  testID?: string;
}

/**
 * Top-aligned dialog shown on every login when the user's bank details have not been added yet.
 * Users can tap Update to navigate to the bank details form, or Close to dismiss for this session.
 */
export function BankDetailsPromptModal({
  visible,
  onUpdate,
  onClose,
  testID = 'bank-details-prompt',
}: BankDetailsPromptModalProps): JSX.Element {
  const insets = useSafeAreaInsets();
  const topInset = { paddingTop: insets.top + spacing.lg };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={[styles.backdrop, topInset]}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityLabel="Close bank details reminder"
        />
        <View style={styles.card} testID={testID}>
          <View style={styles.headerRow}>
            <View style={styles.iconBadge}>
              <Icon name="bank" size="md" color="primary" />
            </View>
            <View style={styles.titleBlock}>
              <AppText variant="heading">Add your bank details</AppText>
              <AppText variant="body" color="textSecondary" style={styles.message}>
                Your bank details are not on file yet. Please add them so you can receive payouts.
              </AppText>
            </View>
          </View>
          <View style={styles.actions}>
            <Button
              title="Close"
              variant="secondary"
              size="md"
              onPress={onClose}
              style={styles.action}
              testID="bank-details-prompt-close"
            />
            <View style={styles.gap} />
            <Button
              title="Update"
              variant="primary"
              size="md"
              onPress={onUpdate}
              style={styles.action}
              testID="bank-details-prompt-update"
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: colors.backdrop,
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingHorizontal: spacing.lg,
  },
  card: {
    alignSelf: 'stretch',
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    padding: spacing.xl,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  iconBadge: {
    width: sizes.iconTile,
    height: sizes.iconTile,
    borderRadius: radius.md,
    backgroundColor: colors.primarySubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleBlock: { flex: 1 },
  message: { marginTop: spacing.xs },
  actions: { flexDirection: 'row', marginTop: spacing.xl },
  action: { flex: 1 },
  gap: { width: spacing.md },
});

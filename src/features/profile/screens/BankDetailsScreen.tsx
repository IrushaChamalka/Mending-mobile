import type { JSX } from 'react';
import { StyleSheet } from 'react-native';

import { spacing } from '@/shared/theme';
import { Banner, Button, FormTextField, Header, Screen, SyncStatusPill } from '@/shared/ui';

import { useBankDetailsViewModel } from '../hooks/useBankDetailsViewModel';

/** Self-service bank details editor, reachable from the login reminder dialog and Profile. */
export default function BankDetailsScreen(): JSX.Element {
  const viewModel = useBankDetailsViewModel();
  const { syncPill } = viewModel;

  return (
    <Screen
      scroll
      padded
      keyboardAvoiding
      bottomInset={false}
      contentStyle={styles.content}
      header={
        <Header
          title="Bank details"
          onBack={viewModel.goBack}
          right={
            <SyncStatusPill
              status={syncPill.status}
              pendingCount={syncPill.pendingCount}
              failedCount={syncPill.failedCount}
              onPress={viewModel.openSyncCenter}
            />
          }
        />
      }
      footer={
        <Button
          title="Save bank details"
          onPress={viewModel.submit}
          loading={viewModel.isSubmitting}
          testID="bank-details-submit"
        />
      }
    >
      {viewModel.errorMessage ? (
        <Banner
          tone="danger"
          variant="alert"
          message={viewModel.errorMessage}
          testID="bank-details-error"
        />
      ) : null}
      <Banner message="Enter the bank account where your salary payouts should be sent." />
      <FormTextField
        control={viewModel.control}
        name="bank"
        label="Bank name"
        placeholder="e.g. Commercial Bank"
        autoCapitalize="words"
        returnKeyType="next"
        onSubmitEditing={viewModel.focusBranch}
        testID="bank-details-bank"
      />
      <FormTextField
        control={viewModel.control}
        name="branch"
        label="Branch"
        placeholder="e.g. Colombo"
        autoCapitalize="words"
        returnKeyType="next"
        onSubmitEditing={viewModel.focusAccHolder}
        testID="bank-details-branch"
      />
      <FormTextField
        control={viewModel.control}
        name="accHolder"
        label="Account holder name"
        placeholder="Name as on bank account"
        autoCapitalize="words"
        returnKeyType="next"
        onSubmitEditing={viewModel.focusAccNumber}
        testID="bank-details-holder"
      />
      <FormTextField
        control={viewModel.control}
        name="accNumber"
        label="Account number"
        placeholder={viewModel.accountNumberPlaceholder}
        keyboardType="number-pad"
        returnKeyType="done"
        onSubmitEditing={viewModel.submit}
        testID="bank-details-number"
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: spacing.xl, paddingBottom: spacing.lg, gap: spacing.lg },
});

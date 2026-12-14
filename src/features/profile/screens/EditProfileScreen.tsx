import type { JSX } from 'react';
import { StyleSheet } from 'react-native';

import { spacing } from '@/shared/theme';
import {
  Banner,
  Button,
  FormTextField,
  Header,
  Screen,
  SyncStatusPill,
  TextField,
} from '@/shared/ui';

import { useEditProfileViewModel } from '../hooks/useEditProfileViewModel';

/** Self-service personal details editor. Mobile number is displayed read-only and cannot be changed. */
export default function EditProfileScreen(): JSX.Element {
  const viewModel = useEditProfileViewModel();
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
          title="Edit personal details"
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
          title="Save changes"
          onPress={viewModel.submit}
          loading={viewModel.isSubmitting}
          testID="edit-profile-submit"
        />
      }
    >
      {viewModel.errorMessage ? (
        <Banner
          tone="danger"
          variant="alert"
          message={viewModel.errorMessage}
          testID="edit-profile-error"
        />
      ) : null}
      <TextField
        label="Mobile number"
        value={viewModel.phoneDisplay}
        disabled
        leftIcon="lock"
        helper="Mobile number cannot be changed. Contact your admin if it needs updating."
        testID="edit-profile-phone-readonly"
      />
      <FormTextField
        control={viewModel.control}
        name="name"
        label="Full name"
        placeholder="Enter your full name"
        autoCapitalize="words"
        returnKeyType="next"
        onSubmitEditing={viewModel.focusAge}
        testID="edit-profile-name"
      />
      <FormTextField
        control={viewModel.control}
        name="age"
        label="Age"
        placeholder="e.g. 28"
        keyboardType="number-pad"
        returnKeyType="next"
        onSubmitEditing={viewModel.focusGender}
        testID="edit-profile-age"
      />
      <FormTextField
        control={viewModel.control}
        name="gender"
        label="Gender"
        placeholder="e.g. Male, Female"
        autoCapitalize="words"
        returnKeyType="next"
        onSubmitEditing={viewModel.focusEmail}
        testID="edit-profile-gender"
      />
      <FormTextField
        control={viewModel.control}
        name="email"
        label="Email"
        placeholder="name@example.com"
        keyboardType="email-address"
        autoCapitalize="none"
        returnKeyType="next"
        onSubmitEditing={viewModel.focusNic}
        testID="edit-profile-email"
      />
      <FormTextField
        control={viewModel.control}
        name="nic"
        label="NIC"
        placeholder="Enter your NIC number"
        autoCapitalize="characters"
        returnKeyType="done"
        onSubmitEditing={viewModel.submit}
        testID="edit-profile-nic"
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: spacing.xl, paddingBottom: spacing.lg, gap: spacing.lg },
});

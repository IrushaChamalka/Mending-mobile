import { Redirect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import type { JSX } from 'react';

import { AuthHeader, AuthSheet, Screen } from '@/shared/ui';

import { NewPasswordForm } from '../components/NewPasswordForm';
import { useSetPasswordViewModel } from '../hooks/useSetPasswordViewModel';

/**
 * First sign-in (E 1.6 layout): the account has the temporary password an admin issued, so the
 * user chooses their own before the app opens. Saving signs them in.
 */
export default function SetPasswordScreen(): JSX.Element {
  const viewModel = useSetPasswordViewModel();

  if (viewModel.mustRestart) return <Redirect href="/login" />;

  return (
    <Screen variant="auth" scroll keyboardAvoiding>
      <StatusBar style="light" />
      <AuthHeader
        title="Set your password"
        subtitle="You signed in with a temporary password. Choose your own to continue."
        onBack={viewModel.goBack}
      />
      <AuthSheet>
        <NewPasswordForm
          control={viewModel.control}
          strength={viewModel.strength}
          onSubmit={viewModel.submit}
          onNewPasswordSubmitEditing={viewModel.focusConfirm}
          isSubmitting={viewModel.isSubmitting}
          errorMessage={viewModel.errorMessage}
        />
      </AuthSheet>
    </Screen>
  );
}

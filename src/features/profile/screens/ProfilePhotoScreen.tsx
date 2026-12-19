import { Redirect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import type { JSX } from 'react';
import { StyleSheet } from 'react-native';

import { CameraViewfinder, PhotoReview } from '@/features/submission';
import { features } from '@/shared/config/features';
import { spacing } from '@/shared/theme';
import { Banner, EmptyState, Header, Loader, Screen } from '@/shared/ui';

import { useProfilePhotoViewModel } from '../hooks/useProfilePhotoViewModel';

/**
 * A new profile photo with the front camera, then retake or save (not in the designs). While the
 * upload is off (`features.profilePhotoUpload`), a link here goes back to Profile without opening
 * the camera.
 */
export default function ProfilePhotoScreen(): JSX.Element {
  if (!features.profilePhotoUpload) return <Redirect href="/profile" />;
  return <ProfilePhotoCapture />;
}

function ProfilePhotoCapture(): JSX.Element {
  const viewModel = useProfilePhotoViewModel();
  const { state } = viewModel;

  if (state === 'camera') {
    return (
      <>
        {viewModel.isCameraActive ? <StatusBar style="light" /> : null}
        <CameraViewfinder
          cameraRef={viewModel.cameraRef}
          isActive={viewModel.isCameraActive}
          canCapture={viewModel.canCapture}
          isProcessing={viewModel.isProcessing}
          errorMessage={viewModel.errorMessage}
          title="Profile photo"
          instructions="Face the camera in good light, with your whole face in the frame."
          facing="front"
          onCameraReady={viewModel.onCameraReady}
          onMountError={viewModel.onCameraMountError}
          onCapture={viewModel.takePhoto}
          onClose={viewModel.goBack}
        />
      </>
    );
  }

  const header = <Header title="Profile photo" onBack={viewModel.goBack} />;

  if (state === 'preview' && viewModel.photoUri) {
    return (
      <Screen scroll padded header={header} contentStyle={styles.content}>
        {viewModel.errorMessage ? (
          <Banner
            tone="danger"
            variant="alert"
            message={viewModel.errorMessage}
            style={styles.error}
            testID="profile-photo-error"
          />
        ) : null}
        <PhotoReview
          photoUri={viewModel.photoUri}
          title="Profile photo"
          description="Check that your face is clear. Retake it if it is blurry or too dark."
          confirmLabel="Save photo"
          isConfirming={viewModel.isSaving}
          onRetake={viewModel.retake}
          onConfirm={viewModel.save}
        />
      </Screen>
    );
  }

  return (
    <Screen header={header}>
      {state === 'checkingPermission' ? <Loader fullScreen /> : null}
      {state === 'askPermission' ? (
        <EmptyState
          icon="camera"
          title="Allow camera access"
          body="StitchFlow uses the camera to take your profile photo. A photo is only taken when you press the shutter."
          actionLabel="Allow camera"
          onAction={viewModel.requestPermission}
          testID="profile-photo-ask-permission"
        />
      ) : null}
      {state === 'permissionBlocked' ? (
        <EmptyState
          icon="camera-off"
          title="Camera access is off"
          body="Turn on camera access for StitchFlow in your phone's settings to take a profile photo."
          actionLabel="Open settings"
          onAction={viewModel.openSettings}
          testID="profile-photo-permission-blocked"
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: spacing.lg },
  error: { marginBottom: spacing.lg },
});

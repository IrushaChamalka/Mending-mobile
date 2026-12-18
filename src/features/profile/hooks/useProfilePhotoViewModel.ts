import type { CameraView } from 'expo-camera';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import type { RefObject } from 'react';
import Toast from 'react-native-toast-message';

import { useCameraCapture, type CameraPermissionState } from '@/features/submission';
import { toApiError } from '@/shared/api/apiError';
import { logger } from '@/shared/lib/logger';

import { profileRepository } from '../data/profileRepository';
import { profileKeys } from '../data/queryKeys';

/**
 * checkingPermission · askPermission · permissionBlocked · camera: the front camera's viewfinder ·
 * preview: the photo, to retake or save.
 */
export type ProfilePhotoState =
  'checkingPermission' | 'askPermission' | 'permissionBlocked' | 'camera' | 'preview';

export interface ProfilePhotoViewModel {
  state: ProfilePhotoState;
  cameraRef: RefObject<CameraView | null>;
  isCameraActive: boolean;
  canCapture: boolean;
  isProcessing: boolean;
  photoUri: string | null;
  /** A camera problem, or why the upload failed (offline, too large…). */
  errorMessage: string | null;
  isSaving: boolean;
  onCameraReady: () => void;
  onCameraMountError: () => void;
  takePhoto: () => void;
  retake: () => void;
  save: () => void;
  requestPermission: () => void;
  openSettings: () => void;
  goBack: () => void;
}

function photoState(permission: CameraPermissionState, hasPhoto: boolean): ProfilePhotoState {
  if (hasPhoto) return 'preview';
  if (permission === 'checking') return 'checkingPermission';
  if (permission === 'granted') return 'camera';
  return permission === 'ask' ? 'askPermission' : 'permissionBlocked';
}

function goBack(): void {
  if (router.canGoBack()) router.back();
  else router.replace('/profile');
}

/**
 * A new profile photo with the in-app front camera (no gallery: the app is camera-only), compressed
 * like a tally sheet and sent to POST /storage/profile-picture. Online only: it is not queued.
 */
export function useProfilePhotoViewModel(): ProfilePhotoViewModel {
  const queryClient = useQueryClient();
  const camera = useCameraCapture({ enabled: true, breadcrumb: { purpose: 'profile' } });

  const upload = useMutation({
    mutationFn: (photoUri: string) => profileRepository.uploadProfilePicture(photoUri),
    // Fail fast with the offline message: a profile photo is not queued for later.
    networkMode: 'always',
    onSuccess: async () => {
      logger.breadcrumb('profile_photo_changed');
      // The backend saved the new picture on the profile; refetch it for the (signed) URL.
      await queryClient.invalidateQueries({ queryKey: profileKeys.all });
      Toast.show({ type: 'success', text1: 'Profile photo updated.' });
      goBack();
    },
  });

  const uploadError = upload.error ? toApiError(upload.error).message : null;

  return {
    state: photoState(camera.permission, camera.photo !== null),
    cameraRef: camera.cameraRef,
    isCameraActive: camera.isCameraActive,
    canCapture: camera.canCapture,
    isProcessing: camera.isProcessing,
    photoUri: camera.photo?.uri ?? null,
    errorMessage: uploadError ?? camera.errorMessage,
    isSaving: upload.isPending,
    onCameraReady: camera.onCameraReady,
    onCameraMountError: camera.onCameraMountError,
    takePhoto: camera.takePhoto,
    retake: () => {
      if (upload.isPending) return;
      upload.reset();
      camera.retake();
    },
    save: () => {
      if (camera.photo && !upload.isPending) upload.mutate(camera.photo.uri);
    },
    requestPermission: camera.requestPermission,
    openSettings: camera.openSettings,
    goBack: () => {
      if (!upload.isPending) goBack();
    },
  };
}

import type { CameraView } from 'expo-camera';
import { router } from 'expo-router';
import type { RefObject } from 'react';

import { canSubmitTask, useTask, type Task } from '@/features/tasks';

import type { SyncPillState } from '../domain/uploadRules';
import type { PhotoFile } from '../services/imageCompressor';

import { useCameraCapture, type CameraPermissionState } from './useCameraCapture';
import { useSyncPill } from './useUploads';

/**
 * unavailable: the task is gone or cannot take a submission · checkingPermission · askPermission:
 * not asked yet, or the system may ask again · permissionBlocked: denied, only Settings can change it ·
 * camera: live viewfinder · preview: the compressed photo, to retake or use.
 */
export type CaptureState =
  | 'unavailable'
  | 'checkingPermission'
  | 'askPermission'
  | 'permissionBlocked'
  | 'camera'
  | 'preview';

export interface CaptureViewModel {
  state: CaptureState;
  task: Task | null;
  cameraRef: RefObject<CameraView | null>;
  /** The camera is mounted only while the screen is focused and the app is in the foreground. */
  isCameraActive: boolean;
  /** The preview is running and no photo is being processed. */
  canCapture: boolean;
  isProcessing: boolean;
  photo: PhotoFile | null;
  errorMessage: string | null;
  syncPill: SyncPillState;
  onCameraReady: () => void;
  onCameraMountError: () => void;
  takePhoto: () => void;
  retake: () => void;
  confirmPhoto: () => void;
  requestPermission: () => void;
  openSettings: () => void;
  openSyncCenter: () => void;
  goBack: () => void;
}

function captureState(
  task: Task | null,
  photo: PhotoFile | null,
  permission: CameraPermissionState,
): CaptureState {
  if (!task || !canSubmitTask(task)) return 'unavailable';
  if (photo) return 'preview';
  if (permission === 'checking') return 'checkingPermission';
  if (permission === 'granted') return 'camera';
  return permission === 'ask' ? 'askPermission' : 'permissionBlocked';
}

/**
 * The tally-sheet camera: the shared in-app camera (useCameraCapture) for one task, then a preview
 * to retake or use. A used photo goes to the submit screen, whose queue moves the file away before
 * this screen deletes what it still owns.
 */
export function useCaptureViewModel(taskId: string): CaptureViewModel {
  const task = useTask(taskId);
  const syncPill = useSyncPill();
  const canTakeSubmission = task !== null && canSubmitTask(task);
  const camera = useCameraCapture({ enabled: canTakeSubmission, breadcrumb: { taskId } });
  const state = captureState(task, camera.photo, camera.permission);

  return {
    state,
    task,
    cameraRef: camera.cameraRef,
    isCameraActive: camera.isCameraActive,
    canCapture: camera.canCapture,
    isProcessing: camera.isProcessing,
    photo: camera.photo,
    errorMessage: camera.errorMessage,
    syncPill,
    onCameraReady: camera.onCameraReady,
    onCameraMountError: camera.onCameraMountError,
    takePhoto: camera.takePhoto,
    retake: camera.retake,
    confirmPhoto: () => {
      if (!camera.photo) return;
      router.push({ pathname: '/submit/[id]', params: { id: taskId, photoUri: camera.photo.uri } });
    },
    requestPermission: camera.requestPermission,
    openSettings: camera.openSettings,
    openSyncCenter: () => {
      router.push('/sync');
    },
    goBack: () => {
      if (router.canGoBack()) router.back();
      else router.replace({ pathname: '/tasks/[id]', params: { id: taskId } });
    },
  };
}

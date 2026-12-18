import { useCameraPermissions, type CameraView } from 'expo-camera';
import { useIsFocused } from 'expo-router';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { Linking } from 'react-native';

import { useIsAppActive } from '@/shared/hooks/useIsAppActive';
import { logger } from '@/shared/lib/logger';

import { compressPhoto, type PhotoFile } from '../services/imageCompressor';
import { deleteFile } from '../services/photoFiles';

/** Quality of the camera's own JPEG. The compressor resizes it and re-encodes it at 0.7. */
const CAPTURE_QUALITY = 0.8;

const CAPTURE_FAILED = "Couldn't take the photo. Hold the phone steady and try again.";
const CAMERA_FAILED =
  "The camera couldn't start. Close other apps that use it, then go back and open the camera again.";

/**
 * checking: permission not read yet · ask: not asked yet, or the system may ask again · blocked:
 * denied, only Settings can change it · granted.
 */
export type CameraPermissionState = 'checking' | 'ask' | 'blocked' | 'granted';

export interface CameraCapture {
  permission: CameraPermissionState;
  cameraRef: RefObject<CameraView | null>;
  /** The camera is mounted only while wanted, the screen is focused and the app is in the foreground. */
  isCameraActive: boolean;
  /** The preview is running and no photo is being processed. */
  canCapture: boolean;
  isProcessing: boolean;
  /** The compressed photo, owned by this hook until the screen closes or it is retaken. */
  photo: PhotoFile | null;
  errorMessage: string | null;
  onCameraReady: () => void;
  onCameraMountError: () => void;
  takePhoto: () => void;
  retake: () => void;
  requestPermission: () => void;
  openSettings: () => void;
}

export interface CameraCaptureOptions {
  /** False keeps the camera off (e.g. the task cannot take a submission). */
  enabled: boolean;
  /** Added to the photo_captured breadcrumb. */
  breadcrumb?: Record<string, unknown>;
}

function permissionState(
  permission: { granted: boolean; canAskAgain: boolean } | null,
): CameraPermissionState {
  if (permission === null) return 'checking';
  if (permission.granted) return 'granted';
  return permission.canAskAgain ? 'ask' : 'blocked';
}

/**
 * The in-app camera (brief §13): permission states, a viewfinder that only runs while the screen is
 * visible, then compression to a JPEG file. Every photo file it creates is deleted on retake and
 * when the screen closes; a caller that keeps a photo moves it away before that.
 */
export function useCameraCapture({ enabled, breadcrumb }: CameraCaptureOptions): CameraCapture {
  const [permission, askForPermission, readPermission] = useCameraPermissions();
  const isFocused = useIsFocused();
  const isAppActive = useIsAppActive();
  const cameraRef = useRef<CameraView>(null);
  const isBusy = useRef(false);
  const isClosed = useRef(false);
  /** The compressed photo this screen made and still owns. */
  const ownedPhotoUri = useRef<string | null>(null);
  const [photo, setPhoto] = useState<PhotoFile | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isCameraReady, setIsCameraReady] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const state = permissionState(permission);
  const isGranted = state === 'granted';
  const isCameraActive = enabled && isGranted && photo === null && isFocused && isAppActive;

  // A camera that unmounts must report ready again after it remounts.
  const [wasCameraActive, setWasCameraActive] = useState(isCameraActive);
  if (wasCameraActive !== isCameraActive) {
    setWasCameraActive(isCameraActive);
    if (!isCameraActive) setIsCameraReady(false);
  }

  // Back from the system settings: read the permission again.
  useEffect(() => {
    if (isAppActive && !isGranted) void readPermission();
  }, [isAppActive, isGranted, readPermission]);

  useEffect(() => {
    isClosed.current = false;
    return () => {
      isClosed.current = true;
      if (ownedPhotoUri.current) deleteFile(ownedPhotoUri.current);
      ownedPhotoUri.current = null;
    };
  }, []);

  const takePhoto = async (): Promise<void> => {
    const camera = cameraRef.current;
    if (!camera || isBusy.current) return;
    isBusy.current = true;
    setIsProcessing(true);
    setErrorMessage(null);
    let originalUri: string | null = null;
    try {
      const picture = await camera.takePictureAsync({ quality: CAPTURE_QUALITY });
      originalUri = picture.uri;
      const compressed = await compressPhoto(picture);
      if (isClosed.current) {
        deleteFile(compressed.uri);
        return;
      }
      ownedPhotoUri.current = compressed.uri;
      setPhoto(compressed);
      logger.breadcrumb('photo_captured', {
        ...breadcrumb,
        width: compressed.width,
        height: compressed.height,
      });
    } catch (error) {
      logger.warn('Taking a photo failed', { error });
      setErrorMessage(CAPTURE_FAILED);
    } finally {
      if (originalUri) deleteFile(originalUri);
      isBusy.current = false;
      setIsProcessing(false);
    }
  };

  return {
    permission: state,
    cameraRef,
    isCameraActive,
    canCapture: isCameraActive && isCameraReady && !isProcessing,
    isProcessing,
    photo,
    errorMessage,
    onCameraReady: () => {
      setIsCameraReady(true);
    },
    onCameraMountError: () => {
      logger.warn('The camera failed to start');
      setErrorMessage(CAMERA_FAILED);
    },
    takePhoto: () => {
      void takePhoto();
    },
    retake: () => {
      if (ownedPhotoUri.current) deleteFile(ownedPhotoUri.current);
      ownedPhotoUri.current = null;
      setPhoto(null);
      setErrorMessage(null);
    },
    requestPermission: () => {
      void askForPermission();
    },
    openSettings: () => {
      void Linking.openSettings();
    },
  };
}

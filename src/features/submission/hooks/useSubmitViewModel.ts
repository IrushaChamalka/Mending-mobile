import { zodResolver } from '@hookform/resolvers/zod';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useForm, type Control } from 'react-hook-form';
import { BackHandler } from 'react-native';

import { canSubmitTaskOn, useTask, WORK_UNIT, type Task } from '@/features/tasks';
import { useIsOnline } from '@/shared/hooks/useIsOnline';
import { useToday } from '@/shared/hooks/useToday';
import { logger } from '@/shared/lib/logger';
import type { StatusTone } from '@/shared/theme';
import { formatCalendarDate } from '@/shared/utils/date';
import { formatCount } from '@/shared/utils/number';

import {
  emptySubmitForm,
  NOTE_MAX_LENGTH,
  submitFormSchema,
  totalPieces,
  type SubmitFormInput,
  type SubmitFormValues,
} from '../data/submitForm';
import type { SyncPillState } from '../domain/uploadRules';
import { isCapturedPhotoUri } from '../services/photoFiles';
import { enqueueSubmission } from '../services/uploadQueue';
import type { SubmissionItem, TaskUploadInfo } from '../types';

import { useSyncPill, useUploadInfo } from './useUploads';

const SAVE_FAILED =
  "Couldn't save your submission on this device. Check that the phone has free storage, then try again.";

/**
 * unavailable: the task is gone or cannot take a submission · missingPhoto: opened without a photo
 * from the camera · form · submitted: the success screen (M 4.4).
 */
export type SubmitState = 'unavailable' | 'missingPhoto' | 'form' | 'submitted';

export interface SubmissionResult {
  title: string;
  lines: string[];
  badge: { label: string; tone: StatusTone };
}

/** One quantity field: a service line of the task's order, or the task's single count. */
export interface QuantityField {
  label: string;
  helper: string | null;
}

export interface SubmitViewModel {
  state: SubmitState;
  task: Task | null;
  photoUri: string | null;
  photoSubtitle: string;
  /** The order (or sample) number for the summary tile. */
  orderLabel: string;
  dueLabel: string;
  /** In the order of `lines` in the form values. */
  quantityFields: QuantityField[];
  control: Control<SubmitFormInput, unknown, SubmitFormValues>;
  noteMaxLength: number;
  isSubmitting: boolean;
  /** False while saving and on the success screen: back must not return to a sent form. */
  canLeave: boolean;
  submitError: string | null;
  isOnline: boolean;
  syncPill: SyncPillState;
  result: SubmissionResult | null;
  submit: () => void;
  /** "Next" on a quantity field: the next quantity, then the note. */
  focusAfterLine: (index: number) => void;
  changePhoto: () => void;
  takePhoto: () => void;
  goBack: () => void;
  openSyncCenter: () => void;
  viewTask: () => void;
  backToTasks: () => void;
}

/** What was sent, kept so the success screen never depends on the task staying in the list. */
interface SubmittedWork {
  submissionId: string;
  quantity: number;
  taskTitle: string;
}

const SINGLE_COUNT_HELPER = 'Pieces finished and signed off on the tally sheet.';
const SAMPLE_COUNT_HELPER = 'Pieces finished for this sample.';

/** A field per assigned service line of the order, or one field for a sample job or a single-line task. */
function quantityFieldsFor(task: Task | null): QuantityField[] {
  const lines = task?.workLines ?? [];
  if (lines.length === 0) {
    return [
      {
        label: 'Pieces done',
        helper: task?.type === 'SAMPLE' ? SAMPLE_COUNT_HELPER : SINGLE_COUNT_HELPER,
      },
    ];
  }
  const formatLabel = (line: (typeof lines)[number]) => {
    const parts = [line.serviceName, line.garmentDescription].filter(
      (part, index, all): part is string => part !== null && all.indexOf(part) === index,
    );
    return parts.length > 0 ? `${parts.join(' · ')} (Pieces accepted)` : 'Pieces done';
  };
  return lines.map((line) => ({
    label: formatLabel(line),
    helper: lines.length === 1 ? SINGLE_COUNT_HELPER : null,
  }));
}

/**
 * The quantities as queue items: one per catalog line. A sample job, or an order task without
 * catalog lines, sends its single count instead (an empty list).
 */
function toSubmissionItems(task: Task, values: SubmitFormValues): SubmissionItem[] {
  if (task.type === 'SAMPLE') return [];
  return task.workLines.map((line, index) => ({
    serviceId: line.serviceId,
    orderLineId: line.orderLineId,
    serviceName: line.serviceName,
    garmentDescription: line.garmentDescription,
    quantity: values.lines[index]?.quantity ?? 0,
  }));
}

/** The pill under the success mark follows the upload live, until the server confirms it. */
function resultBadge(upload: TaskUploadInfo | null, isOnline: boolean): SubmissionResult['badge'] {
  if (upload === null) return { label: 'Synced', tone: 'success' };
  if (upload.status === 'failed') return { label: 'Upload failed', tone: 'danger' };
  if (upload.status === 'uploading') {
    return { label: `Uploading ${Math.round((upload.progress ?? 0) * 100)}%`, tone: 'warning' };
  }
  return isOnline
    ? { label: 'Waiting to upload', tone: 'warning' }
    : { label: 'Queued · uploads when online', tone: 'warning' };
}

/**
 * The submit screen (brief §13): photo, quantities and note, then the success screen. Submitting
 * saves the work on the device and starts the upload; it never waits for the network.
 */
export function useSubmitViewModel(
  taskId: string,
  photoParam: string | undefined,
): SubmitViewModel {
  const task = useTask(taskId);
  const today = useToday();
  const isOnline = useIsOnline();
  const syncPill = useSyncPill();
  const isSaving = useRef(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<SubmittedWork | null>(null);
  const upload = useUploadInfo(submitted?.submissionId ?? null);
  const quantityFields = quantityFieldsFor(task);
  const lineCount = quantityFields.length;
  const { control, handleSubmit, setFocus, getValues, reset } = useForm<
    SubmitFormInput,
    unknown,
    SubmitFormValues
  >({
    resolver: zodResolver(submitFormSchema),
    defaultValues: emptySubmitForm(lineCount),
  });

  // The task can arrive after the first render (cache restore): match the fields to its lines.
  useEffect(() => {
    if (getValues('lines').length !== lineCount) {
      reset({ ...emptySubmitForm(lineCount), note: getValues('note') });
    }
  }, [getValues, lineCount, reset]);

  const isSample = task?.type === 'SAMPLE';
  const requiresPhoto = !isSample;
  const photoUri = !isSample && photoParam && isCapturedPhotoUri(photoParam) ? photoParam : null;
  const isDone = submitted !== null;
  const canLeave = !isDone && !isSubmitting;

  // Android back: ignored while saving; on the success screen it opens the task, like "View task".
  useFocusEffect(
    useCallback(() => {
      if (canLeave) return undefined;
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        if (isDone) router.dismissAll();
        return true;
      });
      return () => {
        subscription.remove();
      };
    }, [canLeave, isDone]),
  );

  let state: SubmitState;
  if (isDone) state = 'submitted';
  else if (!task || !canSubmitTaskOn(task, today)) state = 'unavailable';
  else if (requiresPhoto && !photoUri) state = 'missingPhoto';
  else state = 'form';

  const save = async (values: SubmitFormValues): Promise<void> => {
    if (!task || (requiresPhoto && !photoUri) || isSaving.current) return;
    isSaving.current = true;
    setIsSubmitting(true);
    setSubmitError(null);
    try {
      const quantity = totalPieces(values);
      const submissionId = await enqueueSubmission({
        taskId,
        taskTitle: task.title,
        taskDueDate: task.dueDate,
        photoUri: isSample ? null : photoUri,
        items: toSubmissionItems(task, values),
        quantity,
        note: values.note,
      });
      setSubmitted({ submissionId, quantity, taskTitle: task.title });
    } catch (error) {
      logger.error('A submission could not be saved on the device', error, { taskId });
      setSubmitError(SAVE_FAILED);
    } finally {
      isSaving.current = false;
      setIsSubmitting(false);
    }
  };

  const dueLabel = task ? formatCalendarDate(task.dueDate, today) : '';
  const result: SubmissionResult | null = submitted
    ? {
        title: 'Work submitted',
        lines: isSample
          ? [`${submitted.taskTitle} · ${formatCount(submitted.quantity)} ${WORK_UNIT}`]
          : [
              `${submitted.taskTitle} · ${formatCount(submitted.quantity)} ${WORK_UNIT}`,
              'The tally sheet photo is attached.',
            ],
        badge: resultBadge(upload, isOnline),
      }
    : null;

  return {
    state,
    task,
    photoUri,
    photoSubtitle: `Tally sheet · ${dueLabel}`,
    orderLabel: task?.orderNumber ?? '—',
    dueLabel,
    quantityFields,
    control,
    noteMaxLength: NOTE_MAX_LENGTH,
    isSubmitting,
    canLeave,
    submitError,
    isOnline,
    syncPill,
    result,
    submit: () => {
      // Built at press time: `save` reads a ref, which must not happen during render.
      void handleSubmit(save)();
    },
    focusAfterLine: (index) => {
      if (index + 1 < lineCount) setFocus(`lines.${index + 1}.quantity`);
      else setFocus('note');
    },
    changePhoto: () => {
      // Back to the photo preview, where it can be retaken.
      if (router.canGoBack()) router.back();
    },
    takePhoto: () => {
      router.replace({ pathname: '/capture/[id]', params: { id: taskId } });
    },
    goBack: () => {
      if (router.canGoBack()) router.back();
      else router.replace({ pathname: '/tasks/[id]', params: { id: taskId } });
    },
    openSyncCenter: () => {
      router.push('/sync');
    },
    viewTask: () => {
      // Camera and submit sit above the tabs, and the task detail is still open in the Tasks tab.
      router.dismissAll();
    },
    backToTasks: () => {
      router.dismissAll();
      router.navigate('/tasks');
    },
  };
}

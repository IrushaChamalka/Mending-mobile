import { resolveMediaUrl } from '@/shared/api/mediaUrl';
import { toCalendarDate } from '@/shared/utils/date';

import type { Task, TaskAllowance, TaskWorkItem, TaskWorkLine } from '../types';

import type { AssignmentItemDto, CatalogOptionDto, MyTaskDto, SampleLineDto } from './dto';

const PLACEHOLDER_GARMENT_DESCRIPTIONS = new Set([
  'batch production mending',
  'multi-catalog order task',
  'sample piece',
]);

function textOrNull(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function garmentDescriptionOrNull(value: string | null | undefined): string | null {
  const trimmed = textOrNull(value);
  if (!trimmed) return null;
  return PLACEHOLDER_GARMENT_DESCRIPTIONS.has(trimmed.toLowerCase()) ? null : trimmed;
}

function toWorkLine(option: CatalogOptionDto): TaskWorkLine {
  return {
    orderLineId: option.orderLineId,
    serviceId: option.serviceId,
    serviceName: textOrNull(option.serviceName),
    garmentDescription: garmentDescriptionOrNull(option.garmentDescription),
    unitRate: option.unitRate ?? null,
  };
}

function itemToWorkItem(item: AssignmentItemDto): TaskWorkItem {
  return {
    id: item.id,
    serviceName: textOrNull(item.serviceName),
    garmentDescription: garmentDescriptionOrNull(item.garmentDescription),
    quantity: item.acceptedQuantity,
    amount: item.earnedAmount ?? null,
  };
}

function sampleLineToWorkItem(line: SampleLineDto): TaskWorkItem {
  return {
    id: line.id,
    serviceName: textOrNull(line.serviceName),
    garmentDescription: null,
    quantity: line.acceptedQuantity,
    amount: null,
  };
}

function toAllowance(dto: MyTaskDto['dailyExpense']): TaskAllowance | null {
  if (!dto) return null;
  return {
    amount: dto.amount,
    currency: dto.currency,
    status: dto.status,
    givenAt: dto.givenAt ?? null,
  };
}

export function toTask(dto: MyTaskDto): Task {
  const line = dto.orderLine;
  const type = dto.taskType ?? 'ORDER';
  const isSubmitted = Boolean(dto.submittedAt);
  const serviceName = textOrNull(line.serviceName);
  const garmentDescription = garmentDescriptionOrNull(line.garmentDescription);
  const showPrice = dto.showPriceOnMobile !== false;
  const workItems =
    type === 'SAMPLE'
      ? (dto.lines ?? []).map(sampleLineToWorkItem)
      : (dto.items ?? []).map(itemToWorkItem);

  return {
    id: dto.assignmentId,
    type,
    title: serviceName ?? garmentDescription ?? 'Task',
    garment: {
      description: garmentDescription,
      color: textOrNull(line.color),
      size: textOrNull(line.size),
      styleNumber: textOrNull(line.styleNumber),
    },
    status: dto.status,
    dueDate: toCalendarDate(dto.assignmentDate),
    latestSubmission:
      isSubmitted && dto.submittedAt
        ? {
            photoUrl: resolveMediaUrl(dto.customerSignatureUrl),
            note: textOrNull(dto.notes),
            submittedAt: dto.submittedAt,
            quantity: dto.acceptedQuantity,
          }
        : null,
    review:
      dto.status === 'REVIEWED' || dto.reviewedAt
        ? {
            reviewedAt: dto.reviewedAt ?? null,
            notes: textOrNull(dto.reviewNotes),
            acceptedQuantity: dto.acceptedQuantity,
          }
        : null,
    instructions: isSubmitted ? null : textOrNull(dto.notes),
    serviceName,
    orderNumber: textOrNull(dto.orderNumber),
    productionNumber: textOrNull(dto.prdNumber),
    customerName: textOrNull(dto.customerName),
    location: textOrNull(dto.location),
    acceptedAt: dto.acceptedAt ?? null,
    payout: {
      unitRate: showPrice ? (dto.unitRate ?? line.unitRate ?? null) : null,
      accepted: showPrice ? (dto.acceptedPayout ?? null) : null,
    },
    rejectionReason: textOrNull(dto.rejectionReason),
    workLines: type === 'SAMPLE' ? [] : (dto.catalogOptions ?? []).map(toWorkLine),
    workItems,
    allowance: type === 'SAMPLE' && !showPrice ? null : toAllowance(dto.dailyExpense),
  };
}

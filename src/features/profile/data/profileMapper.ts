import { resolveMediaUrl } from '@/shared/api/mediaUrl';

import { accountNumberLast4 } from '../domain/profileRules';
import type { Profile, Team } from '../types';

import type { EmployeeGroupDto, ProfileDto } from './dto';

function textOrNull(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

export function toProfile(dto: ProfileDto): Profile {
  return {
    id: dto.id,
    employeeId: textOrNull(dto.userId),
    name: textOrNull(dto.name),
    phone: textOrNull(dto.phone),
    imageUrl: resolveMediaUrl(dto.imageUrl),
    age: dto.age ?? null,
    gender: textOrNull(dto.gender),
    email: textOrNull(dto.email),
    nic: textOrNull(dto.nic),
    bank: textOrNull(dto.bank),
    branch: textOrNull(dto.branch),
    accHolder: textOrNull(dto.accHolder),
    accountNumberLast4: accountNumberLast4(dto.accNumber),
  };
}

export function toTeam(dto: EmployeeGroupDto): Team {
  return {
    id: dto.id,
    name: dto.name.trim() || 'Team',
    supervisorName: textOrNull(dto.supervisor?.name),
  };
}

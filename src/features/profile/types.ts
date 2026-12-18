/** The signed-in user's details from the profile endpoint (API_CONTRACT §4). */
export interface Profile {
  /** Backend uuid. */
  id: string;
  /** Human-readable employee ID such as "user00006". */
  employeeId: string | null;
  /** Null when the account has no name on record. */
  name: string | null;
  phone: string | null;
  imageUrl: string | null;
  age: number | null;
  /** As stored, e.g. "Male" (seed data) or "MALE" (set from the app). */
  gender: string | null;
  email: string | null;
  nic: string | null;
  /** Bank details payouts go to (backend dev). */
  bank: string | null;
  branch: string | null;
  accHolder: string | null;
  /**
   * The last 4 digits of the account number. The full number the backend sends is dropped in the
   * mapper, so it is never held in memory or in the persisted cache.
   */
  accountNumberLast4: string | null;
}

/** A team (group) the employee belongs to, and its supervisor (GET /employee/groups). */
export interface Team {
  id: string;
  name: string;
  supervisorName: string | null;
}

/**
 * What PATCH /employee/profile takes (backend dev UpdateOwnProfileDto). Never the phone: the
 * backend refuses it. An empty string or null clears a field.
 */
export interface UpdateProfileInput {
  name?: string;
  age?: number | null;
  gender?: string;
  email?: string;
  nic?: string;
  imageUrl?: string;
  bank?: string;
  branch?: string;
  accHolder?: string;
  accNumber?: string;
}

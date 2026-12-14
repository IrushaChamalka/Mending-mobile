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
  /** As the admin typed it, e.g. "Male". */
  gender: string | null;
  email: string | null;
  nic: string | null;
  bank: string | null;
  branch: string | null;
  accHolder: string | null;
  accNumber: string | null;
}

/**
 * Editable profile and bank fields sent to PATCH /employee/profile or /supervisor/profile.
 * Intentionally excludes `phone` — users cannot change their mobile number.
 */
export interface UpdateProfileInput {
  name?: string;
  age?: number;
  gender?: string;
  email?: string;
  nic?: string;
  bank?: string;
  branch?: string;
  accHolder?: string;
  accNumber?: string;
}

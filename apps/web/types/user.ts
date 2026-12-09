export type UserRole = "SYSTEM_ADMIN" | "TEACHER" | "RESIDENT" | "STUDENT";

export interface User {
  id: string;
  code?: string | null;
  email: string;
  full_name: string;
  role: UserRole;
  avatar_url?: string | null;
  is_active: boolean;
  has_password?: boolean;
  specialty_code?: string | null;
}

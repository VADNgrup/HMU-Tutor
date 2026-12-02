import { fetchApi } from "@/lib/api-client";
import { User } from "@/types/user";

export async function getCurrentUser(): Promise<User> {
  return fetchApi<User>("/api/v1/users/me");
}

export async function login(username: string, password: string): Promise<any> {
  return fetchApi("/api/v1/auth/login", {
    method: "POST",
    body: JSON.stringify({ username, password }),
  });
}

export async function changePassword(
  current_password: string,
  new_password: string
): Promise<{ message: string }> {
  return fetchApi<{ message: string }>("/api/v1/auth/change-password", {
    method: "POST",
    body: JSON.stringify({ current_password, new_password }),
  });
}

export async function logout(): Promise<{ message: string }> {
  return fetchApi<{ message: string }>("/api/v1/auth/logout", {
    method: "POST",
  });
}

export async function updateProfile(data: {
  full_name?: string;
  avatar_url?: string;
  specialty_code?: string | null;
}): Promise<User> {
  return fetchApi<User>("/api/v1/users/me", {
    method: "PATCH",
    body: JSON.stringify(data),
  });
}

export interface SpecialtyItem {
  id: string;
  code: string;
  name: string;
  description?: string;
}

export async function getSpecialties(): Promise<SpecialtyItem[]> {
  return fetchApi<SpecialtyItem[]>("/api/v1/specialties");
}

export function getGoogleOAuthUrl(): string {
  const clientId =
    process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ||
    "333831660438-kqmlkbrfsoihfpk7a7hdhs2hn9b6qo2j.apps.googleusercontent.com";
  const webOrigin =
    typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";
  const redirectUri =
    process.env.NEXT_PUBLIC_GOOGLE_REDIRECT_URI ||
    `${webOrigin}/api/v1/auth/sso/callback`;
  const scope = "openid email profile";

  const params = new URLSearchParams({
    response_type: "code",
    client_id: clientId,
    redirect_uri: redirectUri,
    scope: scope,
    access_type: "offline",
    prompt: "consent",
  });

  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

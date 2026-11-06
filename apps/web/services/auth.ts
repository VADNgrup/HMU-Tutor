import { fetchApi } from "@/lib/api-client";
import { User } from "@/types/user";

export async function getCurrentUser(): Promise<User> {
  return fetchApi<User>("/api/v1/users/me");
}

export async function logout(): Promise<{ message: string }> {
  return fetchApi<{ message: string }>("/api/v1/auth/logout", {
    method: "POST",
  });
}

export function getGoogleOAuthUrl(): string {
  const clientId =
    process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ||
    "333831660438-kqmlkbrfsoihfpk7a7hdhs2hn9b6qo2j.apps.googleusercontent.com";
  const redirectUri =
    process.env.NEXT_PUBLIC_GOOGLE_REDIRECT_URI ||
    "http://localhost:8000/api/v1/auth/sso/callback";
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

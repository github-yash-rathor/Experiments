const TOKEN_KEY = "sealed-secrets-app-token";
const CONTEXT_KEY = "sealed-secrets-last-context";

export function getStoredToken(): string {
  if (typeof window === "undefined") return "";
  return sessionStorage.getItem(TOKEN_KEY) ?? "";
}

export function setStoredToken(token: string) {
  sessionStorage.setItem(TOKEN_KEY, token);
}

export function clearStoredToken() {
  sessionStorage.removeItem(TOKEN_KEY);
}

export function getStoredContext(): string {
  if (typeof window === "undefined") return "";
  return localStorage.getItem(CONTEXT_KEY) ?? "";
}

export function setStoredContext(context: string) {
  localStorage.setItem(CONTEXT_KEY, context);
}

export function apiHeaders(): HeadersInit {
  const token = getStoredToken();
  return token ? { "X-App-Token": token } : {};
}

export async function apiFetch(
  input: string,
  init: RequestInit = {},
): Promise<Response> {
  const headers = new Headers(init.headers);
  const token = getStoredToken();
  if (token) headers.set("X-App-Token", token);
  return fetch(input, { ...init, headers });
}

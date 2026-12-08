import { FrappeApp } from "frappe-js-sdk";
import type { AxiosError } from "axios";
import { looksLikeSessionExpired } from "./errors";

export function createFrappeClient(baseUrl: string = import.meta.env?.VITE_FRAPPE_BASE_URL ?? '') {
  return new FrappeApp(baseUrl);
}

const frappe = createFrappeClient();

// --- Central session-expiry handling ---------------------------------------
// One response interceptor on the SDK's axios instance covers `call`, `db`,
// `auth` and `file`. A 401/403 only triggers a redirect to the login page when
// the session is really gone (user is Guest); ordinary PermissionErrors for a
// logged-in user pass through untouched so callers keep their own handling.
const SESSION_CHECK_PATH = "/api/method/frappe.auth.get_logged_user";
const AUTH_PATHS = ["frappe.auth.get_logged_user", "/api/method/login", "/api/method/logout"];
let redirectingToLogin = false;

function isOnLoginPage(): boolean {
  return window.location.pathname.replace(/\/+$/, "").endsWith("/login");
}

async function isGuestSession(): Promise<boolean> {
  try {
    const res = await frappe.axios.get(SESSION_CHECK_PATH);
    const user = res?.data?.message;
    return !user || user === "Guest";
  } catch (e) {
    const status = (e as AxiosError)?.response?.status;
    return status === 401 || status === 403;
  }
}

export function redirectToLogin(): void {
  if (redirectingToLogin || typeof window === "undefined" || isOnLoginPage()) return;
  redirectingToLogin = true;
  const here = window.location.pathname + window.location.search + window.location.hash;
  window.location.href = `/login?redirect-to=${encodeURIComponent(here)}`;
}

frappe.axios.interceptors.response.use(undefined, async (error: AxiosError) => {
  const status = error?.response?.status;
  const url = error?.config?.url ?? "";
  if (
    (status === 401 || status === 403) &&
    typeof window !== "undefined" &&
    !AUTH_PATHS.some((p) => url.includes(p))
  ) {
    // Strong textual hint skips the check; otherwise confirm the user really is
    // Guest so a plain PermissionError for a logged-in user is left alone.
    if (looksLikeSessionExpired(error.response?.data) || (await isGuestSession())) {
      redirectToLogin();
    }
  }
  return Promise.reject(error);
});
const frappeCall = frappe.call();

export interface CallFunction {
  <T = unknown>(path: string, params?: object): Promise<T>;
  get<T = unknown>(path: string, params?: object): Promise<T>;
  post<T = unknown>(path: string, params?: object): Promise<T>;
  put<T = unknown>(path: string, params?: object): Promise<T>;
  delete<T = unknown>(path: string, params?: object): Promise<T>;
}

export interface FrappeResponse<T> {
  message: T;
}

const callImpl = Object.assign(
  <T = unknown>(path: string, params?: object) => frappeCall.post<T>(path, params),
  {
    get: <T = unknown>(path: string, params?: object) => frappeCall.get<T>(path, params),
    post: <T = unknown>(path: string, params?: object) => frappeCall.post<T>(path, params),
    put: <T = unknown>(path: string, params?: object) => frappeCall.put<T>(path, params),
    delete: <T = unknown>(path: string, params?: object) => frappeCall.delete<T>(path, params),
  }
);

export const call: CallFunction = callImpl;
export const db = frappe.db();
export const auth = frappe.auth();

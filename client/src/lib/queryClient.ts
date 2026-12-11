import { QueryClient, QueryFunction } from "@tanstack/react-query";
import { withTimeZoneParam } from "./timeZone";
import { Capacitor } from "@capacitor/core";
import { Preferences } from "@capacitor/preferences";

// Production API URL for native apps (when UI is bundled locally)
const PRODUCTION_API_URL = "https://api.rudeboxreminders.com";

// Parses the { error, code } JSON body that server error responses send back.
// apiRequest() below wraps failures as `Error(\`HTTP ${status}: ${body}\`)`, so
// the JSON payload doesn't start at character 0 — this finds it regardless.
// Single source of truth: previously this was copy-pasted per-component,
// which is exactly the kind of duplication that causes future edits to only
// land in one of the copies.
export function parseApiError(message: string): { error?: string; code?: string } | null {
  try {
    const jsonStart = message.indexOf('{');
    if (jsonStart === -1) return null;
    return JSON.parse(message.slice(jsonStart));
  } catch {
    return null;
  }
}

// Token storage key
const AUTH_TOKEN_KEY = "rude_reminders_auth_token";

// In-memory cache for fast synchronous access
let cachedToken: string | null = null;

// Initialize token from persistent storage (call on app start)
export async function initAuthToken(): Promise<string | null> {
  if (Capacitor.isNativePlatform()) {
    try {
      const { value } = await Preferences.get({ key: AUTH_TOKEN_KEY });
      cachedToken = value;
      console.log("🔑 Auth token loaded from native storage:", cachedToken ? "exists" : "none");
      return cachedToken;
    } catch (error) {
      console.error("Error loading auth token:", error);
      return null;
    }
  } else {
    cachedToken = localStorage.getItem(AUTH_TOKEN_KEY);
    return cachedToken;
  }
}

// Store auth token (async for native, sync for web)
// Wipe every cached query (memory + the copy saved on disk) so one account's
// reminders/analytics can never show while another account is signed in.
async function wipeCachedUserData(): Promise<void> {
  try {
    queryClient.clear();
    const { queryPersister } = await import("./queryPersister");
    await queryPersister.removeClient();
  } catch (error) {
    console.error("Error clearing cached data:", error);
  }
}

export async function setAuthToken(token: string): Promise<void> {
  // Different token = different sign-in (possibly another account): start clean
  if (cachedToken && cachedToken !== token) await wipeCachedUserData();
  cachedToken = token;
  if (Capacitor.isNativePlatform()) {
    try {
      await Preferences.set({ key: AUTH_TOKEN_KEY, value: token });
      console.log("🔑 Auth token saved to native storage");
    } catch (error) {
      console.error("Error saving auth token:", error);
    }
  } else {
    localStorage.setItem(AUTH_TOKEN_KEY, token);
  }
}

// Get stored auth token (synchronous from cache)
export function getAuthToken(): string | null {
  return cachedToken;
}

// Clear auth token (on logout)
export async function clearAuthToken(): Promise<void> {
  cachedToken = null;
  await wipeCachedUserData();
  if (Capacitor.isNativePlatform()) {
    try {
      await Preferences.remove({ key: AUTH_TOKEN_KEY });
      console.log("🔑 Auth token cleared from native storage");
    } catch (error) {
      console.error("Error clearing auth token:", error);
    }
  } else {
    localStorage.removeItem(AUTH_TOKEN_KEY);
  }
}

// Get the base URL for API calls - production URL for native, relative for web
export function getApiBaseUrl(): string {
  if (Capacitor.isNativePlatform()) {
    return PRODUCTION_API_URL;
  }
  return ""; // Relative URLs for web development
}

// Helper to get full API URL for any path
export function getFullApiUrl(path: string): string {
  return path.startsWith('/') ? `${getApiBaseUrl()}${path}` : path;
}

// Get auth headers (include token if available)
function getAuthHeaders(): Record<string, string> {
  const headers: Record<string, string> = {};
  const token = getAuthToken();
  if (token) headers['Authorization'] = `Bearer ${token}`;
  try {
    const dev = localStorage.getItem('dev_space_session');
    if (dev) headers['X-Dev-Session'] = dev; // Developer Space key — checked by the server
  } catch { /* storage unavailable */ }
  return headers;
}

async function throwIfResNotOk(res: Response) {
  if (!res.ok) {
    const text = (await res.text()) || res.statusText;
    throw new Error(`${res.status}: ${text}`);
  }
}

/** Options for apiRequest: like fetch's, but `body` may also be a plain object (sent as JSON). */
export type ApiRequestOptions = Omit<RequestInit, 'body'> & { body?: BodyInit | Record<string, unknown> | unknown[] | null };

export async function apiRequest(url: string, options?: ApiRequestOptions) {
  // Prepend base URL for native platforms
  // (?tz= tells the server the user's time zone — see lib/timeZone.ts)
  const fullUrl = withTimeZoneParam(url.startsWith('/') ? `${getApiBaseUrl()}${url}` : url);
  console.log('apiRequest fullUrl:', fullUrl);
  
  // A Blob / FormData body (a file upload) is sent as is; the caller sets its Content-Type if needed.
  const binaryBody = typeof Blob !== 'undefined' && (options?.body instanceof Blob || options?.body instanceof FormData);
  const fetchOptions: RequestInit = {
    ...(options as RequestInit),
    headers: {
      ...(binaryBody ? {} : { 'Content-Type': 'application/json' }),
      ...getAuthHeaders(),
      ...options?.headers,
    },
    credentials: 'include', // Keep cookies for web
  };

  // Stringify body if it's an object
  if (options?.body && typeof options.body === 'object' && !binaryBody) {
    fetchOptions.body = JSON.stringify(options.body);
  }

  const response = await fetch(fullUrl, fetchOptions);
  const contentType = response.headers.get('content-type') || '';

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    console.error('apiRequest error:', response.status, text.slice(0, 200));
    throw new Error(`HTTP ${response.status}: ${text.slice(0, 200) || response.statusText}`);
  }

  // Handle 204 No Content responses (e.g., DELETE requests)
  if (response.status === 204) {
    return null;
  }

  // Only parse JSON if response is JSON
  if (contentType.includes('application/json')) {
    return response.json();
  } else {
    const text = await response.text();
    console.error('Non-JSON response:', text.slice(0, 200));
    throw new Error(`Non-JSON response: ${text.slice(0, 200)}`);
  }
}

type UnauthorizedBehavior = "returnNull" | "throw";
export const getQueryFn: <T>(options: {
  on401: UnauthorizedBehavior;
}) => QueryFunction<T> =
  ({ on401: unauthorizedBehavior }) =>
  async ({ queryKey }) => {
    const path = queryKey.join("/") as string;
    const fullUrl = withTimeZoneParam(path.startsWith('/') ? `${getApiBaseUrl()}${path}` : path);
    const res = await fetch(fullUrl, {
      credentials: "include",
      cache: "no-store", // Prevent Android WebView from serving stale cached responses
      headers: getAuthHeaders(),
    });

    if (unauthorizedBehavior === "returnNull" && res.status === 401) {
      return null;
    }

    await throwIfResNotOk(res);
    return await res.json();
  };

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      queryFn: getQueryFn({ on401: "throw" }),
      refetchInterval: false,
      refetchOnWindowFocus: false,
      staleTime: Infinity,
      retry: false,
      // Cache is now persisted to disk (see queryPersister.ts / App.tsx) so a
      // cold app launch can paint instantly from last session's data instead
      // of waiting on the network. gcTime controls how long an unobserved
      // query is kept in memory before eviction — it needs to comfortably
      // exceed the persister's maxAge, or data can be garbage-collected
      // before (or instead of) being written to disk. Bumped from the
      // default 5 minutes to a week to match.
      gcTime: 1000 * 60 * 60 * 24 * 7,
    },
    mutations: {
      retry: false,
    },
  },
});

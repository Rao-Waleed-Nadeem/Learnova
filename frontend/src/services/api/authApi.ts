/**
 * Authentication and User Profile API Client.
 * Communicates with backend endpoints (/api/v1/auth/*, /api/v1/users/*).
 * Automatically passes `credentials: 'include'` for HttpOnly refresh cookie management.
 */

import type { StudentUser } from '../../types/index.ts';

export interface UserProfileResponse {
  id: string;
  user_id: string;
  bio?: string | null;
  department?: string | null;
  avatar_url?: string | null;
  preferences?: Record<string, any> | null;
  created_at: string;
  updated_at: string;
}

export interface UserResponse {
  id: string;
  email: string;
  full_name: string;
  role: 'student' | 'teacher' | 'administrator';
  is_active: boolean;
  created_at: string;
  profile?: UserProfileResponse | null;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
  user?: UserResponse;
}

export interface TokenRefreshResponse {
  access_token: string;
  token_type: string;
}

export interface UserRegisterRequest {
  email: string;
  password: string;
  full_name: string;
}

export interface UserLoginRequest {
  email: string;
  password: string;
}

export interface GoogleAuthRequest {
  credential: string;
  email?: string;
  full_name?: string;
  avatar_url?: string;
}

export interface PasswordChangeRequest {
  current_password: string;
  new_password: string;
}

export interface UserProfileUpdateRequest {
  full_name?: string;
  bio?: string;
  department?: string;
  avatar_url?: string;
}

export interface MessageResponse {
  message: string;
}

const API_BASE = '/api/v1';
export const TOKEN_STORAGE_KEY = 'learnova_access_token';
export const USER_STORAGE_KEY = 'learnova_current_user';

function getLocalStorage(): Storage | null {
  try {
    if (typeof localStorage !== 'undefined') {
      return localStorage;
    }
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
    if (typeof globalThis !== 'undefined' && (globalThis as any).localStorage) {
      return (globalThis as any).localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function getSessionStorage(): Storage | null {
  try {
    if (typeof sessionStorage !== 'undefined') {
      return sessionStorage;
    }
    if (typeof window !== 'undefined' && window.sessionStorage) {
      return window.sessionStorage;
    }
    if (typeof globalThis !== 'undefined' && (globalThis as any).sessionStorage) {
      return (globalThis as any).sessionStorage;
    }
  } catch {
    return null;
  }
  return null;
}

class AuthApiClient {
  private accessToken: string | null = null;
  private persistenceMode: 'local' | 'session' = 'local';
  private refreshPromise: Promise<string> | null = null;
  private sessionEpoch = 0;
  private suppressExpiryNotify = false;
  private expiryListeners: Set<(reason?: string) => void> = new Set();

  constructor() {
    const sess = getSessionStorage();
    const local = getLocalStorage();
    try {
      const sessionToken = sess?.getItem(TOKEN_STORAGE_KEY) || null;
      const localToken = local?.getItem(TOKEN_STORAGE_KEY) || null;
      if (sessionToken) {
        this.accessToken = sessionToken;
        this.persistenceMode = 'session';
      } else if (localToken) {
        this.accessToken = localToken;
        this.persistenceMode = 'local';
      }
    } catch {
      this.accessToken = null;
    }
  }

  public setPersistenceMode(remember: boolean): void {
    this.persistenceMode = remember ? 'local' : 'session';
  }

  public onSessionExpired(listener: (reason?: string) => void): () => void {
    this.expiryListeners.add(listener);
    return () => {
      this.expiryListeners.delete(listener);
    };
  }

  private notifySessionExpired(reason?: string): void {
    this.expiryListeners.forEach((listener) => {
      try {
        listener(reason);
      } catch (err) {
        console.warn('Session expiry listener failed:', err);
      }
    });
  }

  private getActiveStorage(): Storage | null {
    return this.persistenceMode === 'session' ? getSessionStorage() : getLocalStorage();
  }

  private getInactiveStorage(): Storage | null {
    return this.persistenceMode === 'session' ? getLocalStorage() : getSessionStorage();
  }

  public setAccessToken(token: string | null): void {
    this.sessionEpoch += 1;
    this.accessToken = token;
    const active = this.getActiveStorage();
    const inactive = this.getInactiveStorage();
    try {
      if (token) {
        active?.setItem(TOKEN_STORAGE_KEY, token);
        inactive?.removeItem(TOKEN_STORAGE_KEY);
      } else {
        active?.removeItem(TOKEN_STORAGE_KEY);
        inactive?.removeItem(TOKEN_STORAGE_KEY);
      }
    } catch (e) {
      console.warn('Failed to persist access token:', e);
    }
  }

  public getAccessToken(): string | null {
    if (!this.accessToken) {
      const sess = getSessionStorage();
      const local = getLocalStorage();
      try {
        this.accessToken = sess?.getItem(TOKEN_STORAGE_KEY) || local?.getItem(TOKEN_STORAGE_KEY) || null;
      } catch {
        this.accessToken = null;
      }
    }
    return this.accessToken;
  }

  public getStoredUser(): UserResponse | null {
    const sess = getSessionStorage();
    const local = getLocalStorage();
    try {
      const raw = sess?.getItem(USER_STORAGE_KEY) || local?.getItem(USER_STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  public setStoredUser(user: UserResponse | null): void {
    const active = this.getActiveStorage();
    const inactive = this.getInactiveStorage();
    try {
      if (user) {
        active?.setItem(USER_STORAGE_KEY, JSON.stringify(user));
        inactive?.removeItem(USER_STORAGE_KEY);
      } else {
        active?.removeItem(USER_STORAGE_KEY);
        inactive?.removeItem(USER_STORAGE_KEY);
      }
    } catch (e) {
      console.warn('Failed to persist user profile:', e);
    }
  }

  public clearSession(): void {
    this.sessionEpoch += 1;
    this.refreshPromise = null;
    this.accessToken = null;
    for (const store of [getLocalStorage(), getSessionStorage()]) {
      if (!store) continue;
      try {
        store.removeItem(TOKEN_STORAGE_KEY);
        store.removeItem(USER_STORAGE_KEY);
      } catch {
        // Ignore restrictive storage errors
      }
    }
  }

  public async restoreSession(): Promise<UserResponse | null> {
    this.suppressExpiryNotify = true;
    try {
      const token = this.getAccessToken();
      if (token) {
        try {
          const user = await this.getMe();
          this.setStoredUser(user);
          return user;
        } catch {
          // If 401, request() already tried silent refresh.
        }
      }

      // Try silent cookie refresh as fallback
      try {
        const res = await this.refresh();
        if (res?.access_token) {
          this.setAccessToken(res.access_token);
          const user = await this.getMe();
          this.setStoredUser(user);
          return user;
        }
      } catch {
        // Unauthenticated
      }

      this.clearSession();
      return null;
    } finally {
      this.suppressExpiryNotify = false;
    }
  }

  private async fetchWithAuth(path: string, options: RequestInit = {}): Promise<Response> {
    const url = `${API_BASE}${path}`;
    const headers = new Headers(options.headers || {});
    const activeToken = this.getAccessToken();
    const hadAuthToken = Boolean(activeToken || headers.has('Authorization'));
    const requestEpoch = this.sessionEpoch;

    if (activeToken && !headers.has('Authorization')) {
      headers.set('Authorization', `Bearer ${activeToken}`);
    }

    const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
    if (options.body && !isFormData && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }

    const config: RequestInit = {
      ...options,
      headers,
      credentials: 'include',
    };

    let response = await fetch(url, config);

    // Silent refresh on 401 if an authenticated access token expired, except for auth endpoints
    if (
      response.status === 401 &&
      hadAuthToken &&
      !path.includes('/auth/login') &&
      !path.includes('/auth/refresh') &&
      !path.includes('/auth/register') &&
      !path.includes('/auth/logout') &&
      !path.includes('/auth/google')
    ) {
      if (this.sessionEpoch !== requestEpoch) {
        const latestToken = this.getAccessToken();
        if (latestToken) {
          headers.set('Authorization', `Bearer ${latestToken}`);
          response = await fetch(url, { ...config, headers });
        }
      } else {
        if (!this.refreshPromise) {
          const refreshStartEpoch = this.sessionEpoch;
          this.refreshPromise = this.refresh()
            .then((refreshRes) => {
              this.refreshPromise = null;
              if (this.sessionEpoch === refreshStartEpoch) {
                this.setAccessToken(refreshRes.access_token);
                return refreshRes.access_token;
              }
              return this.getAccessToken() || refreshRes.access_token;
            })
            .catch((err) => {
              this.refreshPromise = null;
              if (this.sessionEpoch === refreshStartEpoch) {
                this.clearSession();
                if (!this.suppressExpiryNotify) {
                  this.notifySessionExpired('Your session has expired. Please sign in again.');
                }
              }
              throw err;
            });
        }

        const pendingRefresh = this.refreshPromise;
        const newToken = await pendingRefresh;
        headers.set('Authorization', `Bearer ${newToken}`);
        response = await fetch(url, { ...config, headers });
      }
    }

    if (!response.ok) {
      let errorMessage = `Request failed with status ${response.status}`;
      try {
        const errorData = await response.json();
        if (errorData.detail) {
          errorMessage = typeof errorData.detail === 'string' ? errorData.detail : JSON.stringify(errorData.detail);
        }
      } catch {
        // Fallback to generic message
      }
      throw new Error(errorMessage);
    }

    return response;
  }

  public async request<T>(path: string, options: RequestInit = {}): Promise<T> {
    const response = await this.fetchWithAuth(path, options);

    if (response.status === 204 || response.headers.get('content-length') === '0') {
      return {} as T;
    }

    const text = await response.text();
    if (!text || text.trim() === '') {
      return {} as T;
    }

    return JSON.parse(text);
  }

  public async requestBlob(
    path: string,
    options: RequestInit = {}
  ): Promise<{ blob: Blob; filename: string; contentType: string }> {
    const response = await this.fetchWithAuth(path, options);
    const contentDisposition = response.headers.get('content-disposition') || '';
    let filename = 'resource';
    const utf8Match = contentDisposition.match(/filename\*=UTF-8''([^;\n]+)/i);
    const asciiMatch = contentDisposition.match(/filename="?([^";\n]+)"?/i);
    if (utf8Match && utf8Match[1]) {
      try {
        filename = decodeURIComponent(utf8Match[1].trim());
      } catch {
        filename = utf8Match[1].trim();
      }
    } else if (asciiMatch && asciiMatch[1]) {
      filename = asciiMatch[1].trim();
    }
    const contentType = response.headers.get('content-type') || 'application/octet-stream';
    const blob = await response.blob();
    return { blob, filename, contentType };
  }

  public async register(payload: UserRegisterRequest): Promise<TokenResponse> {
    const data = await this.request<TokenResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    this.refreshPromise = null;
    this.setAccessToken(data.access_token);
    if (data.user) {
      this.setStoredUser(data.user);
    }
    return data;
  }

  public async login(payload: UserLoginRequest): Promise<TokenResponse> {
    const data = await this.request<TokenResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    this.refreshPromise = null;
    this.setAccessToken(data.access_token);
    if (data.user) {
      this.setStoredUser(data.user);
    }
    return data;
  }

  public async loginWithGoogle(payload: GoogleAuthRequest): Promise<TokenResponse> {
    const data = await this.request<TokenResponse>('/auth/google', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    this.refreshPromise = null;
    this.setAccessToken(data.access_token);
    if (data.user) {
      this.setStoredUser(data.user);
    }
    return data;
  }

  public async refresh(): Promise<TokenRefreshResponse> {
    const data = await this.request<TokenRefreshResponse>('/auth/refresh', {
      method: 'POST',
    });
    this.setAccessToken(data.access_token);
    return data;
  }

  public async logout(): Promise<MessageResponse> {
    try {
      const data = await this.request<MessageResponse>('/auth/logout', {
        method: 'POST',
      });
      this.setAccessToken(null);
      this.setStoredUser(null);
      return data;
    } catch (err) {
      this.setAccessToken(null);
      this.setStoredUser(null);
      throw err;
    }
  }

  public async getMe(): Promise<UserResponse> {
    return this.request<UserResponse>('/auth/me', {
      method: 'GET',
    });
  }

  public async updateProfile(payload: UserProfileUpdateRequest): Promise<UserResponse> {
    return this.request<UserResponse>('/users/me', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  public async updatePreferences(preferences: Record<string, any>): Promise<UserResponse> {
    return this.request<UserResponse>('/users/me/preferences', {
      method: 'PUT',
      body: JSON.stringify({ preferences }),
    });
  }

  public async changePassword(payload: PasswordChangeRequest): Promise<MessageResponse> {
    return this.request<MessageResponse>('/users/me/password', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }
}

export const authApi = new AuthApiClient();

export function mapUserResponseToStudentUser(user: UserResponse): StudentUser {
  const initials = user.full_name
    .trim()
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const prefs = user.profile?.preferences || {};

  return {
    id: user.id,
    name: user.full_name,
    email: user.email,
    avatar: user.profile?.avatar_url || initials,
    role: 'student',
    bio: user.profile?.bio || undefined,
    joinDate: user.created_at ? user.created_at.split('T')[0] : new Date().toISOString().split('T')[0],
    preferences: {
      theme: (prefs.theme as 'light' | 'dark' | 'system') || 'system',
      leaderboardOptIn: prefs.leaderboardOptIn !== undefined ? Boolean(prefs.leaderboardOptIn) : true,
      emailNotifications: prefs.emailNotifications !== undefined ? Boolean(prefs.emailNotifications) : true,
    },
  };
}

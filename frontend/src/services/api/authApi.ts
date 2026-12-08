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

class AuthApiClient {
  private accessToken: string | null = null;
  private isRefreshing = false;
  private refreshSubscribers: Array<{
    onSuccess: (token: string) => void;
    onError: (err: unknown) => void;
  }> = [];

  constructor() {
    const store = getLocalStorage();
    if (store) {
      try {
        this.accessToken = store.getItem(TOKEN_STORAGE_KEY);
      } catch {
        this.accessToken = null;
      }
    }
  }

  public setAccessToken(token: string | null): void {
    this.accessToken = token;
    const store = getLocalStorage();
    if (store) {
      try {
        if (token) {
          store.setItem(TOKEN_STORAGE_KEY, token);
        } else {
          store.removeItem(TOKEN_STORAGE_KEY);
        }
      } catch (e) {
        console.warn('Failed to persist access token:', e);
      }
    }
  }

  public getAccessToken(): string | null {
    if (!this.accessToken) {
      const store = getLocalStorage();
      if (store) {
        try {
          this.accessToken = store.getItem(TOKEN_STORAGE_KEY);
        } catch {
          this.accessToken = null;
        }
      }
    }
    return this.accessToken;
  }

  public getStoredUser(): UserResponse | null {
    const store = getLocalStorage();
    if (store) {
      try {
        const raw = store.getItem(USER_STORAGE_KEY);
        return raw ? JSON.parse(raw) : null;
      } catch {
        return null;
      }
    }
    return null;
  }

  public setStoredUser(user: UserResponse | null): void {
    const store = getLocalStorage();
    if (store) {
      try {
        if (user) {
          store.setItem(USER_STORAGE_KEY, JSON.stringify(user));
        } else {
          store.removeItem(USER_STORAGE_KEY);
        }
      } catch (e) {
        console.warn('Failed to persist user profile:', e);
      }
    }
  }

  public clearSession(): void {
    this.setAccessToken(null);
    this.setStoredUser(null);
  }

  public async restoreSession(): Promise<UserResponse | null> {
    const token = this.getAccessToken();
    if (token) {
      try {
        const user = await this.getMe();
        this.setStoredUser(user);
        return user;
      } catch {
        // Token expired and silent refresh inside request() failed or returned 401
        this.setAccessToken(null);
        this.setStoredUser(null);
        return null;
      }
    }

    // Fallback: try silent HttpOnly refresh cookie if no access token was stored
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

    this.setAccessToken(null);
    this.setStoredUser(null);
    return null;
  }

  private onTokenRefreshed(token: string) {
    const subs = this.refreshSubscribers;
    this.refreshSubscribers = [];
    subs.forEach(({ onSuccess }) => onSuccess(token));
  }

  private onTokenRefreshFailed(err: unknown) {
    const subs = this.refreshSubscribers;
    this.refreshSubscribers = [];
    subs.forEach(({ onError }) => onError(err));
  }

  private addRefreshSubscriber(
    onSuccess: (token: string) => void,
    onError: (err: unknown) => void
  ) {
    this.refreshSubscribers.push({ onSuccess, onError });
  }

  private async fetchWithTimeout(
    url: string,
    config: RequestInit,
    timeoutMs = 10000
  ): Promise<Response> {
    if (typeof AbortController === 'undefined' || config.signal) {
      return fetch(url, config);
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetch(url, { ...config, signal: controller.signal });
    } finally {
      clearTimeout(timer);
    }
  }

  public async request<T>(path: string, options: RequestInit = {}): Promise<T> {
    const url = `${API_BASE}${path}`;
    const headers = new Headers(options.headers || {});

    if (this.accessToken && !headers.has('Authorization')) {
      headers.set('Authorization', `Bearer ${this.accessToken}`);
    }

    if (options.body && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }

    const config: RequestInit = {
      ...options,
      headers,
      credentials: 'include',
    };

    let response = await this.fetchWithTimeout(url, config);

    // Silent refresh on 401 if access token expired, except for login/refresh/register/logout calls
    if (
      response.status === 401 &&
      !path.includes('/auth/login') &&
      !path.includes('/auth/refresh') &&
      !path.includes('/auth/register') &&
      !path.includes('/auth/logout')
    ) {
      if (!this.isRefreshing) {
        this.isRefreshing = true;
        try {
          const refreshRes = await this.refresh();
          this.setAccessToken(refreshRes.access_token);
          this.isRefreshing = false;
          this.onTokenRefreshed(refreshRes.access_token);

          const retryHeaders = new Headers(headers);
          retryHeaders.set('Authorization', `Bearer ${refreshRes.access_token}`);
          response = await this.fetchWithTimeout(url, { ...config, headers: retryHeaders });
        } catch (err) {
          this.isRefreshing = false;
          this.setAccessToken(null);
          this.onTokenRefreshFailed(err);
          throw err;
        }
      } else {
        // Wait for the in-flight refresh to finish, then retry once
        response = await new Promise<Response>((resolve, reject) => {
          this.addRefreshSubscriber(
            (newToken) => {
              const retryHeaders = new Headers(headers);
              retryHeaders.set('Authorization', `Bearer ${newToken}`);
              this.fetchWithTimeout(url, { ...config, headers: retryHeaders }).then(resolve, reject);
            },
            (err) => reject(err)
          );
        });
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

    if (response.status === 204 || response.headers.get('content-length') === '0') {
      return {} as T;
    }

    const text = await response.text();
    if (!text || text.trim() === '') {
      return {} as T;
    }

    return JSON.parse(text);
  }

  public async register(payload: UserRegisterRequest): Promise<TokenResponse> {
    const data = await this.request<TokenResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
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

import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environments/environment';
import { Observable, tap, map } from 'rxjs';

interface AuthResponse {
  accessToken: string;
  refreshToken: string;
}

@Injectable({ providedIn: 'root' })
export class Auth {
  private http = inject(HttpClient);

  isLoggedIn = signal(this.hasToken());

  register(email: string, username: string, password: string): Observable<AuthResponse> {
    return this.http
      .post<AuthResponse>(`${environment.apiUrl}/api/auth/register`, { email, username, password })
      .pipe(tap((res) => this.startSession(res)));
  }

  login(username: string, password: string): Observable<AuthResponse> {
    return this.http
      .post<AuthResponse>(`${environment.apiUrl}/api/auth/login`, { username, password })
      .pipe(tap((res) => this.startSession(res)));
  }

  // Signs in (or up) with the ID token from Google's sign-in button.
  loginWithGoogle(idToken: string): Observable<AuthResponse> {
    return this.http
      .post<AuthResponse>(`${environment.apiUrl}/api/auth/google`, { idToken })
      .pipe(tap((res) => this.startSession(res)));
  }

  // Keeps this session going with new tokens (e.g. after a password change),
  // without clearing what is cached for the user.
  replaceTokens(res: AuthResponse): void {
    this.storeTokens(res);
  }

  logout(): void {
    const refreshToken = this.getRefreshToken();
    if (refreshToken) {
      this.http.post(`${environment.apiUrl}/api/auth/logout`, { refreshToken }).subscribe();
    }
    this.clearTokens();
    clearUserCaches();
  }

  refresh(): Observable<string> {
    const refreshToken = this.getRefreshToken();
    return this.http
      .post<AuthResponse>(`${environment.apiUrl}/api/auth/refresh`, { refreshToken })
      .pipe(
        tap((res) => this.storeTokens(res)),
        map((res) => res.accessToken),
      );
  }

  getAccessToken(): string | null {
    return localStorage.getItem('accessToken');
  }

  getRefreshToken(): string | null {
    return localStorage.getItem('refreshToken');
  }

  // A new login may be a different user: drop what the last one had cached.
  private startSession(res: AuthResponse): void {
    clearUserCaches();
    this.storeTokens(res);
  }

  private storeTokens(res: AuthResponse): void {
    localStorage.setItem('accessToken', res.accessToken);
    localStorage.setItem('refreshToken', res.refreshToken);
    // Remembered after logging out, so the login page can say welcome back.
    localStorage.setItem(RETURNING_KEY, '1');
    this.isLoggedIn.set(true);
  }

  private clearTokens(): void {
    localStorage.removeItem('accessToken');
    localStorage.removeItem('refreshToken');
    this.isLoggedIn.set(false);
  }

  private hasToken(): boolean {
    return !!localStorage.getItem('accessToken');
  }
}

// Set once this browser has signed in to Selah.
export const RETURNING_KEY = 'selah.returning';

export function hasSignedInBefore(): boolean {
  try {
    return localStorage.getItem(RETURNING_KEY) === '1';
  } catch {
    return false;
  }
}

// Per-user data kept in the browser for speed (e.g. the library's books).
export const USER_CACHE_KEYS = ['selah.libraryBooks'];

export function clearUserCaches(): void {
  for (const key of USER_CACHE_KEYS) {
    try {
      localStorage.removeItem(key);
    } catch {
      // Nothing cached, or storage unavailable.
    }
  }
}

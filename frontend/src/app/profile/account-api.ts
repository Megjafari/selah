import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import { environment } from '../../environments/environment';
import { Auth } from '../auth/auth';

export interface Account {
  username: string;
  email: string;
  name: string;
  hasPassword: boolean;
  googleLinked: boolean;
}

// The signed-in user's own account: password, Google and deletion.
@Injectable({ providedIn: 'root' })
export class AccountApi {
  private http = inject(HttpClient);
  private auth = inject(Auth);
  private base = `${environment.apiUrl}/api/account`;

  get(): Observable<Account> {
    return this.http.get<Account>(this.base);
  }

  // Signs out other devices; this one continues with the new tokens.
  changePassword(currentPassword: string | null, newPassword: string): Observable<unknown> {
    return this.http
      .put<{ accessToken: string; refreshToken: string }>(`${this.base}/password`, {
        currentPassword,
        newPassword,
      })
      .pipe(tap((tokens) => this.auth.replaceTokens(tokens)));
  }

  linkGoogle(idToken: string): Observable<Account> {
    return this.http.post<Account>(`${this.base}/google`, { idToken });
  }

  unlinkGoogle(): Observable<Account> {
    return this.http.delete<Account>(`${this.base}/google`);
  }

  delete(confirm: { password?: string; confirmUsername?: string }): Observable<void> {
    return this.http.delete<void>(this.base, { body: confirm });
  }
}

import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Auth } from '../auth';
import { environment } from '../../../environments/environment';
import { Logo } from '../../brand/logo';
import { GoogleSignIn } from '../google-sign-in';

@Component({
  selector: 'app-login',
  imports: [RouterLink, Logo, GoogleSignIn],
  templateUrl: './login.html',
  styleUrl: './login.css',
})
export class Login {
  private auth = inject(Auth);
  private router = inject(Router);

  username = signal('');
  password = signal('');
  error = signal('');
  readonly googleEnabled = !!environment.googleClientId;

  onGoogleSignedIn() {
    this.router.navigate(['/']);
  }

  submit() {
    this.auth.login(this.username(), this.password()).subscribe({
      next: () => this.router.navigate(['/']),
      error: () => this.error.set('Invalid username or password'),
    });
  }
}
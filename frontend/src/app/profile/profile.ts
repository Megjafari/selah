import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Auth } from '../auth/auth';
import { BookPicker } from '../book-picker/book-picker';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-profile',
  imports: [RouterLink],
  templateUrl: './profile.html',
  styleUrl: './profile.css',
})
export class Profile {
  private auth = inject(Auth);
  private router = inject(Router);

  isDark = signal(document.documentElement.classList.contains('dark'));

  toggleTheme() {
    const next = !this.isDark();
    this.isDark.set(next);
    localStorage.setItem('theme', next ? 'dark' : 'light');
    document.documentElement.classList.toggle('dark', next);
  }

  logout() {
    this.auth.logout();
    this.router.navigate(['/login']);
  }
}
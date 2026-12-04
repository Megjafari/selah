import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../app.routes';
import { Landing } from './landing';

describe('Landing', () => {
  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [Landing],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter(routes)],
    }).compileComponents();
  });

  it('says what Selah is, with ways to sign up and log in', () => {
    const fixture = TestBed.createComponent(Landing);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('h1')!.textContent).toContain('Read slowly');
    expect(root.querySelectorAll('.feature').length).toBe(6);
    const links = [...root.querySelectorAll('a')].map((a) => a.getAttribute('href'));
    expect(links).toContain('/register');
    expect(links).toContain('/login');
    for (const img of Array.from(root.querySelectorAll('img'))) {
      expect(img.getAttribute('alt')).toBeTruthy();
    }
  });

  it('is the front page for visitors who are not signed in', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/');
    expect(harness.routeNativeElement!.querySelector('app-landing, .landing')).not.toBeNull();
  });

  it('sends signed-in users on to the app', async () => {
    localStorage.setItem('accessToken', 'token');
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/welcome');
    expect(harness.routeNativeElement!.querySelector('.landing')).toBeNull();
  });
});

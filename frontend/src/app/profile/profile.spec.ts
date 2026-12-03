import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { Profile } from './profile';
import { Account } from './account-api';
import { environment } from '../../environments/environment';
import { Confirm } from '../layout/confirm';

describe('Profile settings', () => {
  let http: HttpTestingController;
  const base = `${environment.apiUrl}/api/account`;
  const query = new BehaviorSubject(convertToParamMap({ section: 'account' }));

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [Profile],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { queryParamMap: query } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function create(account: Partial<Account> = {}, section = 'account') {
    query.next(convertToParamMap({ section }));
    const fixture = TestBed.createComponent(Profile);
    fixture.detectChanges();
    http.expectOne(base).flush({
      username: 'anna',
      email: 'anna@example.com',
      name: '',
      hasPassword: true,
      googleLinked: false,
      ...account,
    });
    fixture.detectChanges();
    const submit = (form: HTMLFormElement) =>
      form.dispatchEvent(new Event('submit', { cancelable: true }));
    return { fixture, page: fixture.componentInstance, submit };
  }

  it('shows the account and how it signs in', () => {
    const { fixture } = create({ googleLinked: true });
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('anna@example.com');
    expect(text).toContain('Connected. You can log in with Google.');
  });

  it('changes the password and keeps the session with the new tokens', () => {
    const { fixture, page, submit } = create();
    page.startPassword();
    fixture.detectChanges();
    page.currentPassword.set('old-password');
    page.newPassword.set('new-password');
    page.repeatPassword.set('different');
    const form = () => (fixture.nativeElement as HTMLElement).querySelector('form')!;

    submit(form());
    expect(page.passwordError()).toContain("don't match");

    page.repeatPassword.set('new-password');
    submit(form());
    const req = http.expectOne(`${base}/password`);
    expect(req.request.body).toEqual({
      currentPassword: 'old-password',
      newPassword: 'new-password',
    });
    req.flush({ accessToken: 'new-a', refreshToken: 'new-r' });

    expect(localStorage.getItem('refreshToken')).toBe('new-r');
    expect(page.passwordDone()).toContain('Other devices');
  });

  it('lets a Google-only account set its first password without a current one', () => {
    const { fixture, page, submit } = create({ hasPassword: false, googleLinked: true });
    page.startPassword();
    fixture.detectChanges();
    page.newPassword.set('first-password');
    page.repeatPassword.set('first-password');

    submit((fixture.nativeElement as HTMLElement).querySelector('form')!);
    const req = http.expectOne(`${base}/password`);
    expect(req.request.body.currentPassword).toBeNull();
    req.flush({ accessToken: 'a', refreshToken: 'r' });
    expect(page.account()!.hasPassword).toBe(true);
  });

  it('connects and disconnects Google', async () => {
    const { page } = create();
    vi.spyOn(TestBed.inject(Confirm), 'ask').mockResolvedValue(true);

    page.connectGoogle('google-id-token');
    const link = http.expectOne((r) => r.url === `${base}/google` && r.method === 'POST');
    expect(link.request.body).toEqual({ idToken: 'google-id-token' });
    link.flush({ username: 'anna', email: 'a', name: '', hasPassword: true, googleLinked: true });
    expect(page.account()!.googleLinked).toBe(true);

    await page.disconnectGoogle();
    http
      .expectOne((r) => r.url === `${base}/google` && r.method === 'DELETE')
      .flush({ username: 'anna', email: 'a', name: '', hasPassword: true, googleLinked: false });
    expect(page.account()!.googleLinked).toBe(false);
  });

  it('deletes the account after the password, then signs out', () => {
    const { fixture, page, submit } = create({}, 'danger');
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    page.deleting.set(true);
    fixture.detectChanges();
    page.deleteConfirm.set('my-password');
    fixture.detectChanges();

    const forms = (fixture.nativeElement as HTMLElement).querySelectorAll('form');
    submit(forms[forms.length - 1] as HTMLFormElement);
    const req = http.expectOne((r) => r.url === base && r.method === 'DELETE');
    expect(req.request.body).toEqual({ password: 'my-password' });
    req.flush(null);

    expect(navigate).toHaveBeenCalledWith(['/register']);
    // Logging out tells the API to drop the session.
    http.match(`${environment.apiUrl}/api/auth/logout`).forEach((r) => r.flush(null));
  });

  it('shows why a wrong password stops the deletion, without signing out', () => {
    const { fixture, page, submit } = create({}, 'danger');
    page.deleting.set(true);
    fixture.detectChanges();
    page.deleteConfirm.set('wrong');
    fixture.detectChanges();

    const forms = (fixture.nativeElement as HTMLElement).querySelectorAll('form');
    submit(forms[forms.length - 1] as HTMLFormElement);
    http
      .expectOne((r) => r.url === base && r.method === 'DELETE')
      .flush('Your password is wrong.', { status: 403, statusText: 'Forbidden' });

    expect(page.deleteError()).toBe('Your password is wrong.');
  });

  it('shows one category at a time', () => {
    const { fixture, page } = create({}, 'reading');
    const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(page.section()).toBe('reading');
    expect(text()).toContain("Mark what you've read");
    expect(text()).not.toContain('Password');

    query.next(convertToParamMap({}));
    fixture.detectChanges();
    expect(page.section()).toBe('appearance');
    expect(text()).toContain('Theme');
    expect(text()).not.toContain("Mark what you've read");
  });
});

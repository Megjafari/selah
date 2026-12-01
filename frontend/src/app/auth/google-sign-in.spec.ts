import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { GoogleSignIn } from './google-sign-in';
import { environment } from '../../environments/environment';

describe('GoogleSignIn', () => {
  let http: HttpTestingController;
  let callback: ((response: { credential?: string }) => void) | undefined;
  const original = environment.googleClientId;

  beforeEach(async () => {
    localStorage.clear();
    callback = undefined;
    window.google = {
      accounts: {
        id: {
          initialize: (config) => (callback = config.callback),
          renderButton: (parent) => parent.appendChild(document.createElement('button')),
          disableAutoSelect: () => {},
        },
      },
    };
    await TestBed.configureTestingModule({
      imports: [GoogleSignIn],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    environment.googleClientId = original;
    delete window.google;
    http.verify();
  });

  async function create(clientId: string) {
    environment.googleClientId = clientId;
    const fixture = TestBed.createComponent(GoogleSignIn);
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((r) => setTimeout(r));
    fixture.detectChanges();
    return fixture;
  }

  it('shows nothing while no Google client id is set', async () => {
    const fixture = await create('');
    const el = fixture.nativeElement as HTMLElement;
    expect(el.children.length).toBe(0);
    expect(el.textContent?.trim()).toBe('');
    expect(callback).toBeUndefined();
  });

  it("sends Google's ID token to the API and reports the sign-in", async () => {
    const fixture = await create('123.apps.googleusercontent.com');
    const done = vi.fn();
    fixture.componentInstance.signedIn.subscribe(done);
    expect((fixture.nativeElement as HTMLElement).querySelector('button')).not.toBeNull();

    callback!({ credential: 'google-id-token' });
    const req = http.expectOne(`${environment.apiUrl}/api/auth/google`);
    expect(req.request.body).toEqual({ idToken: 'google-id-token' });
    req.flush({ accessToken: 'access', refreshToken: 'refresh' });

    expect(done).toHaveBeenCalled();
    expect(localStorage.getItem('accessToken')).toBe('access');
  });

  it('shows the reason when the API refuses', async () => {
    const fixture = await create('123.apps.googleusercontent.com');

    callback!({ credential: 'google-id-token' });
    http
      .expectOne(`${environment.apiUrl}/api/auth/google`)
      .flush('Your Google email address is not verified.', {
        status: 401,
        statusText: 'Unauthorized',
      });

    expect(fixture.componentInstance.error()).toBe('Your Google email address is not verified.');
  });
});

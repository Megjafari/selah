import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { Component } from '@angular/core';

@Component({ template: '' })
class Blank {}

const boardRoutes = ['boards', 'boards/:id', 'bible/boards', 'bible/boards/:id'].map((path) => ({
  path,
  component: Blank,
}));
import { BoardDetail } from './board-detail';
import { Layout } from '../layout/layout';

describe('BoardDetail full-screen canvas', () => {
  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [BoardDetail],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter(boardRoutes),
        { provide: ActivatedRoute, useValue: { params: of({ id: '3' }) } },
      ],
    }).compileComponents();
  });

  it('uses the full screen in canvas mode and gives it back when leaving', () => {
    const http = TestBed.inject(HttpTestingController);
    const layout = TestBed.inject(Layout);
    const fixture = TestBed.createComponent(BoardDetail);
    fixture.detectChanges();
    expect(layout.fullBleed()).toBe(false);

    fixture.componentInstance.setView('canvas');
    fixture.detectChanges();
    expect(layout.fullBleed()).toBe(true);
    expect(localStorage.getItem('boardView')).toBe('canvas');

    fixture.componentInstance.setView('list');
    fixture.detectChanges();
    expect(layout.fullBleed()).toBe(false);

    fixture.componentInstance.setView('canvas');
    fixture.detectChanges();
    fixture.destroy();
    expect(layout.fullBleed()).toBe(false);

    http.match(() => true).forEach((req) => req.flush([]));
  });
});

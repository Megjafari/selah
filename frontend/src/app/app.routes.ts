import { inject } from '@angular/core';
import { Params, Router, Routes, UrlTree } from '@angular/router';
import { Login } from './auth/login/login';
import { Landing } from './landing/landing';
import { Auth } from './auth/auth';
import { Register } from './auth/register/register';
import { Reader } from './reader/reader';
import { ReaderHome } from './reader-home/reader-home';
import { BookChapters } from './book-chapters/book-chapters';
import { Notes } from './notes/notes';
import { ReadingHistory } from './reading-history/reading-history';
import { authGuard } from './auth/auth-guard';
import { Home } from './home/home';
import { Profile } from './profile/profile';
import { ReadBooks } from './read-books/read-books';
import { Boards } from './boards/boards';
import { BoardDetail } from './boards/board-detail';
import { BibleBoards } from './boards/bible-boards';
import { WorkspaceHome } from './workspace/workspace-home';
import { ComingSoon, ComingSoonData } from './workspace/coming-soon';
import { Layout, Workspace } from './layout/layout';
import { WORKSPACES } from './layout/workspaces';
import { LibraryHome } from './library/library-home';
import { Plans } from './plans/plans';
import { Highlights } from './highlights/highlights';
import { PlanDetail } from './plans/plan-detail';
import { LibraryDiscover } from './library/library-discover';
import { LibraryBooks } from './library/library-books';
import { LibraryBookPage } from './library/library-book';
import { LibraryBoards } from './library/library-boards';

// route data: `workspace` switches the sidebar to that workspace when the page
// opens. Pages without it (Shared Canvas, Search, Settings) keep the current one.
const bible = { workspace: 'bible' as Workspace };
const library = { workspace: 'library' as Workspace };

function soon(workspace: Workspace | null, comingSoon: ComingSoonData) {
  return {
    component: ComingSoon,
    canActivate: [authGuard],
    data: workspace ? { workspace, comingSoon } : { comingSoon },
  };
}

export const routes: Routes = [
  // Open the workspace used last, or let the user pick one. Visitors who are
  // not signed in see what Selah is first.
  {
    path: '',
    pathMatch: 'full',
    redirectTo: () => {
      if (!inject(Auth).isLoggedIn()) return '/welcome';
      const layout = inject(Layout);
      return layout.hasChosenWorkspace() ? WORKSPACES[layout.workspace()].overview : '/home';
    },
  },
  {
    path: 'welcome',
    component: Landing,
    canActivate: [() => (inject(Auth).isLoggedIn() ? inject(Router).parseUrl('/') : true)],
  },
  { path: 'home', component: WorkspaceHome, canActivate: [authGuard] },
  { path: 'login', component: Login },
  { path: 'register', component: Register },

  // Selah Bible
  { path: 'bible', component: Home, canActivate: [authGuard], data: bible },
  { path: 'bible/plans', component: Plans, canActivate: [authGuard], data: bible },
  { path: 'bible/plans/:id', component: PlanDetail, canActivate: [authGuard], data: bible },
  { path: 'bible/highlights', component: Highlights, canActivate: [authGuard], data: bible },
  { path: 'bible/boards', component: BibleBoards, canActivate: [authGuard], data: bible },
  { path: 'bible/boards/:id', component: BoardDetail, canActivate: [authGuard], data: bible },
  { path: 'reader', component: ReaderHome, canActivate: [authGuard], data: bible },
  { path: 'reader/:book', component: BookChapters, canActivate: [authGuard], data: bible },
  { path: 'reader/:book/:chapter', component: Reader, canActivate: [authGuard], data: bible },
  { path: 'notes', component: Notes, canActivate: [authGuard], data: bible },
  { path: 'history', component: ReadingHistory, canActivate: [authGuard], data: bible },
  { path: 'read-books', component: ReadBooks, canActivate: [authGuard], data: bible },

  // Selah Library
  { path: 'library', component: LibraryHome, canActivate: [authGuard], data: library },
  { path: 'library/books', component: LibraryBooks, canActivate: [authGuard], data: library },
  {
    path: 'library/discover',
    component: LibraryDiscover,
    canActivate: [authGuard],
    data: library,
  },
  // Browse is now a part of Discover; old links keep their filters.
  { path: 'library/browse', redirectTo: ({ queryParams }) => toDiscover(queryParams) },
  {
    path: 'library/books/:id',
    component: LibraryBookPage,
    canActivate: [authGuard],
    data: library,
  },
  { path: 'library/notes', component: Notes, canActivate: [authGuard], data: library },
  {
    path: 'library/notes/canvases',
    component: LibraryBoards,
    canActivate: [authGuard],
    data: { ...library, tab: 'books' },
  },
  {
    path: 'library/notes/boards',
    component: LibraryBoards,
    canActivate: [authGuard],
    data: { ...library, tab: 'boards' },
  },
  // Boards now live under Notes.
  { path: 'library/boards', redirectTo: 'library/notes/canvases', pathMatch: 'full' },
  { path: 'library/boards/:id', component: BoardDetail, canActivate: [authGuard], data: library },

  // Your space: shared by both workspaces
  { path: 'boards', component: Boards, canActivate: [authGuard] },
  { path: 'boards/:id', component: BoardDetail, canActivate: [authGuard] },
  {
    path: 'search',
    ...soon(null, {
      title: 'Search',
      description: 'Search everything at once: Bible notes, book notes, quotes and canvases.',
    }),
  },
  { path: 'settings', component: Profile, canActivate: [authGuard] },
  { path: 'profile', redirectTo: 'settings' },

  { path: '**', redirectTo: '' },
];

function toDiscover(queryParams: Params): UrlTree {
  return inject(Router).createUrlTree(['/library/discover'], {
    queryParams: { category: 'classics', ...queryParams },
  });
}

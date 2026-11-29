import { Routes } from '@angular/router';
import { Login } from './auth/login/login';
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

export const routes: Routes = [
  { path: '', component: Home, canActivate: [authGuard] },
  { path: 'login', component: Login },
  { path: 'register', component: Register },
  { path: 'read-books', component: ReadBooks, canActivate: [authGuard] },
  { path: 'profile', component: Profile, canActivate: [authGuard] },
  { path: 'reader', component: ReaderHome, canActivate: [authGuard] },
  { path: 'reader/:book', component: BookChapters, canActivate: [authGuard] },
  { path: 'reader/:book/:chapter', component: Reader, canActivate: [authGuard] },
  { path: 'notes', component: Notes, canActivate: [authGuard] },
  { path: 'boards', component: Boards, canActivate: [authGuard] },
  { path: 'boards/:id', component: BoardDetail, canActivate: [authGuard] },
  { path: 'history', component: ReadingHistory, canActivate: [authGuard] },
];
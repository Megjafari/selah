import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router, RouterLink } from '@angular/router';
import { environment } from '../../environments/environment';
import { BOOK_NAMES } from '../bible/canon';
import { Logo } from '../brand/logo';
import { BookCover } from '../library/book-cover';
import { LibraryApi, LibraryBook } from '../library/library-api';
import { Layout, Workspace } from '../layout/layout';
import { NavIcon } from '../layout/nav-icon';
import { SETTINGS_ITEM, SPACE_ITEMS, WORKSPACES } from '../layout/workspaces';
import { AccountApi } from '../profile/account-api';
import { PlanEntry, PlansApi, formatReading, statusOf } from '../plans/plans-api';

interface BibleStats {
  wholeBible: { chaptersRead: number; totalChapters: number; chapterPercent: number };
}

// /home: a greeting, the two workspaces with what is going on in each, the
// shared pages, and what "selah" means.
@Component({
  selector: 'app-workspace-home',
  imports: [NavIcon, Logo, BookCover, RouterLink],
  templateUrl: './workspace-home.html',
  styleUrl: './workspace-home.css',
})
export class WorkspaceHome implements OnInit {
  protected layout = inject(Layout);
  private router = inject(Router);
  private http = inject(HttpClient);
  private account = inject(AccountApi);
  private libraryApi = inject(LibraryApi);
  private plans = inject(PlansApi);

  readonly options = [WORKSPACES.bible, WORKSPACES.library];
  readonly shared = [...SPACE_ITEMS, SETTINGS_ITEM];
  // Only mark a card as current once the user has actually picked one.
  readonly chosen = this.layout.hasChosenWorkspace();

  private name = signal('');
  private books = signal<LibraryBook[]>([]);
  private planEntries = signal<PlanEntry[]>([]);
  private stats = signal<BibleStats | null>(null);
  private lastRead = readLastRead();

  greeting = computed(() => {
    const hour = new Date().getHours();
    const part =
      hour < 5
        ? 'Good night'
        : hour < 12
          ? 'Good morning'
          : hour < 18
            ? 'Good afternoon'
            : 'Good evening';
    return this.name() ? `${part}, ${this.name()}` : part;
  });

  readonly today = new Date().toLocaleDateString('en', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });

  // What waits in the Bible: where you stopped, today's plan reading, how far you are.
  bible = computed(() => {
    const lines: { label: string; value: string }[] = [];
    if (this.lastRead) {
      lines.push({
        label: 'Continue',
        value: `${BOOK_NAMES[this.lastRead.book] ?? this.lastRead.book} ${this.lastRead.chapter}`,
      });
    }
    const plan = this.planEntries().find((e) => statusOf(e).today !== null);
    const today = plan ? statusOf(plan).today : null;
    if (plan && today) {
      lines.push({
        label: 'Today',
        value: today.readings.map(formatReading).join(' · ') + (today.done ? ' ✓' : ''),
      });
    }
    const whole = this.stats()?.wholeBible;
    if (whole && whole.chaptersRead > 0) {
      lines.push({
        label: 'Progress',
        value: `${whole.chaptersRead} of ${whole.totalChapters} chapters read`,
      });
    }
    return lines;
  });

  // What waits in the Library: the books being read, with their covers.
  reading = computed(() => this.books().filter((b) => b.status === 'reading'));
  library = computed(() => {
    const books = this.books();
    if (books.length === 0) return [];
    const year = new Date().getFullYear();
    const finished = books.filter(
      (b) => b.status === 'finished' && b.finishedAt?.startsWith(String(year)),
    ).length;
    const reading = this.reading();
    const lines = [{ label: 'Books', value: `${books.length} on your shelves` }];
    if (reading.length > 0) {
      lines.unshift({
        label: 'Reading',
        value:
          reading.length === 1
            ? reading[0].title
            : `${reading[0].title} and ${reading.length - 1} more`,
      });
    }
    if (finished > 0) lines.push({ label: year.toString(), value: `${finished} finished` });
    return lines;
  });

  ngOnInit() {
    const ignore = () => {};
    this.account.get().subscribe({
      next: (a) => this.name.set((a.name || a.username).split(' ')[0]),
      error: ignore,
    });
    this.libraryApi.listBooks().subscribe({ next: (b) => this.books.set(b), error: ignore });
    this.plans.entries().subscribe({ next: (e) => this.planEntries.set(e), error: ignore });
    this.http
      .get<BibleStats>(`${environment.apiUrl}/api/readingprogress/full-stats`)
      .subscribe({ next: (s) => this.stats.set(s), error: ignore });
  }

  open(workspace: Workspace) {
    this.layout.setWorkspace(workspace);
    this.router.navigateByUrl(WORKSPACES[workspace].overview);
  }
}

function readLastRead(): { book: string; chapter: number } | null {
  try {
    const saved = JSON.parse(localStorage.getItem('lastRead') ?? 'null');
    return saved?.book && saved?.chapter ? saved : null;
  } catch {
    return null;
  }
}

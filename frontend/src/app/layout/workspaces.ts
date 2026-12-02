import { Workspace } from './layout';
import { NavIconName } from './nav-icon';

export interface NavItem {
  path: string;
  label: string;
  icon: NavIconName;
  exact?: boolean;
}

export interface WorkspaceConfig {
  id: Workspace;
  label: string;
  tagline: string;
  icon: NavIconName;
  overview: string;
  items: NavItem[];
  dock: NavItem[];
}

const SHARED: NavItem = { path: '/boards', label: 'Shared Canvas', icon: 'canvas' };
const SETTINGS: NavItem = { path: '/settings', label: 'Settings', icon: 'settings' };

export const WORKSPACES: Record<Workspace, WorkspaceConfig> = {
  bible: {
    id: 'bible',
    label: 'Bible',
    tagline: 'Read Scripture, follow plans, and keep notes on verses.',
    icon: 'reader',
    overview: '/bible',
    items: [
      { path: '/bible', label: 'Overview', icon: 'overview', exact: true },
      { path: '/reader', label: 'Read', icon: 'reader' },
      { path: '/bible/plans', label: 'Plans', icon: 'plans' },
      { path: '/bible/highlights', label: 'Highlights', icon: 'highlight' },
      { path: '/notes', label: 'Notes', icon: 'notes' },
      { path: '/bible/boards', label: 'Boards', icon: 'boards' },
    ],
    dock: [
      { path: '/bible', label: 'Overview', icon: 'overview', exact: true },
      { path: '/reader', label: 'Read', icon: 'reader' },
      { path: '/notes', label: 'Notes', icon: 'notes' },
      SHARED,
      SETTINGS,
    ],
  },
  library: {
    id: 'library',
    label: 'Library',
    tagline: 'Your books, ratings, quotes and a canvas for each book.',
    icon: 'books',
    overview: '/library',
    items: [
      { path: '/library', label: 'Overview', icon: 'overview', exact: true },
      { path: '/library/books', label: 'Books', icon: 'books' },
      { path: '/library/discover', label: 'Discover', icon: 'discover' },
      { path: '/library/browse', label: 'Browse', icon: 'grid' },
      { path: '/library/notes', label: 'Notes', icon: 'notes' },
      { path: '/library/boards', label: 'Boards', icon: 'boards' },
    ],
    dock: [
      { path: '/library', label: 'Overview', icon: 'overview', exact: true },
      { path: '/library/books', label: 'Books', icon: 'books' },
      { path: '/library/notes', label: 'Notes', icon: 'notes' },
      SHARED,
      SETTINGS,
    ],
  },
};

// Mixes Bible and Library; the same in both workspaces.
export const SPACE_ITEMS: NavItem[] = [
  SHARED,
  { path: '/search', label: 'Search', icon: 'search' },
];

export const SETTINGS_ITEM = SETTINGS;

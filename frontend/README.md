<h1 align="center">Selah — Web</h1>

<p align="center">
  The Angular frontend for <strong>Selah</strong>: read Scripture, keep track of your books on a
  bookshelf, and gather your thoughts in notes and on canvases you can draw on. Light and dark
  themes, installable as a PWA, built for the phone and the big screen alike.
</p>

<p align="center">
  <a href="https://github.com/Megjafari/selah/actions/workflows/ci.yml">
    <img src="https://img.shields.io/github/actions/workflow/status/Megjafari/selah/ci.yml?style=for-the-badge&logo=githubactions&logoColor=white&label=CI" alt="CI" />
  </a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Angular-21-DD0031?style=for-the-badge&logo=angular&logoColor=white" alt="Angular" />
  <img src="https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-4-38B2AC?style=for-the-badge&logo=tailwindcss&logoColor=white" alt="Tailwind CSS" />
  <img src="https://img.shields.io/badge/RxJS-B7178C?style=for-the-badge&logo=reactivex&logoColor=white" alt="RxJS" />
  <img src="https://img.shields.io/badge/PWA-5A0FC8?style=for-the-badge&logo=pwa&logoColor=white" alt="PWA" />
  <img src="https://img.shields.io/badge/Vitest-6E9F18?style=for-the-badge&logo=vitest&logoColor=white" alt="Vitest" />
  <img src="https://img.shields.io/badge/Nginx-009639?style=for-the-badge&logo=nginx&logoColor=white" alt="Nginx" />
  <img src="https://img.shields.io/badge/Docker-2496ED?style=for-the-badge&logo=docker&logoColor=white" alt="Docker" />
</p>

<p align="center">
  <img src="../docs/screenshots/bookshelf.png" alt="My bookshelf in the dark theme" width="820" />
</p>

---

## Contents

- [Overview](#overview)
- [Features](#features)
- [Project structure](#project-structure)
- [How it works](#how-it-works)
- [Getting started](#getting-started)
- [Deployment](#deployment)
- [Design notes](#design-notes)

---

## Overview

A single-page Angular app that talks to the [Selah API](../backend). It is built on modern
Angular throughout: standalone components, **zoneless** change detection and **signals** for
state, with no `NgModule`s and no `zone.js`. Styling is Tailwind CSS v4 on top of CSS variable
tokens, so one toggle swaps the whole app between a warm light theme and a dark one.

The app has two workspaces, switched from the top of the sidebar, plus a space shared by both:

| Workspace | Pages |
| --- | --- |
| **Bible** | Overview, Read, Plans, Highlights, Notes, Boards |
| **Library** | Bookshelf, Books, Discover, Notes |
| **Your space** | Shared Canvas, Search, Settings |

On a computer the pages sit beside a sidebar; on a phone a floating dock takes its place.

## Features

### Bible
- A serif reading view in several translations, with previous/next chapter and a jump back
  to the book.
- Select verses to highlight them or write a note. On a phone, tap the first and last verse;
  on a computer, drag.
- Reading plans, a reading history grouped by day, a streak and a year-long activity graph,
  and progress per testament. Books read before using the app can be checked off without
  touching the graph.

### Library
- **My bookshelf**: the overview is a bookcase built into the page.
  - One shelf each for Reading, Up next and Finished, with spines in the colours of their
    covers.
  - Hover pulls a book out a little. A click turns it to show its cover and opens its page.
  - A right-click takes it off the shelf to open it or put it back.
  - With a mouse, drag a book to another shelf to change its status, or along its own shelf
    to change the order. The order is saved, so it is the same on every device.
  - Not every book stands straight: some lean or lie in a small pile, and there are a couple
    of plants.
- **Books**: search Google Books (or Open Library) and add what you find; results show the
  cover, publisher, pages and description. A grid or a list of your books, with status and
  half-star ratings.
- **Book page**: the description, the facts, the author from Wikipedia, notes and a canvas
  for the book, and books you might also like.
- **Discover**: rows of books from the categories you follow, leaving out the ones you have.
  **Browse** filters a category by publisher and year.

### Notes and canvases
- Notes and quotes, tied to a verse, a book or on their own.
- Boards as a list or a free canvas: note cards, shapes, text, a pen, and arrows that fasten
  to shapes and follow them, with a label on the line. Undo and redo, and everything saves
  on its own.
- **Settings → AI tools**: make and remove keys that let an AI tool read your notes and draw
  maps on your canvases (see [`mcp/`](../mcp)).

### Everywhere
- Sign in with a username and password or with Google.
- The app's own dropdowns and confirm dialogs, keyboard friendly, instead of the browser's.
- Pages grow with the screen, so a 34" monitor is used as well as a laptop.
- An installable PWA with a service worker.

## Project structure

Organized by feature, each folder holding its components, their templates and styles, and
their specs:

| Folder | What is in it |
| --- | --- |
| `auth/` | Sign in and sign up, Google sign-in, the `Auth` service, the HTTP interceptor and the route guard. |
| `layout/` | The shell: sidebar, mobile dock, workspace switcher, theme, icons, and shared pieces such as `app-select` and the confirm dialog. |
| `home/`, `reader-home/`, `book-chapters/`, `reader/` | The Bible overview, book and chapter navigation, and the reading view. |
| `reading-history/`, `read-books/`, `book-picker/` | Reading history, and checking off what you had already read. |
| `library/` | The bookshelf, books, book page, Discover and Browse, and the library's API client. |
| `notes/`, `boards/` | Notes, and boards with the canvas (`boards/canvas/`). |
| `workspace/`, `profile/`, `brand/` | Workspace pages, Settings and the logo. |

## How it works

- **State** lives in signals in the components and a few root services; requests go through
  Angular's `HttpClient`.
- An **interceptor** adds the JWT access token to every request and, on a `401`, refreshes it
  once and retries. A route guard keeps signed-out users on the sign-in page.
- The **library's books are cached** in `localStorage`, so library pages open at once. Every
  visit still asks the server and replaces the copy.
- **Opening a book from the shelf** uses the View Transitions API: the cover turns on the
  shelf and flies into its place on the book page.

## Getting started

Needs [Node.js](https://nodejs.org/) 22+ and the [API](../backend) running.

The API address and the Google client id come from the environment files:

| File | Used by | Values |
| --- | --- | --- |
| `src/environments/environment.development.ts` | `npm start` | `apiUrl` (e.g. `http://localhost:5266`), `googleClientId` (optional) |
| `src/environments/environment.ts` | production build | written by the Docker build from `API_URL` and `GOOGLE_CLIENT_ID` |

```bash
npm ci
npm start        # http://localhost:4200
npm test         # Vitest
npm run build    # dist/biblestudy-frontend/browser
```

The service worker only runs in a production build, not under `npm start`.

## Deployment

The multi-stage `Dockerfile` builds the app with Node and serves it with unprivileged
**nginx** on port `8080`, with a SPA fallback so deep links work and a `/healthz` check.
`API_URL` and `GOOGLE_CLIENT_ID` are build arguments and are compiled into the bundle, so the
frontend has to be rebuilt when they change. In this repository it is deployed with the rest
of Selah through the root [`docker-compose.yml`](../docker-compose.yml) on Coolify; see the
[main README](../README.md#deploying-on-coolify).

## Design notes

- **Zoneless and signals.** Change detection is explicit and the runtime lean.
- **Theme by tokens.** Colours are CSS variables used through Tailwind. Light and dark only
  swap the values, and colours mixed with the page colour (`color-mix`) suit both themes.
- **Sizes that follow the screen.** A root `--page-unit` grows with the screen, and the page
  width and the bookcase are sized from it.
- **The app's own controls.** A native `<select>` and `confirm()` cannot be styled to match,
  so dropdowns and confirm dialogs are small components with full keyboard support.
- **Tap to select on phones.** Dragging to select verses fought with scrolling, so phones
  select a range with two taps.

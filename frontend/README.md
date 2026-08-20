<h1 align="center">Selah — Web</h1>

<p align="center">
  The frontend for <strong>Selah</strong>, a personal Bible study app — read Scripture in
  multiple translations, highlight verses and keep notes, and track your reading with an
  automatic history, per-testament progress, and a daily activity graph. A warm,
  serif-typeset reading experience with light and dark themes, installable as a PWA and
  built for mobile.
</p>

<p align="center">
  <a href="https://github.com/Megjafari/biblestudy-frontend/actions/workflows/ci.yml">
    <img src="https://img.shields.io/github/actions/workflow/status/Megjafari/biblestudy-frontend/ci.yml?style=for-the-badge&logo=githubactions&logoColor=white&label=CI" alt="CI" />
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
  <img src="https://img.shields.io/badge/Cloudflare-F38020?style=for-the-badge&logo=cloudflare&logoColor=white" alt="Cloudflare" />
</p>

---

## Table of Contents

- [Overview](#overview)
- [Features](#features)
- [Architecture](#architecture)
  - [Project Structure](#project-structure)
  - [Data Flow](#data-flow)
  - [Production Topology](#production-topology)
- [Tech Stack](#tech-stack)
- [Getting Started](#getting-started)
  - [Prerequisites](#prerequisites)
  - [Configuration](#configuration)
  - [Running Locally](#running-locally)
- [Deployment](#deployment)
- [Design Decisions & Notes](#design-decisions--notes)
- [Related Repositories](#related-repositories)

---

## Overview

Selah is the frontend for a self-hosted, personal Bible study app. It's a single-page
Angular application that talks to the Selah API, wrapping Scripture reading in the tools
that make it a study companion: verse highlighting, notes, and reading tracking with a
streak and a GitHub-style contribution graph.

It was built as a personal tool first and a portfolio project second. The goal was a
genuinely pleasant piece of software with a production-grade deployment — not a tutorial
app. It's installable as a PWA, works on mobile, and runs publicly behind a Cloudflare
Tunnel.

The app is built on modern Angular: standalone components, a zoneless change-detection
setup, and signals for state throughout — no `NgModule`s and no `zone.js`. Styling is done
with Tailwind CSS v4, themed through CSS variable tokens so a single toggle swaps the whole
app between a warm sand light theme and a deep, warm dark theme. The backend is a separate
.NET application — see [Related Repositories](#related-repositories).

## Features

### Scripture reader
A clean, serif-typeset reading view with a comfortable measure and generous line spacing.
Translations (KJV and a Swedish translation) are switched through a custom, fully themed
dropdown, and chapters have previous/next navigation and a jump back to the book's chapter
list.

### Highlighting and notes
Select a verse range to highlight it or attach a note, rendered inline in warm theme colors.
On desktop the selection is a mouse drag; on mobile it's a tap-first-tap-last interaction
that never fights with scrolling. Tapping an existing highlight or note opens it for viewing
or deletion.

### Reading tracking
Mark chapters as read from the reader, browse a reading history grouped by day with chapters
collapsed into ranges, and see your progress on the home page: a reading streak, a rolling
365-day contribution graph, and per-testament stats (percent, chapters, and completed books
for OT, NT, and the whole Bible). The graph's scale runs dark→light as you read more.

### Mark what you've read
A dedicated picker lets you check off chapters — or whole books via "select all" — that you'd
already read before using the app. These count toward your progress stats but deliberately
don't affect the daily activity graph.

### Themes, dock, and PWA
A light/dark theme toggle persists your choice. Navigation adapts to the device: a top nav on
desktop and a floating, frosted-glass bottom dock on mobile. The app ships as an installable
PWA with a service worker, a web manifest, and Selah branding.

## Architecture

### Project Structure

A standalone-component Angular app organized by feature, with cross-cutting auth in its own
folder:

| Area | Responsibility |
| --- | --- |
| `auth/` | Login and register views, the `Auth` service, the HTTP auth interceptor, and the route guard. |
| `reader/` | The chapter reading view: verse selection, highlights, notes, translation switching, chapter navigation. |
| `reader-home/`, `book-chapters/` | Book navigation (OT/NT lists) and per-book chapter grid with book info. |
| `home/` | Streak, contribution graph, and per-testament statistics. |
| `notes/`, `reading-history/` | Notes overview and day-grouped reading history. |
| `profile/`, `read-books/`, `book-picker/` | Profile (theme, logout), the "mark what you've read" page, and the reusable book/chapter picker it's built on. |
| `app.*` | Root shell: top nav, mobile dock, theme handling, routing. |

### Data Flow

```
  Component (signals) ──► Auth-aware HttpClient ──► Selah API
        ▲                        │
        │                        ▼
        └──────────  response ◄── auth interceptor
                                  (attaches JWT, refreshes on 401)
```

- **Components** hold local state in **signals** and call the API through Angular's
  `HttpClient`.
- An **HTTP interceptor** attaches the JWT access token to every request and, on a `401`,
  transparently refreshes the token and retries.
- The **route guard** keeps unauthenticated users out of the app and on the auth pages.
- Tokens are held in `localStorage`; the reader remembers your last chapter there too.

### Production Topology

In production the app is built to static files and served by **nginx**, which is configured
with a SPA fallback so client-side routes and deep links resolve to `index.html`. The
frontend and backend run as **two separate containers**, exposed under separate public
hostnames through a Cloudflare Tunnel, with TLS terminated at Cloudflare's edge.

```
Browser ──HTTPS──► Cloudflare edge ──tunnel──► reverse proxy ──┬─► app host  ──► frontend (nginx)
                                                               └─► api host  ──► backend
```

## Tech Stack

- **Framework:** Angular 21 — standalone components, zoneless, signals
- **Language:** TypeScript
- **Styling:** Tailwind CSS v4, themed via CSS variable tokens (light/dark)
- **Async:** RxJS (`HttpClient`)
- **PWA:** `@angular/service-worker`, web manifest
- **Testing:** Vitest
- **Serving:** nginx (static build, SPA fallback)
- **Containerization:** Docker, multi-stage build
- **Edge / networking:** Cloudflare Tunnel
- **Deployment:** Coolify
- **CI:** GitHub Actions — build and tests

## Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/) 22+
- The [Selah API](#related-repositories) running and reachable

### Configuration

API endpoints are configured through Angular's environment files:

| File | Used for | `apiUrl` |
| --- | --- | --- |
| `src/environments/environment.development.ts` | `ng serve` (development) | local backend, e.g. `http://localhost:5266` |
| `src/environments/environment.ts` | production build | the public backend hostname |

Point these at your backend before building.

### Running Locally

```bash
# Install dependencies
npm install

# Start the dev server
npm start        # ng serve, http://localhost:4200

# Run the test suite
npm test         # Vitest

# Production build
npm run build    # outputs to dist/biblestudy-frontend/browser
```

> The service worker is only active in a production build, not under `ng serve`. To test the
> PWA install flow, build and serve the production output (or use the deployed app).

## Deployment

Selah's frontend is deployed to a VM in the homelab using [Coolify](https://coolify.io/),
built from the multi-stage `Dockerfile` in this repository. Notable details:

- The image builds the Angular app with Node and serves the static output with **nginx**.
- The nginx config uses a **SPA fallback** (`try_files … /index.html`) so client-side routes
  and page refreshes on deep links resolve correctly.
- The frontend and backend are deployed as **two containers** under separate public hostnames
  through a [Cloudflare Tunnel](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/),
  with TLS terminated at Cloudflare's edge. The frontend's origin is allow-listed in the
  backend's CORS configuration.
- The production build points at the public backend hostname via `environment.ts`.

## Design Decisions & Notes

- **Zoneless + signals.** The app runs without `zone.js`, using signals for state. It keeps
  change detection explicit and the runtime lean.
- **Theming via CSS variable tokens.** Colors are defined as tokens and consumed through
  Tailwind, so switching light/dark only swaps variable values — no duplicated class sets and
  no per-component theme logic.
- **Tap-to-select on mobile.** Touch-drag selection proved too sensitive and fought with
  scrolling, so mobile uses a tap-first-tap-last range selection while desktop keeps mouse
  drag. Scrolling is never blocked.
- **Custom translation dropdown.** Native `<select>` option lists can't be reliably styled to
  match the theme across browsers, so the translation picker is a small custom component.
- **Inverted activity graph.** Unlike GitHub's darker-is-more scale, the contribution graph
  runs dark→light as you read more — brighter days mean more Scripture read.


## Related Repositories

- **[BibleStudy](https://github.com/Megjafari/BibleStudy)** — the .NET backend API.

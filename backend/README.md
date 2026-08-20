<h1 align="center">Selah — API</h1>

<p align="center">
  The backend for <strong>Selah</strong>, a personal Bible study app — read Scripture in
  multiple translations, highlight verses, keep notes, and track your reading with an
  automatic reading history, per-testament progress stats, and a daily activity graph.
  Multi-user, authenticated end to end with JWT, and deployed to a public URL through a
  Cloudflare Tunnel.
</p>

<p align="center">
  <a href="https://github.com/Megjafari/BibleStudy/actions/workflows/ci.yml">
    <img src="https://img.shields.io/github/actions/workflow/status/Megjafari/BibleStudy/ci.yml?style=for-the-badge&logo=githubactions&logoColor=white&label=CI" alt="CI" />
  </a>
 
</p>

<p align="center">
  <img src="https://img.shields.io/badge/.NET-10.0-512BD4?style=for-the-badge&logo=dotnet&logoColor=white" alt=".NET" />
  <img src="https://img.shields.io/badge/C%23-239120?style=for-the-badge&logo=csharp&logoColor=white" alt="C#" />
  <img src="https://img.shields.io/badge/ASP.NET_Core-512BD4?style=for-the-badge&logo=dotnet&logoColor=white" alt="ASP.NET Core" />
  <img src="https://img.shields.io/badge/Entity_Framework_Core-512BD4?style=for-the-badge&logo=dotnet&logoColor=white" alt="EF Core" />
  <img src="https://img.shields.io/badge/PostgreSQL-4169E1?style=for-the-badge&logo=postgresql&logoColor=white" alt="PostgreSQL" />
  <img src="https://img.shields.io/badge/JWT-000000?style=for-the-badge&logo=jsonwebtokens&logoColor=white" alt="JWT" />
  <img src="https://img.shields.io/badge/BCrypt-hashing-336791?style=for-the-badge" alt="BCrypt" />
  <img src="https://img.shields.io/badge/xUnit-testing-512BD4?style=for-the-badge" alt="xUnit" />
  <img src="https://img.shields.io/badge/Swagger-85EA2D?style=for-the-badge&logo=swagger&logoColor=black" alt="Swagger" />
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
- [API Reference](#api-reference)
- [Getting Started](#getting-started)
  - [Prerequisites](#prerequisites)
  - [Configuration](#configuration)
  - [Running Locally](#running-locally)
- [Deployment](#deployment)
- [Design Decisions & Notes](#design-decisions--notes)
- [Related Repositories](#related-repositories)

---

## Overview

Selah's API is the backend for a self-hosted, personal Bible study app. It serves Scripture
sourced from [API.Bible](https://scripture.api.bible/) over a clean REST surface, and layers
on the features that make it a study tool rather than a plain reader: verse highlights,
notes, and a reading-history system that quietly tracks what you've read.

It was built as a personal tool first and a portfolio project second. The goal was a
genuinely useful piece of software with a production-grade deployment — not a tutorial app.
It runs publicly behind a Cloudflare Tunnel, is authenticated end to end, and is multi-user
with strict per-user data ownership: every note, highlight, and progress record belongs to
its owner, and requests for another user's data return `404` rather than leaking existence.

A deliberate design choice sits at the heart of the progress tracking: reading data is split
into two independent tables. `ChapterProgress` records which chapters you've read (and resets
when the whole Bible is finished, so a new pass can begin), while `ReadingActivity` is an
append-only daily log that drives the streak and contribution graph and is never cleared.
This separation lets you mark books you'd read *before* using the app — counting them toward
your overall progress — without polluting the daily activity graph with a single giant spike.

The codebase is organized around Clean Architecture, with a strict separation between the
domain, application logic, infrastructure integrations, and the API host. The frontend is a
separate Angular application — see [Related Repositories](#related-repositories).

## Features

### Scripture reading
Chapters are fetched from API.Bible and served over a clean REST surface, with support for
multiple translations (KJV and a Swedish translation) selectable per request. Book and
chapter metadata is exposed for building navigation.

### Highlights and notes
Users can highlight verse ranges and attach notes to them. Both are scoped per user, per
book, and per chapter, and are returned alongside chapter text so the frontend can render
them inline.

### Reading history and progress
A two-table design tracks reading without conflating two different questions:

- **`ChapterProgress`** — one row per chapter marked read. Drives the "how much of the Bible"
  statistics, and resets when the entire Bible is completed so a new read-through can start.
- **`ReadingActivity`** — an append-only daily log of chapters read. Never cleared. Drives
  the reading streak and the GitHub-style contribution graph.

Chapters can be toggled read/unread, marked in bulk a book at a time, or marked as
**already read** — the last of these writes progress *without* touching the activity graph,
so pre-app reading counts toward your totals but doesn't distort your daily history.

### Per-testament statistics
A full-stats endpoint reports, for the Old Testament, New Testament, and whole Bible:
chapters read, total chapters, percent complete, and completed-book counts — computed against
a static Bible-structure table (66 books, 1,189 chapters, apocrypha excluded).

### Authentication & multi-user ownership
Registration and login issue a short-lived JWT access token plus a refresh token, with
refresh-token rotation on `/api/auth/refresh`. Passwords are stored only as BCrypt hashes.
Every resource is scoped to its owner, and access to another user's data returns `404`.

## Architecture

### Project Structure

The solution follows Clean Architecture across four projects plus a test project, with
dependencies pointing inward toward the domain:

| Project | Responsibility | Depends on |
| --- | --- | --- |
| `BibleStudy.Domain` | Domain entities and core abstractions. No external dependencies. | — |
| `BibleStudy.Application` | DTOs, service interfaces, application services, and the static Bible-structure table. | Domain |
| `BibleStudy.Infrastructure` | EF Core `DbContext`, repositories, migrations, the API.Bible client, and auth services. | Domain, Application |
| `BibleStudy.Api` | ASP.NET Core host: controllers, authentication, dependency injection, and Swagger. | Application, Infrastructure |
| `BibleStudy.Tests` | Unit tests for the application services. | Application |

### Data Flow

```
                  ┌──────────────────────────────────────────────┐
                  │               BibleStudy.Api                  │
                  │                                               │
   API.Bible ◄────┤  BibleService ──► REST controllers            │──► Frontend
   (REST API)     │                        │                      │
                  │                        ▼                      │
                  │   Application services ──► repositories ──► EF │
                  │   (progress, notes, highlights, auth)     │   │
                  └───────────────────────────────────────────┼───┘
                                                               ▼
                                                        PostgreSQL
```

- **Controllers** are thin; they delegate to **application services** that hold the
  business logic (progress accounting, ownership checks, stats).
- **Repositories** over **EF Core** handle persistence to PostgreSQL; migrations are applied
  automatically at startup.
- The **API.Bible client** fetches Scripture text and book/chapter metadata on demand.
- The **static Bible-structure table** lives in the application layer, so per-testament and
  completed-book stats are computed without any external round-trip.

### Production Topology

In production the backend and the Angular frontend run as two separate containers behind a
reverse proxy, exposed under separate public hostnames through a Cloudflare Tunnel. TLS is
terminated at Cloudflare's edge, and the tunnel speaks plain HTTP to the proxy. The frontend
calls the backend by its public hostname, with the allowed origins configured through CORS.

```
Browser ──HTTPS──► Cloudflare edge ──tunnel──► reverse proxy ──┬─► api host  ──► backend ──► PostgreSQL
                                                               └─► app host  ──► frontend
```

## Tech Stack

- **Runtime:** .NET 10, ASP.NET Core
- **Data:** Entity Framework Core, PostgreSQL
- **Scripture source:** API.Bible
- **Auth:** JWT access + refresh tokens (with rotation), BCrypt password hashing
- **Architecture:** Clean Architecture (Domain / Application / Infrastructure / Api)
- **Testing:** xUnit, NSubstitute
- **API docs:** Swagger / Swashbuckle
- **Containerization:** Docker, multi-stage build
- **Edge / networking:** Cloudflare Tunnel
- **Deployment:** Coolify
- **CI:** GitHub Actions — build and tests

## API Reference

All routes are prefixed with `/api`. All endpoints require authentication except registration
and login.

| Controller | Routes | Purpose |
| --- | --- | --- |
| `Auth` | `POST /api/auth/register` · `POST /api/auth/login` · `POST /api/auth/refresh` · `POST /api/auth/logout` · `POST /api/auth/onboarding` | Registration, authentication, token lifecycle, and onboarding (display name). |
| `Bible` | `GET /api/bible/books` · `GET /api/bible/books/{book}/chapters` · `GET /api/bible/{book}/{chapter}` | Book listing, chapter listing, and chapter text (translation selectable via query). |
| `Notes` | `GET /api/notes` · `POST /api/notes` · `DELETE /api/notes/{id}` | Per-user verse notes. |
| `Highlights` | `GET /api/highlights` · `POST /api/highlights` · `DELETE /api/highlights/{id}` | Per-user verse highlights. |
| `ReadingProgress` | `GET /api/readingprogress` · `POST /toggle` · `GET /stats` · `GET /full-stats` · `GET /activity` · `POST /mark-book` · `POST /mark-already-read` · `POST /unmark` | Reading history, streak/activity data, and per-testament progress stats. |

Interactive API documentation is available through Swagger UI when running in development.

## Getting Started

### Prerequisites

- [.NET 10 SDK](https://dotnet.microsoft.com/)
- A reachable [PostgreSQL](https://www.postgresql.org/) instance
- An [API.Bible](https://scripture.api.bible/) API key

### Configuration

Configuration is read from `appsettings.json`, with secrets supplied via
[user-secrets](https://learn.microsoft.com/aspnet/core/security/app-secrets) in development
and environment variables in production. The committed `appsettings.json` ships with empty
values for everything sensitive.

| Key | Description |
| --- | --- |
| `ConnectionStrings:Default` | PostgreSQL connection string. |
| `Jwt:Secret` | Signing secret for JWTs — use a long, random value. |
| `Jwt:Issuer` / `Jwt:Audience` | JWT issuer and audience. |
| `Jwt:AccessTokenExpiryMinutes` | Access-token lifetime (default `15`). |
| `Jwt:RefreshTokenExpiryDays` | Refresh-token lifetime (default `7`). |
| `ApiBible:ApiKey` | API.Bible API key. |
| `ApiBible:*` | Translation/Bible IDs for the supported translations. |
| `Cors:AllowedOrigins:<n>` | Allowed frontend origins (indexed list). |

Example for local development:

```bash
cd src/BibleStudy.Api

dotnet user-secrets set "ConnectionStrings:Default" "Host=localhost;Database=biblestudy;Username=postgres;Password=<password>"
dotnet user-secrets set "Jwt:Secret" "$(openssl rand -base64 48)"
dotnet user-secrets set "ApiBible:ApiKey" "<api-bible-key>"
```

In production, the same keys are supplied as environment variables using the double-underscore
convention — e.g. `Jwt__Secret`, `ConnectionStrings__Default`, and `Cors__AllowedOrigins__0`.

### Running Locally

```bash
# Restore, apply migrations automatically at startup, and run the API
dotnet run --project src/BibleStudy.Api
```

The API starts on its configured Kestrel port. Swagger UI is available at `/swagger` in
development. Run the test suite with:

```bash
dotnet test
```

Pair it with the [frontend](#related-repositories) for the full app.

## Deployment

Selah's API is deployed to a VM in the homelab using [Coolify](https://coolify.io/), built
from the multi-stage `Dockerfile` in this repository. Notable details:

- **Migrations are applied automatically at startup**, so a fresh database is provisioned to
  the current schema on first deploy.
- The backend shares a **central PostgreSQL instance** running in an LXC container on the
  homelab, rather than a per-app database container.
- The backend and frontend are deployed as **two containers** and exposed under separate
  public hostnames through a [Cloudflare Tunnel](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/).
  Allowed frontend origins are configured via CORS.
- Because TLS is terminated at Cloudflare's edge and the tunnel speaks plain HTTP to the
  proxy, `UseHttpsRedirection` is enabled **only in development** to avoid redirect loops
  behind the tunnel.
- All secrets — `Jwt__Secret`, the connection string, and the API.Bible key — are injected as
  environment variables; the committed `appsettings.json` contains only empty placeholders.

## Design Decisions & Notes

- **Two tables for reading data.** `ChapterProgress` (resettable, "how much have I read") and
  `ReadingActivity` (append-only, "what did I read each day") answer two different questions.
  Keeping them separate is what allows *mark-already-read* to count prior reading toward totals
  without lighting up the activity graph with a single artificial spike.
- **Mark-already-read vs. toggle.** Toggling a chapter adjusts the daily activity net; marking
  a chapter as already-read (and its inverse, unmark) deliberately does **not** touch activity,
  preserving the integrity of the streak and contribution graph.
- **Static Bible structure in code.** The book/testament/chapter-count table is a constant in
  the application layer. The structure of the Bible never changes, so computing per-testament
  and completed-book stats needs no database table and no external call.
- **Ownership returns 404, not 403.** Requests for another user's resource are indistinguishable
  from requests for a resource that doesn't exist, so the API never leaks whether someone else's
  data exists.
- **Secrets via environment variables.** All sensitive configuration is injected at runtime; the
  committed `appsettings.json` contains only empty placeholders.


## Related Repositories

- **[biblestudy-frontend](https://github.com/Megjafari/biblestudy-frontend)** — the Angular
  frontend (deployed as **Selah**).

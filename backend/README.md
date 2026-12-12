<h1 align="center">Selah — API</h1>

<p align="center">
  The ASP.NET Core backend for <strong>Selah</strong>: Scripture with highlights, notes and
  reading progress, a library of books with search, recommendations and Discover, and boards
  with a free canvas. Multi-user, authenticated with JWT (password or Google), and deployed on
  Coolify.
</p>

<p align="center">
  <a href="https://github.com/Megjafari/selah/actions/workflows/ci.yml">
    <img src="https://img.shields.io/github/actions/workflow/status/Megjafari/selah/ci.yml?style=for-the-badge&logo=githubactions&logoColor=white&label=CI" alt="CI" />
  </a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/.NET-10.0-512BD4?style=for-the-badge&logo=dotnet&logoColor=white" alt=".NET" />
  <img src="https://img.shields.io/badge/C%23-239120?style=for-the-badge&logo=csharp&logoColor=white" alt="C#" />
  <img src="https://img.shields.io/badge/ASP.NET_Core-512BD4?style=for-the-badge&logo=dotnet&logoColor=white" alt="ASP.NET Core" />
  <img src="https://img.shields.io/badge/Entity_Framework_Core-512BD4?style=for-the-badge&logo=dotnet&logoColor=white" alt="EF Core" />
  <img src="https://img.shields.io/badge/PostgreSQL-4169E1?style=for-the-badge&logo=postgresql&logoColor=white" alt="PostgreSQL" />
  <img src="https://img.shields.io/badge/JWT-000000?style=for-the-badge&logo=jsonwebtokens&logoColor=white" alt="JWT" />
  <img src="https://img.shields.io/badge/xUnit-testing-512BD4?style=for-the-badge" alt="xUnit" />
  <img src="https://img.shields.io/badge/Docker-2496ED?style=for-the-badge&logo=docker&logoColor=white" alt="Docker" />
</p>

---

## Contents

- [Overview](#overview)
- [Features](#features)
- [Architecture](#architecture)
- [API reference](#api-reference)
- [Getting started](#getting-started)
- [Deployment](#deployment)
- [Design notes](#design-notes)

---

## Overview

The API behind the [Selah frontend](../frontend). Scripture comes from
[API.Bible](https://scripture.api.bible/); books come from Google Books, with Open Library
as a fallback, and authors from Wikipedia. Everything a user makes, such as notes,
highlights, books and boards, belongs to them: asking for someone else's returns `404`, so
the API never tells whether it exists.

The solution follows Clean Architecture, with dependencies pointing in towards the domain.

## Features

### Bible
- Books, chapters and chapter text in several translations.
- Highlights and notes on verse ranges, returned with the chapter so the frontend can draw
  them in place.
- Reading plans and the readings in them, started from ready-made templates (the Bible in a
  year, the Gospels in 30 days and others). Checking a day off counts its chapters as read.
- Reading progress in two tables that answer different questions (see
  [Design notes](#design-notes)): how much of the Bible you have read, and what you read each
  day for the streak and the activity graph. Statistics per testament are computed from a
  static table of the Bible's structure.

### Library
- **Search** Google Books, or Open Library when there is no Google Books key.
- **Your books** with a status (want to read, reading, finished), half-star ratings, notes,
  and a canvas of their own. The details of a book saved without them (description,
  publisher, categories) are looked up once, on demand.
- **Shelf order**: the order you put the books in on each shelf of the bookshelf.
- **Recommendations** for a book: more by the author, in the book's own language, and books
  on its narrowest subjects, without the ones you already have.
- **Discover**: categories to follow, a row of books for each, and a page-by-page "view all"
  that filters by publisher and year and sorts by newest.
- **Authors** from Wikipedia: photo, short description and biography.
- **Cover thumbnails**: a small copy of a book's cover, so the bookshelf can colour its
  spine.

### Notes and boards
- Notes and quotes in the Bible or the Library workspace, tied to a verse, a book or on
  their own.
- Boards with note cards, and a canvas of shapes, text, pen strokes and arrows saved as
  elements. Arrows can be fastened to two elements (`data.from` / `data.to`).
  Every Bible book and every library book has a canvas of its own.
- **Graphs**: `POST boards/{id}/graph` takes nodes and edges (e.g. people and how they are
  related) and draws them as boxes and fastened, labelled arrows, laid out by a small
  force-directed layout beside what is already on the canvas. It only adds.

### Accounts
- Sign up and sign in with a username and password (BCrypt), or with Google. Google ID
  tokens are checked for signature, issuer, expiry and audience.
- Short-lived JWT access tokens and rotating refresh tokens.
- Link or unlink Google, change the password, or delete the account.
- **Keys for AI tools** (`Authorization: Bearer selah_…`), used by the [MCP server](../mcp).
  Only a SHA-256 hash is stored; keys expire after 30, 90 or 365 days and record when they
  were last used. A key may only read (except keys and the account) and draw graphs;
  everything else is refused with 403. Changing the password removes all keys.

## Architecture

| Project | Responsibility | Depends on |
| --- | --- | --- |
| `BibleStudy.Domain` | Entities: users, notes, highlights, progress, plans, library books, boards and canvas elements. | — |
| `BibleStudy.Application` | DTOs, service interfaces, the services with the rules, validation, and the static Bible structure. | Domain |
| `BibleStudy.Infrastructure` | EF Core `AppDbContext`, repositories and migrations; the API.Bible, Google Books, Open Library and Wikipedia clients; JWT, Google token checks and password hashing. | Domain, Application |
| `BibleStudy.Api` | The ASP.NET Core host: controllers, authentication, CORS, rate limiting, health check, dependency injection. | Application, Infrastructure |
| `tests/BibleStudy.Tests` | xUnit tests of the services and the outside clients, with NSubstitute. | all |

```
Frontend ──► Controllers ──► Application services ──► Repositories ──► EF Core ──► PostgreSQL
                                   │
                                   └──► API.Bible · Google Books · Open Library · Wikipedia
                                        (answers cached in memory)
```

Controllers stay thin; the services hold the rules (ownership, validation, progress
accounting). Answers from outside services are cached with `IMemoryCache`. Sign-in is rate
limited per IP address, and Scripture, search and lookups per user.

## API reference

Every route is under `/api` and needs a signed-in user (or a key for AI tools, within
what a key may do), except registration, sign-in and token refresh. `GET /health` reports whether the API is up.

| Area | Routes | What for |
| --- | --- | --- |
| `auth` | `POST register` · `login` · `google` · `refresh` · `logout` · `onboarding` | Signing up and in, tokens, and the display name. |
| `account` | `GET` · `PUT password` · `POST google` · `DELETE google` · `DELETE` | The account, password, Google link, and deleting it. |
| `bible` | `GET books` · `books/{book}/chapters` · `{book}/{chapter}` | Books, chapters and chapter text. |
| `highlights`, `notes` | `GET` · `GET {id}` · `POST` · `PUT {id}` · `DELETE {id}` | Highlights, and notes and quotes. |
| `readingprogress` | `GET` · `POST toggle` · `GET stats` · `GET full-stats` · `GET activity` · `POST mark-book` · `POST mark-already-read` · `POST unmark` | Reading history, the activity graph and progress. |
| `plans`, `readings` | CRUD, `GET plans/templates`, `POST plans/from-template`, `GET plans/{id}/progress`, `PUT readings/{id}/toggle` | Reading plans and their readings. |
| `boards` | CRUD, `GET bible/{book}`, note cards, `GET`/`PUT {id}/layout`, `GET`/`PUT {id}/elements`, `POST {id}/graph` | Boards, their layout, their canvas, and drawing a graph on it. |
| `apikeys` | `GET` · `POST` · `DELETE {id}` | Keys for AI tools; only with a signed-in user, never with a key. |
| `library` | `GET search` · CRUD on `books` · `PUT shelves/order` · `GET books/{id}/board` · `POST books/{id}/details` · `GET books/{id}/similar` · `GET books/{id}/cover-thumbnail` · `GET authors` | Search, your books, shelf order, recommendations, covers and authors. |
| `library/discover` | `GET`/`PUT categories` · `GET {categoryId}` · `GET {categoryId}/all` | Discover and its "view all" pages. |

OpenAPI is served in development.

## Getting started

Needs the [.NET 10 SDK](https://dotnet.microsoft.com/), a [PostgreSQL](https://www.postgresql.org/)
database and an [API.Bible](https://scripture.api.bible/) key.

Settings come from `appsettings.json`, which holds no secrets; in development set them with
user-secrets, in production with environment variables (`Jwt__Secret`, and so on).

| Key | What it is |
| --- | --- |
| `ConnectionStrings:DefaultConnection` | PostgreSQL connection string. |
| `Jwt:Secret` | At least 32 random characters. The API does not start without it. |
| `Jwt:Issuer`, `Jwt:Audience`, `Jwt:AccessTokenExpiryMinutes`, `Jwt:RefreshTokenExpiryDays` | Token settings, with defaults in `appsettings.json`. |
| `BibleApi:ApiKey` | API.Bible key. |
| `Cors:AllowedOrigins:<n>` | The frontend's address(es). |
| `GoogleBooks:ApiKey` | Optional. Without it, Open Library is used instead, and recommendations are fewer. |
| `Google:ClientId` | Optional. OAuth client id for Google sign-in; without it `POST /api/auth/google` answers 503. |

```bash
cd src/BibleStudy.Api
dotnet user-secrets set "ConnectionStrings:DefaultConnection" "Host=localhost;Database=selah;Username=postgres;Password=..."
dotnet user-secrets set "Jwt:Secret" "$(openssl rand -base64 48)"
dotnet user-secrets set "BibleApi:ApiKey" "<key>"
dotnet user-secrets set "Cors:AllowedOrigins:0" "http://localhost:4200"
dotnet run                      # migrations run on startup

cd ../.. && dotnet test         # from backend/
```

## Deployment

The multi-stage `Dockerfile` builds and publishes the API and runs it on port `8080`.
**Migrations run when the API starts**, so deploy the backend before a frontend that needs a
new column. The API trusts forwarded headers from the reverse proxy and redirects to HTTPS
only in development, since TLS ends at the proxy. In this repository it is deployed with
PostgreSQL and the frontend through the root [`docker-compose.yml`](../docker-compose.yml) on
Coolify; see the [main README](../README.md#deploying-on-coolify).

## Design notes

- **Two tables for reading.** `ChapterProgress` says how much of the Bible you have read and
  starts over once you have read it all. `ReadingActivity` is an append-only log of what you
  read each day, behind the streak and the graph. Kept apart, books you read before using the
  app count towards your progress without one huge spike in the graph.
- **The Bible's structure in code.** It never changes, so books, testaments and chapter
  counts are a constant, and statistics need no table and no outside call.
- **404 instead of 403.** Someone else's note looks the same as one that does not exist.
- **Shelf order that stays out of the way.** `LibraryBook.ShelfPosition` is null until you
  move a book on its shelf. New books, and books just moved to another shelf, come first,
  newest first; the ones you placed follow in your order.
- **Outside services are optional where they can be.** Google Books and Google sign-in can
  be left out; the app falls back to Open Library and to passwords.

<p align="center">
  <img src="frontend/public/favicon.svg" alt="Selah's logo: a pause mark where one bar is a sword" width="96" height="96">
</p>

<h1 align="center">Selah</h1>

<p align="center"><i>Pause and rest in God's presence. And God's word, the sword of the Spirit.</i></p>

A personal app for Bible study and reading. Read Scripture and keep track of your books. Gather your thoughts in notes and on boards where you can draw freely. Several users, with sign-in by username and password or with Google.

## Features

**Bible**
- Read Scripture in several translations, in a size that suits you.
- Highlight verses and write notes on them.
- Mark a chapter as read; reading history with statistics and an activity graph.

<p align="center">
  <img src="docs/screenshots/reader.png" alt="Psalm 23 in the reader, dark theme" width="820">
  <br>
  <sub><i>The reader: pick the translation, make the text larger or smaller, and take the highlight pen to colour verses (it has an eraser too). Mark the chapter as read when you are done, and go on with the arrows at the sides or the ← → keys.</i></sub>
</p>

**Library**
- Find books through Google Books or Open Library and add them to your library, or add them by hand. Search results show the cover, publisher, pages and description, so the right edition is easy to pick.
- *My bookshelf* is a bookcase: Reading, Want to read and Finished each have a shelf of spines in the colours of their covers. Open a book from its spine, or right-click it to take it off the shelf. On a computer, drag a book to another shelf, or along its own to change the order.
- Reading status: want to read, reading and finished. Ratings in half stars.
- The book page shows the description and facts, the author from Wikipedia (photo, short description and biography), and books you might also like: more by the author and on the same subjects.
- *Discover* has rows of books from categories you like. *Browse* filters by category, publisher and year.

<p align="center">
  <img src="docs/screenshots/bookshelf.png" alt="My bookshelf in the dark theme: shelves of book spines, a small pile of books lying flat, a snake plant and a trailing pothos" width="820">
  <br>
  <sub><i>My bookshelf: Reading now, Up next and Finished, each book's spine in the colours of its cover. A brass plaque names each shelf and counts its books, and a full shelf lays a few books flat.</i></sub>
</p>

**Notes and boards**
- Notes and quotes, tied to a Bible verse, a book or on their own.
- Boards as a list or a free canvas: lay out note cards, draw shapes and text, and draw with a pen in different colours and thicknesses.
- Undo and redo, and everything is saved automatically.
- A canvas of its own for every book of the Bible and every book in the library.

The app is a PWA and works on phones and computers, with a light and a dark theme.

| Folder | Contents |
| --- | --- |
| [`backend/`](backend) | ASP.NET Core 10 API (Clean Architecture, EF Core, PostgreSQL, xUnit tests) |
| [`frontend/`](frontend) | Angular 21 PWA with Tailwind |
| [`docker-compose.yml`](docker-compose.yml) | Deploying on Coolify (Postgres + backend + frontend) |

## Running locally

```bash
# Backend (Swagger via OpenAPI in Development)
cd backend/src/BibleStudy.Api
dotnet user-secrets set "ConnectionStrings:DefaultConnection" "Host=localhost;Database=selah;Username=postgres;Password=..."
dotnet user-secrets set "Jwt:Secret" "<at least 32 random characters>"
dotnet user-secrets set "BibleApi:ApiKey" "<key from scripture.api.bible>"
dotnet user-secrets set "Google:ClientId" "<optional: OAuth client ID for Google sign-in>"
dotnet user-secrets set "GoogleBooks:ApiKey" "<optional: Google Books API key>"
dotnet user-secrets set "Cors:AllowedOrigins:0" "http://localhost:4200"
dotnet run

# Frontend (http://localhost:4200) – point src/environments/environment.development.ts at the backend
cd frontend && npm ci && npm start
```

Migrations run automatically on startup.

## Deploying on Coolify

1. **New Resource → Docker Compose**, point it at this repo, compose file `docker-compose.yml`.
2. Set the variables from [`.env.example`](.env.example):

   | Variable | Description |
   | --- | --- |
   | `FRONTEND_URL` / `BACKEND_URL` | The public domains (CORS and the API address) |
   | `POSTGRES_PASSWORD` | Password for the bundled Postgres container |
   | `JWT_SECRET` | At least 32 random characters (`openssl rand -base64 48`). The app does not start without it |
   | `BIBLE_API_KEY` | Key for scripture.api.bible |
   | `GOOGLE_BOOKS_API_KEY` | Optional. Google Books API key (book search, descriptions, Discover, recommendations). Without it Open Library is used |
   | `GOOGLE_CLIENT_ID` | Optional. OAuth client ID for Google sign-in, see below |

3. Attach a domain to each service: `frontend` → port `8080`, `backend` → port `8080`.
4. Health check: `GET <BACKEND_URL>/health`.

Open Library and Wikipedia need no key.

> `BACKEND_URL` is baked into the frontend at **build** time – if it changes, the frontend must be rebuilt (Redeploy).
> Migrations run when the backend starts. Deploy the backend before the frontend when a change has a migration.

## Google sign-in

Optional. Without a client ID the "Continue with Google" button is hidden and `POST /api/auth/google` answers 503.

1. Google Cloud Console → APIs & Services → Credentials → *OAuth client ID*, type *Web application*.
2. *Authorized JavaScript origins*: the frontend's address(es), e.g. `https://selah.meghdadjafari.dev` and `http://localhost:4200`. No redirect URIs are needed.
3. Set the same client ID in both places:
   - Backend: `Google__ClientId` (locally `Google:ClientId` in user-secrets).
   - Frontend: the build variable `GOOGLE_CLIENT_ID` (locally `googleClientId` in `environment.development.ts`).

The client ID is not secret. The backend verifies every ID token with Google (signature, issuer, expiry and that it was issued for the client ID). An existing account is linked to Google only if Google has verified the same email address.

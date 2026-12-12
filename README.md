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
- Arrows that fasten to shapes and follow them when they move, with a label on the line: for character maps, family trees and how ideas connect.
- Undo and redo, and everything is saved automatically.
- A canvas of its own for every book of the Bible and every book in the library.

**AI tools**
- Ask an AI such as Claude to read your notes and draw a map on a canvas: *"Read my notes on the Joseph board and draw the people in Genesis 37–50 and how they are related."* Selah lays the map out beside what is already there, as a family tree, a journey from left to right or a web of ideas, with a title, shapes and colours. The board opens on the new map.
- With a full-access key the AI can also work for you: annotate and tidy a canvas, write notes and put them on boards, highlight verses, mark chapters read, make reading plans and add books to the library. *"Add the key verse under each person on the map, and move my notes beside the people they are about."*
- Works through Selah's [MCP server](mcp), with a key you make under *Settings → AI tools*. A key can read and add drawings; a key made with *Full access* can also write, change and delete notes, boards, drawings, highlights, plans and books. No key can touch your account. Keys expire after 30, 90 or 365 days, show when they were last used, and are removed when you change your password.

The app is a PWA and works on phones and computers, with a light and a dark theme.

| Folder | Contents |
| --- | --- |
| [`backend/`](backend) | ASP.NET Core 10 API (Clean Architecture, EF Core, PostgreSQL, xUnit tests) |
| [`frontend/`](frontend) | Angular 21 PWA with Tailwind |
| [`mcp/`](mcp) | MCP server for AI tools (TypeScript), hosted or run locally |
| [`docker-compose.yml`](docker-compose.yml) | Everything in one go (Postgres + backend + frontend + MCP server), locally or on Coolify |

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

# MCP server (optional, http://localhost:8080/mcp)
cd mcp && npm ci && npm run build && SELAH_API_URL=http://localhost:5266 node dist/http.js
```

Migrations run automatically on startup.

## Deploying on Coolify

Selah runs as three Coolify **Applications** from this repository, behind Cloudflare, plus a PostgreSQL database (for example a Coolify PostgreSQL resource).

For each: **New Resource → Public repository** → `https://github.com/Megjafari/selah`, branch `main`, build pack **Dockerfile**, and:

| Application | Base directory | Port | Domain (example) |
| --- | --- | --- | --- |
| `backend` | `/backend` | `8080` | `selah-api.example.com` |
| `frontend` | `/frontend` | `8080` | `selah.example.com` |
| `mcp` (optional, for AI tools) | `/mcp` | `8080` | `selah-mcp.example.com` |

**Environment variables**

| Application | Variable | Description |
| --- | --- | --- |
| `backend` | `ConnectionStrings__DefaultConnection` | `Host=…;Port=5432;Database=selah;Username=…;Password=…` |
| | `Jwt__Secret` | At least 32 random characters (`openssl rand -base64 48`). The app does not start without it |
| | `Cors__AllowedOrigins__0` | The frontend's address, e.g. `https://selah.example.com` |
| | `BibleApi__ApiKey` | Key for scripture.api.bible |
| | `GoogleBooks__ApiKey` | Optional. Book search, descriptions, Discover and recommendations; Open Library without it |
| | `Google__ClientId` | Optional. Google sign-in, see below |
| `frontend` (build variables) | `API_URL` | The backend's address, e.g. `https://selah-api.example.com` |
| | `GOOGLE_CLIENT_ID` | Optional. The same client ID as the backend |
| `mcp` | `SELAH_API_URL` | The backend's address, e.g. `https://selah-api.example.com` |

**Domains and Cloudflare.** Add a DNS record in Cloudflare for each domain (proxied, pointing at the Coolify server). With Cloudflare's SSL mode *Flexible*, Cloudflare serves HTTPS to visitors and talks to Coolify over HTTP, so set each domain's protocol to **http** in Coolify: with **https** there, Coolify redirects to HTTPS, Cloudflare comes back over HTTP, and the domain loops. Visitors and AI tools still use `https://`. (Safer is SSL mode *Full (strict)* with Coolify's certificates on every domain, so traffic is encrypted all the way; change it for all three at once.)

**Checks:** `GET https://<backend>/health` answers `Healthy`, and `GET https://<mcp>/health` answers `{"ok":true}`.

Open Library and Wikipedia need no key.

> `API_URL` is baked into the frontend at **build** time – if it changes, the frontend must be rebuilt (Redeploy).
> Migrations run when the backend starts. Deploy the backend before the frontend (and the MCP server) when a change has a migration.

**Docker Compose instead.** [`docker-compose.yml`](docker-compose.yml) runs everything, Postgres included, as one Coolify resource or locally (`docker compose up`), with the variables from [`.env.example`](.env.example). Attach a domain to each service (all listen on `8080`).

## Connecting an AI tool

1. In Selah, *Settings → AI tools* → make a key and copy it. Choose *Read and add* to let the AI only read and draw new maps, or *Full access* to let it also change and delete.
2. In Claude Code:
   ```bash
   claude mcp add --scope user --transport http selah https://<mcp domain>/mcp \
     --header "Authorization: Bearer selah_…"
   ```
3. `claude mcp list` should show `selah ✔ Connected`; the tools are there in the next session. When the key expires or you change your password, make a new one and run `claude mcp remove selah -s user` before adding it again.

The MCP server keeps no keys; each request carries its own, and the backend checks it. claude.ai and Claude Desktop custom connectors need OAuth, which Selah does not offer yet; run the server locally there instead (see [`mcp/README.md`](mcp/README.md)).

## Google sign-in

Optional. Without a client ID the "Continue with Google" button is hidden and `POST /api/auth/google` answers 503.

1. Google Cloud Console → APIs & Services → Credentials → *OAuth client ID*, type *Web application*.
2. *Authorized JavaScript origins*: the frontend's address(es), e.g. `https://selah.meghdadjafari.dev` and `http://localhost:4200`. No redirect URIs are needed.
3. Set the same client ID in both places:
   - Backend: `Google__ClientId` (locally `Google:ClientId` in user-secrets).
   - Frontend: the build variable `GOOGLE_CLIENT_ID` (locally `googleClientId` in `environment.development.ts`).

The client ID is not secret. The backend verifies every ID token with Google (signature, issuer, expiry and that it was issued for the client ID). An existing account is linked to Google only if Google has verified the same email address.

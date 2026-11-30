<p align="center">
  <img src="frontend/public/favicon.svg" alt="Selahs logga: ett pausmärke där ena stapeln är ett svärd" width="96" height="96">
</p>

<h1 align="center">Selah</h1>

<p align="center"><i>Paus och vila i Guds närvaro. Och Guds ord, Andens svärd.</i></p>

Personlig bibelstudie-app: läs Skriften på flera översättningar, markera verser, skriv anteckningar och följ din läshistorik med statistik och aktivitetsgraf. Flera användare, JWT-inloggning.

| Mapp | Innehåll |
| --- | --- |
| [`backend/`](backend) | ASP.NET Core 10 API (Clean Architecture, EF Core, PostgreSQL, xUnit-tester) |
| [`frontend/`](frontend) | Angular 21 PWA med Tailwind |
| [`docker-compose.yml`](docker-compose.yml) | Deploy på Coolify (Postgres + backend + frontend) |

## Köra lokalt

```bash
# Backend (Swagger via OpenAPI i Development)
cd backend/src/BibleStudy.Api
dotnet user-secrets set "ConnectionStrings:DefaultConnection" "Host=localhost;Database=selah;Username=postgres;Password=..."
dotnet user-secrets set "Jwt:Secret" "<minst 32 slumpade tecken>"
dotnet user-secrets set "BibleApi:ApiKey" "<nyckel från scripture.api.bible>"
dotnet user-secrets set "Cors:AllowedOrigins:0" "http://localhost:4200"
dotnet run

# Frontend (http://localhost:4200) – peka src/environments/environment.development.ts mot backend
cd frontend && npm ci && npm start
```

Migreringar körs automatiskt vid uppstart.

## Deploy på Coolify

1. **New Resource → Docker Compose**, peka på detta repo, compose-fil `docker-compose.yml`.
2. Sätt variablerna från [`.env.example`](.env.example):

   | Variabel | Beskrivning |
   | --- | --- |
   | `FRONTEND_URL` / `BACKEND_URL` | De publika domänerna (CORS och API-adress) |
   | `POSTGRES_PASSWORD` | Lösenord till den medföljande Postgres-containern |
   | `JWT_SECRET` | Minst 32 slumpade tecken (`openssl rand -base64 48`). Appen startar inte utan |
   | `BIBLE_API_KEY` | Nyckel till scripture.api.bible |

3. Koppla en domän per tjänst: `frontend` → port `8080`, `backend` → port `8080`.
4. Hälsokontroll: `GET <BACKEND_URL>/health`.

> `BACKEND_URL` bakas in i frontend vid **build** – ändras den måste frontend byggas om (Redeploy).
> Refresh-tokens lagras som hash sedan den här versionen, så alla blir utloggade en gång vid första deployen.

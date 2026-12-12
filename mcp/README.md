# Selah MCP server

Lets an AI tool such as Claude read your notes and boards in Selah and draw
maps on a canvas: character maps, family trees, journeys, how ideas connect.

| Tool | What it does |
| --- | --- |
| `list_boards` | Your boards, with their ids |
| `read_notes` | Notes on a board (`boardId`), or matching a search (`q`) |
| `read_canvas` | The text in each shape on a canvas and the arrows between them |
| `draw_graph` | Draws boxes and labelled arrows; Selah lays them out beside what is there |

It uses a key that can only read and add drawings: it cannot change or delete
anything, or touch your account.

## Hosted (recommended)

Runs on Coolify as an Application from this repository: build pack
Dockerfile, base directory `/mcp`, port `8080`, and `SELAH_API_URL` set to the
backend's address (see the main [README](../README.md#deploying-on-coolify)).
With Docker Compose it is the `mcp` service. It keeps no keys of its own; each
caller sends their own, and the backend checks it.

1. In Selah, go to **Settings → AI tools** and make a key. Copy it.
2. Add the server to your AI tool:
   ```sh
   claude mcp add --scope user --transport http selah https://mcp.example.com/mcp \
     --header "Authorization: Bearer selah_…"
   ```

claude.ai and Claude Desktop custom connectors sign in with OAuth and cannot
send a key yet; use the local setup below there.

## Local (stdio)

1. In Selah, go to **Settings → AI tools** and make a key. Copy it.
2. Build the server:
   ```sh
   cd mcp && npm ci && npm run build
   ```
3. Add it to your AI tool, with the key and the address of Selah's API.

   **Claude Code**
   ```sh
   claude mcp add selah \
     -e SELAH_API_KEY=selah_… \
     -e SELAH_API_URL=https://your-selah-api \
     -- node /path/to/selah/mcp/dist/index.js
   ```

   **Claude Desktop** (`claude_desktop_config.json`)
   ```json
   {
     "mcpServers": {
       "selah": {
         "command": "node",
         "args": ["/path/to/selah/mcp/dist/index.js"],
         "env": { "SELAH_API_KEY": "selah_…", "SELAH_API_URL": "https://your-selah-api" }
       }
     }
   }
   ```

Then ask, for example: *"Read my notes on the Joseph board and draw a map of
the people in Genesis 37–50 and how they are related."*

Keys expire (30, 90 or 365 days) and are removed when you change your
password; make a new one in Selah when that happens.

## Develop

```sh
npm test                                         # builds, then runs the tests
SELAH_API_URL=http://localhost:5266 node dist/http.js   # the hosted server, on :8080
```

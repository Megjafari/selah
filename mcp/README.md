# Selah MCP server

Lets an AI tool such as Claude work in Selah for you: read your notes, boards,
highlights, plans and library, draw maps on a canvas (character maps, family
trees, journeys, how ideas connect), and, with a full-access key, write and
tidy them up.

Every key can use these:

| Tool | What it does |
| --- | --- |
| `list_boards` | Your boards, with their ids |
| `read_notes` | Notes, filtered by board, text, passage, kind, workspace or library book |
| `read_canvas` | Every shape, text and arrow on a canvas with ids, places and colours, the note cards, and the area in use |
| `draw_graph` | Draws a titled map of shapes and labelled arrows, as a tree, a flow or a web, with colours and dashed lines; Selah lays it out beside what is there and the board opens on it |
| `read_passage` | The text of a Bible chapter or some of its verses (KJV or SKB) |
| `read_highlights` | Marked verses and their colours |
| `read_reading_progress` | How much of the Bible is read, and which chapters |
| `read_plans` | Reading plans, templates, and one plan's readings |
| `read_library` | The books on your shelves |
| `search_books` | Finds books by title, author, publisher or ISBN |

A key with **Full access** can also use these:

| Tool | What it does |
| --- | --- |
| `write_note`, `delete_note` | Make, change or delete notes, and put them on boards |
| `write_board`, `delete_board` | Make, rename or delete boards |
| `edit_canvas` | Add text, shapes and arrows exactly where wanted, change or remove them |
| `move_note_cards` | Move note cards on a canvas |
| `write_highlight`, `delete_highlight` | Mark verses with a colour, or unmark them |
| `set_chapter_read` | Mark a chapter read or unread |
| `create_plan`, `set_reading_done`, `delete_plan` | Make plans (from a template or your own), tick off readings, delete plans |
| `add_library_book`, `update_library_book`, `delete_library_book` | Add books, move them between shelves, rate them, remove them |

You choose when you make the key in **Settings → AI tools**: *Read and add*
(the default) cannot change or delete anything, so a leaked key cannot destroy
anything. *Full access* can. No key can touch your account, sign-in or keys.

## Hosted (recommended)

Runs on Coolify as an Application from this repository: build pack
Dockerfile, base directory `/mcp`, port `8080`, and `SELAH_API_URL` set to the
backend's address (see the main [README](../README.md#deploying-on-coolify)).
With Docker Compose it is the `mcp` service. It keeps no keys of its own; each
caller sends their own, and the backend checks it.

1. In Selah, go to **Settings → AI tools** and make a key (*Read and add* or
   *Full access*). Copy it.
2. Add the server to your AI tool:
   ```sh
   claude mcp add --scope user --transport http selah https://mcp.example.com/mcp \
     --header "Authorization: Bearer selah_…"
   ```

claude.ai and Claude Desktop custom connectors sign in with OAuth and cannot
send a key yet; use the local setup below there.

## Local (stdio)

1. In Selah, go to **Settings → AI tools** and make a key (*Read and add* or
   *Full access*). Copy it.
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

Then ask, for example: *"Read my notes on the Joseph board and draw a family
tree of the people in Genesis 37–50."* With a full-access key: *"Add the key
verse under each person on the map, and move my notes beside the people they
are about."*

Keys expire (30, 90 or 365 days) and are removed when you change your
password; make a new one in Selah when that happens. To swap the key in Claude
Code, run `claude mcp remove selah -s user` and add the server again.

## Develop

```sh
npm test                                         # builds, then runs the tests
SELAH_API_URL=http://localhost:5266 node dist/http.js   # the hosted server, on :8080
```

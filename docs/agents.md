# Building with an AI agent

An AI agent can build in BrickBench's [desktop app](desktop.md) while you watch. It places, paints, moves and removes bricks, looks at pictures of the model to check its work, and whatever it does for one request is one step you can undo. It can be:

- **in the Agent panel:** Claude Code; a coding agent that speaks the [Agent Client Protocol](https://agentclientprotocol.com) (Codex, Gemini CLI, OpenCode, Grok Build, Mistral Vibe); or GPT, Grok or a model on your own computer;
- **in a terminal:** Claude Code or any other agent that speaks [MCP](https://modelcontextprotocol.io).

The agent works only in the desktop app. Web pages, the hosted site's or one served from this repository, never connect to agents on your computer, so your login and API keys stay out of reach of every web page; their Agent panel points to the desktop app instead.

![The Agent panel: Claude Code putting a white picket fence round the sample cottage's garden, then painting the roof bricks the user selected dark blue](agent-panel.png)

1. Open the desktop app (from this repository, `bun run desktop`).
2. Click **Agent** in the top bar. Ask for something: "build a small red house with a door and two windows", "make the roof dark grey", "put a fence around it".

### What goes with a request

Under the message box:

- **Selected bricks** (on unless you untick it) sends the bricks you have selected with your request, so "paint these blue" or "move this up a layer" means them: the agent gets each one's id, part, colour and place (up to 200 of them, and how many more there are).
- **My view** sends which way you are looking at the model, and the agent can look at it from there, so "the wall on the left" means your left. With it off, agents see the model only from its sides, the top and the corner.

The chat notes under your words what went with them.

### Chat settings

- **Your instructions for the agent** go with every request, after BrickBench's own: "build in pastel colours", say, or "make walls two bricks thick". Claude Code and the models behind an API take them as they are at each request; a coding agent over ACP keeps those its conversation started with, so a change takes hold with the next new chat.
- **Limit changes per request** caps how many changes one request may make, 24 unless you set another number from 1 to 200.
  - Each call that changes the model counts once (placing, painting, moving or removing bricks, renaming, undoing), however many bricks it touches, and looking at the model is free.
  - A call that changes nothing, such as one whose bricks would all overlap, gives its change back.
  - At the cap the agent stops and says what is left, and you can ask it to carry on.
  - While a request runs, changes from agents in a terminal count towards it too.

The app remembers these settings.

### Claude Code

Unless you choose another agent (below), the chat runs [Claude Code](https://code.claude.com) on your computer with your own login, so Claude Code has to be installed. It gets the BrickBench tools and nothing else: no shell, no files, and none of your Claude Code hooks, plugins or settings files. That use of your login is meant for you on your own computer; if other people will use the chat, set `ANTHROPIC_API_KEY` for the app so it runs on an API key instead.

### Coding agents over ACP

The **Agent** list at the top of the panel offers the coding agents on your computer that speak the Agent Client Protocol, as SolidCraft's chat does. BrickBench looks for them where it looks for Claude Code (your PATH, and where npm, nvm, Volta, Bun, Homebrew and `~/.local/bin` put programs), and lists the others under **More agents** with how to install them. Choosing one starts a new conversation, and the app remembers it.

| Agent | Program BrickBench starts | Install |
|---|---|---|
| Codex | `codex-acp` | `npm install -g @agentclientprotocol/codex-acp` |
| Gemini CLI | `gemini --acp` | `npm install -g @google/gemini-cli` |
| OpenCode | `opencode acp` | `npm install -g @opencode/cli` |
| Grok Build | `grok agent stdio` | `npm install -g @xai-official/grok` |
| Mistral Vibe | `vibe-acp` | `uv tool install --python 3.14 mistral-vibe` |

- **It runs as you.** The agent runs on your computer under your own account with it (sign in to it as it says, before or when the chat asks you to), in an empty folder of its own.
- **It gets BrickBench's tools and nothing else.** BrickBench starts it when you first ask for something and opens a session whose only tools are BrickBench's: its MCP server, which the agent starts as the app's executable run as plain Node, with a token in a file only you can read. BrickBench offers the agent no files and no terminal, lets it use BrickBench's tools, and refuses anything else it asks to do, such as running a shell command, saying so in the chat; an agent that runs its own tools without asking runs them as it would in a terminal.
- **Its instructions** go into its system prompt where it takes one, otherwise in front of your first request.
- **Another agent that speaks ACP** can be offered too: open the app with `BRICKBENCH_ACP_COMMAND` set to its program and arguments as a JSON array, such as `["/opt/agent/bin/agent","--acp"]`, and `BRICKBENCH_ACP_NAME` to its name.
- **On Windows,** BrickBench finds only agents installed as programs (`.exe`), not npm's `.cmd` launchers.

### Other models: GPT, Grok, OpenRouter, or a model on your computer

Open the app from a terminal with `BRICKBENCH_AGENT_PROVIDER` set, and the chat runs that model instead. It gets the same tools and instructions as Claude Code, calls them by function calling, and sees the pictures `look` draws (a model that cannot see pictures carries on without them, and the chat says so). One request is still one step to undo.

| Provider | `BRICKBENCH_AGENT_PROVIDER` | API key | Model, unless `BRICKBENCH_AGENT_MODEL` says otherwise |
|---|---|---|---|
| [OpenAI](https://developers.openai.com/api/docs/models) (GPT) | `openai` | `OPENAI_API_KEY` | `gpt-6.2-sol` |
| [xAI](https://docs.x.ai/developers/models) (Grok) | `xai` | `XAI_API_KEY` | `grok-4.7` |
| [OpenRouter](https://openrouter.ai/models) | `openrouter` | `OPENROUTER_API_KEY` | none: set one |
| [Ollama](https://ollama.com), on your computer | `ollama` | none | none: set one that `ollama list` shows |
| [LM Studio](https://lmstudio.ai), on your computer | `lmstudio` | none | none: set one it has loaded |
| Any other OpenAI-compatible API | `custom`, with `BRICKBENCH_AGENT_BASE_URL` | the variable `BRICKBENCH_AGENT_API_KEY_VAR` names, if any | none: set one |

```bash
# Grok, with the API key from your xAI console in XAI_API_KEY
BRICKBENCH_AGENT_PROVIDER=xai bun run desktop

# or a model on this computer, through Ollama, in an installed app (on a Mac)
BRICKBENCH_AGENT_PROVIDER=ollama BRICKBENCH_AGENT_MODEL=qwen3.5:9b /Applications/BrickBench.app/Contents/MacOS/BrickBench
```

- Choose a model that handles tool calls well and can see pictures; small models on your computer manage simple builds.
- What you ask, and the model being built, go to the provider under your API key (with Ollama or LM Studio, only to wherever you run it). The bridge asks OpenAI and xAI not to store the conversation, and sends it whole with each request instead.
- There is no spending cap as there is for Claude Code; instead, a request stops after 60 rounds of tool calls.

### From a terminal

Agents in a terminal can build in the desktop app once you let them in: in the Agent panel, open **Agents in a terminal** and tick **Let agents in a terminal build here**. The panel then shows the command that adds BrickBench to Claude Code, with the paths of your copy of the app. On a Mac it is:

```bash
claude mcp add brickbench -e ELECTRON_RUN_AS_NODE=1 -- /Applications/BrickBench.app/Contents/MacOS/BrickBench "$HOME/Library/Application Support/BrickBench/agent/mcp.cjs"
```

On Windows and Linux it is the same command with the app's own program (on Linux, the AppImage, wherever you keep it) and the `mcp.cjs` the app writes in `%APPDATA%\BrickBench\agent` on Windows, or `~/.config/BrickBench/agent` on Linux. Then ask Claude Code to build something in BrickBench. If Claude Code says brickbench already exists, an entry left from an earlier setup, remove it with `claude mcp remove brickbench` and add it again.

The app's own executable runs BrickBench's MCP server as plain Node, with no window, so there is nothing else to install. Any MCP client can start it the same way, as it talks over standard input and output (stdio). A client that lists its servers in JSON takes it like this, with your own paths (JSON has no `$HOME`, so write out your home folder; on Windows, write each backslash twice):

```json
{
  "mcpServers": {
    "brickbench": {
      "command": "/Applications/BrickBench.app/Contents/MacOS/BrickBench",
      "args": ["/Users/you/Library/Application Support/BrickBench/agent/mcp.cjs"],
      "env": { "ELECTRON_RUN_AS_NODE": "1" }
    }
  }
}
```

- **How the server finds the app:** through a file the app writes in its own folder, readable only by you, holding the bridge's address and a token. The token is new each time the app opens, and the file goes when you untick the box or close the app.
- **While agents in a terminal are not let in,** every call says how to let them in, so an agent can tell you.
- **The app remembers the box,** and once the Agent panel has connected, the app connects by itself whenever it opens (until you click Disconnect). The panel needn't stay open: agents in a terminal build whenever the app is open.

### The tools agents get

| Tool | What it does |
|---|---|
| `get_model` | The model's name, size, parts and colours, and its bricks with their ids, optionally only those in a region |
| `find_parts` | Searches parts like the search box does, by words or [part pattern](part-patterns.md), and returns part ids with their sizes and patterns; with your sets added, also the colours you own and how many are left, or only your parts |
| `list_colors` | The colours, with names and LDraw codes |
| `list_owned_parts` | The parts of your sets, each part and colour with how many you own, the model uses and are left |
| `place_bricks` | Places up to 2,000 parts at once; refuses any that would overlap or leave the build area, with the reason, and points out bricks with nothing holding them up and parts the model now uses more of than you own |
| `paint_bricks`, `move_bricks`, `remove_bricks` | Change bricks named by id or reached by a region; painting, too, points out parts the model now uses more of than you own |
| `look` | A picture of the model from any side, or from where you are looking when you send your view, with bricks outlined if asked |
| `set_model_name`, `undo`, `clear_model` | Rename, undo steps, or start afresh (only when you ask) |

The server is listed on Glama, a directory of MCP servers:

[![BrickBench's MCP server on Glama](https://glama.ai/mcp/servers/xiujunma/brickbench/badges/score.svg)](https://glama.ai/mcp/servers/xiujunma/brickbench)

### Settings

Environment variables for the desktop app: open it from a terminal with them set.

| Variable | What it sets |
|---|---|
| `BRICKBENCH_AGENT_PORT` | The bridge's port, 7425 by default; when another program has it, the app takes a free one (agents in a terminal find it through the connection file) |
| `BRICKBENCH_AGENT_PROVIDER` | Who runs the chat's model: `claude` (Claude Code, the default), `openai`, `xai`, `openrouter`, `ollama`, `lmstudio` or `custom`. Set, it is the agent the app starts with, whatever was chosen in the panel last time; the others stay in the panel's list |
| `BRICKBENCH_AGENT_MODEL` | The model the chat uses: for Claude Code, such as `sonnet` or `opus` (its default otherwise); for the others, as the provider names it |
| `BRICKBENCH_AGENT_BUDGET_USD` | For Claude Code, the most one chat request may spend: $5 unless you set it, or `none` for no cap |
| `BRICKBENCH_CLAUDE` | Where the `claude` command is, if it is not on your PATH |
| `BRICKBENCH_AGENT_API_KEY_VAR` | The name of the environment variable that holds the API key, if not the provider's usual one (as in the table above) |
| `BRICKBENCH_AGENT_BASE_URL` | The API's address, ending in `/v1`: needed for `custom`, or to reach Ollama or LM Studio on another computer |
| `BRICKBENCH_AGENT_API` | `responses` or `chat`, to override how the bridge talks to the API: OpenAI and xAI use the Responses API, the rest Chat Completions |
| `BRICKBENCH_ACP_COMMAND` | Another coding agent that speaks ACP, for the panel's list: its program and arguments as a JSON array, such as `["/opt/agent/bin/agent","--acp"]` |
| `BRICKBENCH_ACP_NAME` | That agent's name in the list, "Custom agent" unless you set it |

### Security

The agent bridge:

- listens on this computer only (127.0.0.1);
- answers only requests addressed to this computer, which stops DNS rebinding;
- refuses every request that comes from a web page;
- takes tool calls only with a token: the chat's own agent gets one from the app, in a file only you can read rather than on its command line, and agents in a terminal get theirs from the file above while you let them in. Each token lasts as long as the bridge.

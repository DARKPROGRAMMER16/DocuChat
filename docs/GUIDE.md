# DocuChat: the step-by-step setup guide

**Who this is for:** you, on your Mac, starting from an empty folder and ending with DocuChat running on the internet.
**How to use it:** go top to bottom. Every step has three parts:

- **Do this**: commands you copy and paste into Terminal.
- **What it does**: the same thing in plain words.
- **Check it worked**: a quick test, so you never move on with something broken.

Each part also lists the **common errors** people hit and how to fix them.

This guide is about *setting things up and connecting them*. The actual app code (every file and what goes in it) is described in [TRD.md](./TRD.md). When this guide says "write `app/auth.py`", open the TRD section it names and build that file from it.

---

## 0. The big picture (read once, 2 minutes)

DocuChat has three pieces:

| Piece | What it is | Where it runs on your laptop | Where it runs online |
|---|---|---|---|
| **Frontend** | The website you click on (Next.js) | `http://localhost:3000` | Vercel |
| **Backend** | The Python server that reads PDFs and talks to the AI (FastAPI + LangChain) | `http://localhost:8000` | Render |
| **Supabase** | Logins, the database, and file storage | A local copy inside Docker (`http://127.0.0.1:54321`) | supabase.com |

And two kinds of AI model:

| Model | Job | On your laptop | Online |
|---|---|---|---|
| **Chat model** (the "brain") | Writes the answer | Ollama running `llama3.1:8b` (free, offline) | Groq running `openai/gpt-oss-120b` |
| **Embedding model** | Turns text into numbers so we can find the right passage | `BAAI/bge-small-en-v1.5` via FastEmbed | the same, inside the backend |

The flow when you ask a question: website → backend → (find matching passages in Supabase) → chat model → answer streams back to the website.

**Time plan** (from TRD §14): Day 1 backend and AI, Day 2 frontend, Day 3 deploy. This guide follows the same order:

| Part | What you do | When |
|---|---|---|
| 1 | Install tools on your Mac | Day 1 morning |
| 2 | Install Ollama and download models | Day 1 morning |
| 3 | Create the project folders and Git | Day 1 morning |
| 4 | Start Supabase locally and create the tables | Day 1 |
| 5 | Set up the backend and connect LangChain to the models | Day 1 |
| 6 | Set up the frontend | Day 2 |
| 7 | Run everything together and test | Day 2 evening |
| 8 | Get the cloud accounts and API keys | Day 3 morning |
| 9 | Deploy (Supabase cloud, Render, Vercel) | Day 3 |
| 10 | Troubleshooting cheat sheet | Any time |

---

## Part 1. Install the tools on your Mac

Open the **Terminal** app (press `Cmd + Space`, type "Terminal", press Enter). Everything below gets pasted there.

### 1.1 Homebrew (the Mac app installer for developers)

**Do this:**
```bash
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
```
At the end it prints a "Next steps" section with two or three lines starting with `echo` and `eval`. **Copy and run those lines too.** They add `brew` to your Terminal.

**What it does:** installs Homebrew, which lets you install everything else with one command each.

**Check it worked:**
```bash
brew --version
```
You should see something like `Homebrew 4.x.x`.

**Common errors:**
- `brew: command not found` → you skipped the "Next steps" lines. Close Terminal, open it again, and run them. On Apple Silicon Macs they look like `eval "$(/opt/homebrew/bin/brew shellenv)"`.
- It asks for a password → that's your Mac login password. Nothing shows while you type; that's normal.

### 1.2 Git, Node.js, Python tooling (uv), Supabase CLI

**Do this:**
```bash
brew install git node@22 uv supabase/tap/supabase
brew link --overwrite --force node@22
```

**What it does:**
- `git` saves versions of your code and pushes it to GitHub.
- `node@22` runs the Next.js frontend (Node 22 is the version the TRD assumes).
- `uv` is a fast Python manager. It installs Python 3.12 for you, creates the virtual environment, and installs packages. You won't need `pip` or `venv` directly.
- `supabase` is the Supabase command line tool. It runs a full local Supabase (database, auth, storage) on your laptop.

**Check it worked:**
```bash
git --version        # git version 2.x
node --version       # v22.x
npm --version        # 10.x or newer
uv --version         # uv 0.x
supabase --version   # 2.x
```

**Common errors:**
- `node --version` shows an old version → run `brew link --overwrite --force node@22`, then close and reopen Terminal.
- `supabase` not found → try `brew install supabase` (it is also in the main Homebrew list now).

### 1.3 Docker Desktop

The local Supabase runs inside Docker, and you'll use Docker again for deploying the backend.

**Do this:**
1. Go to https://www.docker.com/products/docker-desktop/ and download **Docker Desktop for Mac**. Pick **Apple Silicon** if your Mac has an M1/M2/M3/M4 chip (Apple menu → About This Mac → "Chip"), else **Intel**.
2. Open the downloaded `.dmg`, drag Docker to Applications, open it, and accept the terms. Skip sign-in if you like.
3. Wait until the whale icon in the top menu bar stops animating.

**What it does:** Docker runs small isolated "containers". Supabase's database, auth and storage each run in one.

**Check it worked:**
```bash
docker --version
docker run --rm hello-world
```
The second command prints "Hello from Docker!".

**Common errors:**
- `Cannot connect to the Docker daemon` → Docker Desktop isn't open. Open it and wait for the whale to settle.
- Your Mac gets slow → Docker Desktop → Settings → Resources: give it 4 GB of memory (Supabase needs about 2 GB). If your Mac has 8 GB total, close Docker when you aren't using Supabase.

### 1.4 A code editor

Install **VS Code** (https://code.visualstudio.com) or Cursor. In VS Code, install these extensions: Python, Pylance, ESLint, Tailwind CSS IntelliSense. Then press `Cmd + Shift + P`, type "shell command", and choose **Install 'code' command in PATH**, so `code .` opens a folder.

---

## Part 2. Install Ollama and download the models

Ollama runs open AI models on your own laptop for free. You'll use it during development so you don't spend API credits while testing.

### 2.1 Install Ollama

**Do this:** download the Mac app from https://ollama.com/download, open it, and drag it to Applications. Open Ollama once; a small llama icon appears in the menu bar.

(Homebrew option, same result: `brew install --cask ollama-app`)

**What it does:** installs Ollama and starts a small background server at `http://localhost:11434`. Your backend will send prompts there.

**Check it worked:**
```bash
ollama --version
curl http://localhost:11434
```
The second command prints `Ollama is running`.

**Common errors:**
- `curl: (7) Failed to connect` → the Ollama app isn't open. Open it from Applications. (Or run `ollama serve` in a separate Terminal window and leave it open.)

### 2.2 Pick the right model for your Mac

Check your memory: Apple menu → About This Mac → "Memory".

| Your Mac's memory | Chat model to use | Download size |
|---|---|---|
| 8 GB | `qwen2.5:3b` | ~2 GB |
| 16 GB (most common) | `llama3.1:8b` ← the TRD default | ~4.9 GB |
| 24 GB or more, and you want the same family as production | `gpt-oss:20b` | ~14 GB |

### 2.3 Download the chat model

**Do this** (use the one from the table):
```bash
ollama pull llama3.1:8b
```

**What it does:** downloads the model file once (a few minutes). It stays on your Mac for later.

**Check it worked:**
```bash
ollama list
ollama run llama3.1:8b "Say hi in five words"
```
`ollama list` shows the model; the second command prints a short reply. (The first reply can take 10 to 30 seconds while the model loads into memory. That's normal.) This is the "done when" for TRD task 1.1.

**Common errors:**
- Very slow replies or the Mac freezes → the model is too big for your memory. Use `qwen2.5:3b` and set `OLLAMA_MODEL=qwen2.5:3b` later in `backend/.env`.
- `pull model manifest: file does not exist` → typo in the model name. Check spelling against https://ollama.com/library.

### 2.4 The embedding model (nothing to do in Ollama)

You do **not** download the embedding model with Ollama. The backend uses FastEmbed, which downloads `BAAI/bge-small-en-v1.5` (~130 MB) automatically the first time it runs (step 5.5). We use the same embedding model on your laptop and online, so the search behaves identically everywhere.

---

## Part 3. Create the project folders and Git

### 3.1 Lay out the folders

Your docs are in `/Users/anuj/Desktop/Rajat/Gen AI/DocuChat`. We'll make that folder the project (the "repo") and move the docs into `docs/`, matching TRD §4.

**Do this:**
```bash
cd "/Users/anuj/Desktop/Rajat/Gen AI/DocuChat"
mkdir -p docs backend frontend
mv PRD.md FRD.md TRD.md docs/
ls
```
(Leave this `GUIDE.md` where it is, or move it into `docs/` too.)

**What it does:** creates the three main folders. The quotes around the path matter because "Gen AI" has a space.

**Check it worked:** `ls` shows `GUIDE.md  backend  docs  frontend`.

> The `frontend` folder must be **empty** before step 6.1, because `create-next-app` refuses to write into a folder with files in it. It's fine to delete it now (`rmdir frontend`) and let step 6.1 create it.

### 3.2 Start Git

**Do this:**
```bash
git init -b main
cat > .gitignore << 'EOF'
# secrets: never commit these
.env
.env.*
!.env.example

# Python
__pycache__/
.venv/
.cache/
*.pyc
.pytest_cache/
.ruff_cache/
.mypy_cache/

# Node / Next.js
node_modules/
.next/
out/
.vercel/

# Mac
.DS_Store

# Supabase local
supabase/.branches/
supabase/.temp/
EOF
git add .
git commit -m "Project docs and folder layout"
```

**What it does:** turns the folder into a Git repository and tells Git to never save secret files (`.env`) or big generated folders.

**Check it worked:** `git log --oneline` shows one commit.

**Common errors:**
- `Please tell me who you are` → run these once, with your details:
  ```bash
  git config --global user.name "Your Name"
  git config --global user.email "you@example.com"
  ```

---

## Part 4. Start Supabase locally and create the tables

This gives you a private Supabase on your laptop: database, login system, file storage and a web dashboard. No account needed yet.

### 4.1 Set up Supabase in the project

**Do this** (Docker Desktop must be open):
```bash
cd "/Users/anuj/Desktop/Rajat/Gen AI/DocuChat"
supabase init
```
Answer **N** to the VS Code / IntelliJ questions if asked.

**What it does:** creates a `supabase/` folder with a `config.toml` settings file.

### 4.2 Add the database tables (the "migration")

A migration is a SQL file that creates your tables. Supabase applies these files in order.

**Do this:**
```bash
supabase migration new init
```
This prints a path like `supabase/migrations/20261205123456_init.sql`. Open that file:
```bash
code supabase/migrations/*_init.sql
```
Paste in **the entire SQL block from TRD §5.2** (from `-- Extensions` down to the `create policy "read own pdfs"` statement) and save.

**What it does:** that SQL creates the `documents`, `chunks`, `messages` and `usage_daily` tables, turns on `pgvector` (so the database can store and search embeddings), adds the security rules, and creates the private `pdfs` storage bucket.

### 4.3 Start Supabase

**Do this:**
```bash
supabase start
```
The first time takes 5 to 10 minutes (it downloads the Docker images). When done, it prints a block like this:

```
         API URL: http://127.0.0.1:54321
          DB URL: postgresql://postgres:postgres@127.0.0.1:54322/postgres
      Studio URL: http://127.0.0.1:54323
     Mailpit URL: http://127.0.0.1:54324
 Publishable key: sb_publishable_...
      Secret key: sb_secret_...
      JWT secret: super-secret-jwt-token-with-at-least-32-characters-long
```

(Older CLI versions say `anon key` instead of "Publishable key", and `service_role key` instead of "Secret key". They work the same way here.)

**Keep this terminal output handy.** You can always see it again with `supabase status`.

Then apply your migration:
```bash
supabase db reset
```

**What it does:** `start` runs Supabase in Docker. `db reset` wipes the local database and runs every migration file, so your tables appear.

**Check it worked:**
1. Open **http://127.0.0.1:54323** (Supabase Studio).
2. Click **Table Editor**: you see `documents`, `chunks`, `messages`, `usage_daily`.
3. Click **Storage**: you see a bucket called `pdfs`.

That's the "done when" for TRD task 1.2.

**Common errors:**
- `Cannot connect to the Docker daemon` → open Docker Desktop.
- `port 54322 already in use` → another Supabase project or Postgres is running. Run `supabase stop --all`, or quit the other Postgres app.
- Error in your SQL during `db reset` → you copied only part of TRD §5.2. Re-copy the whole block, save, and run `supabase db reset` again.
- `type "vector" does not exist` → the `create extension if not exists vector with schema extensions;` line is missing from the top of the file.

**Daily routine:** `supabase start` when you begin working, `supabase stop` when you're done (your data is kept).

---

## Part 5. Backend: Python, FastAPI and LangChain

### 5.1 Create the Python project

**Do this:**
```bash
cd "/Users/anuj/Desktop/Rajat/Gen AI/DocuChat/backend"
uv init --app --python 3.12 --name docuchat-api --no-readme
rm -f main.py hello.py
mkdir -p app/routers app/services tests scripts
touch app/__init__.py app/routers/__init__.py app/services/__init__.py tests/__init__.py
```

**What it does:** `uv init` creates `pyproject.toml` (the list of your project's packages) and pins Python 3.12. `uv` downloads Python 3.12 itself if you don't have it. Then we create the folder layout from TRD §4.

### 5.2 Install the packages

**Do this:**
```bash
uv add fastapi "uvicorn[standard]" python-multipart pydantic pydantic-settings \
  "sqlalchemy[asyncio]" asyncpg pgvector supabase "pyjwt[crypto]" pymupdf \
  langchain-core langchain-text-splitters langchain-ollama langchain-groq langchain-openai \
  fastembed huggingface_hub limits "sentry-sdk[fastapi]" langsmith

uv add --dev pytest pytest-asyncio httpx ruff mypy
```

**What it does** (in plain words):

| Package | Why we need it |
|---|---|
| `fastapi`, `uvicorn` | The web server and the program that runs it |
| `python-multipart` | Lets FastAPI receive uploaded files |
| `pydantic-settings` | Reads settings from the `.env` file |
| `sqlalchemy`, `asyncpg`, `pgvector` | Talk to Postgres and its vector column |
| `supabase` | Upload and delete PDFs in Supabase Storage |
| `pyjwt[crypto]` | Checks that a login token is real |
| `pymupdf` | Opens PDFs and pulls out the text page by page |
| `langchain-core`, `langchain-text-splitters` | Prompts, messages, and the chunk splitter |
| `langchain-ollama`, `langchain-groq`, `langchain-openai` | Connect LangChain to Ollama, Groq and OpenRouter |
| `fastembed` | Runs the bge-small embedding model without PyTorch (keeps the server small) |
| `limits` | Rate limiting |
| `sentry-sdk`, `langsmith` | Error tracking and AI tracing |
| dev: `pytest` etc. | Tests and code checks |

It also creates `.venv/` (the project's private Python) and `uv.lock` (exact versions, used by Docker later).

**Check it worked:**
```bash
uv run python -c "import fastapi, langchain_ollama, langchain_groq, fastembed, fitz; print('all good')"
```
Prints `all good`.

**Common errors:**
- `No solution found when resolving dependencies` → usually a Python version clash. Make sure `pyproject.toml` says `requires-python = ">=3.12"`, then run the `uv add` again.
- Using `python` or `pip` directly installs into the wrong place. Always put `uv run` in front: `uv run python ...`, `uv run pytest`.

### 5.3 Create the backend `.env` file

Settings and secrets live in `.env`. It is git-ignored, so it never gets uploaded. `.env.example` is the same file with the secrets blanked out, and it *does* get committed so others know what to fill in.

**Do this:**
```bash
code .env
```
Paste this, then replace the three `paste-...` values with what `supabase status` shows:

```bash
ENV=local
SITE_URL=http://localhost:3000
CORS_ORIGINS=http://localhost:3000
LOG_LEVEL=DEBUG

# Supabase (local) - values from `supabase status`
SUPABASE_URL=http://127.0.0.1:54321
SUPABASE_SECRET_KEY=paste-the-Secret-key-here
SUPABASE_JWT_SECRET=paste-the-JWT-secret-here
DATABASE_URL=postgresql+asyncpg://postgres:postgres@127.0.0.1:54322/postgres
STORAGE_BUCKET=pdfs

# AI model: local Ollama for now
LLM_PROVIDER=ollama
LLM_FALLBACK_PROVIDER=none
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_MODEL=llama3.1:8b
OLLAMA_FAST_MODEL=llama3.1:8b

# Fill these in Part 8 (leave empty for now)
GROQ_API_KEY=
GROQ_MODEL=openai/gpt-oss-120b
GROQ_FAST_MODEL=openai/gpt-oss-20b
OPENROUTER_API_KEY=
OPENROUTER_MODEL=openai/gpt-oss-120b
OPENROUTER_FAST_MODEL=openai/gpt-oss-20b

# Embeddings (never change the model without re-processing every PDF)
EMBEDDINGS_PROVIDER=fastembed
EMBEDDING_MODEL=BAAI/bge-small-en-v1.5
EMBEDDING_DIM=384
FASTEMBED_CACHE_DIR=.cache/fastembed
HF_TOKEN=

# RAG settings
CHUNK_SIZE=1000
CHUNK_OVERLAP=200
TOP_K=8
MIN_SIMILARITY=0.40
HISTORY_MESSAGES=6
FIRST_TOKEN_TIMEOUT_S=60

# Limits
MAX_UPLOAD_MB=20
MAX_PAGES=200
MAX_DOCS_PER_USER=10
DAILY_MESSAGE_LIMIT=50
CHAT_RATE_LIMIT=20/minute
UPLOAD_RATE_LIMIT=10/hour
MAX_QUESTION_CHARS=1000
PROCESSING_TIMEOUT_MIN=10
SIGNED_URL_TTL_SEC=3600

# Observability (fill in Part 8)
LANGSMITH_TRACING=false
LANGSMITH_API_KEY=
LANGSMITH_PROJECT=docuchat-local
SENTRY_DSN=
```

Then make the shareable copy with the secrets removed:
```bash
sed -E 's/^(SUPABASE_SECRET_KEY|SUPABASE_JWT_SECRET|GROQ_API_KEY|OPENROUTER_API_KEY|LANGSMITH_API_KEY|HF_TOKEN|SENTRY_DSN)=.*/\1=/' .env > .env.example
```

**What it does:** these are the exact variables from TRD §10.1, with the "local" values. If you picked `qwen2.5:3b` in step 2.2, change `OLLAMA_MODEL` and `OLLAMA_FAST_MODEL` to that.

**Check it worked:** `git status` (run from the project root) shows `backend/.env.example` but **not** `backend/.env`.

### 5.4 Test: can LangChain talk to Ollama?

Before writing the real app, prove each connection with a tiny throwaway script.

**Do this:** create `scripts/check_llm.py`:
```python
# Quick check that LangChain can reach the chat model chosen in .env
import os
from langchain_core.messages import SystemMessage, HumanMessage

provider = os.environ["LLM_PROVIDER"]

if provider == "ollama":
    from langchain_ollama import ChatOllama
    llm = ChatOllama(base_url=os.environ["OLLAMA_BASE_URL"],
                     model=os.environ["OLLAMA_MODEL"], temperature=0.1)
elif provider == "groq":
    from langchain_groq import ChatGroq
    llm = ChatGroq(api_key=os.environ["GROQ_API_KEY"],
                   model=os.environ["GROQ_MODEL"], temperature=0.1)
elif provider == "openrouter":
    from langchain_openai import ChatOpenAI
    llm = ChatOpenAI(base_url="https://openrouter.ai/api/v1",
                     api_key=os.environ["OPENROUTER_API_KEY"],
                     model=os.environ["OPENROUTER_MODEL"], temperature=0.1)
else:
    raise SystemExit(f"Unknown LLM_PROVIDER: {provider}")

messages = [SystemMessage("You answer in one short sentence."),
            HumanMessage("What is a PDF?")]

print(f"Provider: {provider}\nStreaming answer: ", end="", flush=True)
for chunk in llm.stream(messages):
    print(chunk.content, end="", flush=True)
print()
```
Run it:
```bash
uv run --env-file .env python scripts/check_llm.py
```

**What it does:** `--env-file .env` loads your settings, the script builds the LangChain chat model for the provider in `LLM_PROVIDER`, and streams an answer word by word. This is exactly how the real `services/llm.py` (TRD §8.6) works, minus the fallback logic.

**Check it worked:** you see a one-sentence answer appear bit by bit.

**Common errors:**
- `Connection refused` / `ConnectError` → Ollama isn't running (step 2.1).
- `model "llama3.1:8b" not found` → you didn't pull it, or `.env` names a different model. Run `ollama list` and match the name exactly.

### 5.5 Test: do embeddings work?

**Do this:** create `scripts/check_embeddings.py`:
```python
# Quick check of the embedding model (downloads ~130 MB the first time)
import os
import numpy as np
from fastembed import TextEmbedding

model = TextEmbedding(os.environ["EMBEDDING_MODEL"],
                      cache_dir=os.environ["FASTEMBED_CACHE_DIR"])

QUERY_PREFIX = "Represent this sentence for searching relevant passages: "
passages = ["Either party may terminate this agreement with 30 days written notice.",
            "The office cafeteria serves lunch from noon to 2 pm."]
question = QUERY_PREFIX + "How much notice do I need to give to end the contract?"

p_vecs = np.array(list(model.embed(passages)))
q_vec = np.array(list(model.embed([question]))[0])

print("Vector length:", len(q_vec))  # must be 384
for text, v in zip(passages, p_vecs):
    score = float(np.dot(q_vec, v) / (np.linalg.norm(q_vec) * np.linalg.norm(v)))
    print(f"{score:.3f}  {text}")
```
Run it:
```bash
uv run --env-file .env python scripts/check_embeddings.py
```

**What it does:** turns two passages and one question into 384 numbers each, then measures how similar they are. This is the heart of RAG: the backend does the same thing to find the right page of a PDF.

**Check it worked:** `Vector length: 384`, and the contract sentence has a clearly **higher** score than the cafeteria one.

**Common errors:**
- Download fails → check your internet connection; the model comes from Hugging Face. Delete `.cache/fastembed` and retry.
- A length other than 384 → `EMBEDDING_MODEL` is wrong. It must be `BAAI/bge-small-en-v1.5` to match the `vector(384)` column.

### 5.6 A first running server

**Do this:** create `app/main.py` with a tiny starter (you'll replace it with the full version from TRD §4 and §7 next):
```python
from fastapi import FastAPI

app = FastAPI(title="DocuChat API")

@app.get("/health")
def health():
    return {"status": "ok", "version": "1.0.0"}
```
Run it:
```bash
uv run uvicorn app.main:app --reload --port 8000
```

**What it does:** starts the backend on port 8000. `--reload` restarts it every time you save a file, so leave this running in its own Terminal tab while you code.

**Check it worked:** in a **new** Terminal tab:
```bash
curl http://localhost:8000/health
```
Prints `{"status":"ok","version":"1.0.0"}`. Also open **http://localhost:8000/docs**: FastAPI makes a clickable page listing every endpoint, which is the easiest way to try them.

**Common errors:**
- `Address already in use` → something is already on port 8000. Stop it with `lsof -ti:8000 | xargs kill`, or use `--port 8001`.
- `ModuleNotFoundError: No module named 'app'` → run the command from inside `backend/`, not from `backend/app/`.

### 5.7 Build the real backend (TRD Day 1)

Now write the app files, in this order. Each row is one TRD task. After each, do its check before moving on.

| Order | Files | Build from | Check it worked |
|---|---|---|---|
| 1 | `app/config.py`, `app/db.py`, `app/errors.py`, `app/main.py` (CORS, request id), `app/routers/health.py` | TRD §4, §7.1, §7.3, §10.1 | `curl "localhost:8000/health?deep=1"` → `"db":"ok"` |
| 2 | `app/auth.py`, `app/deps.py` | TRD §9.2 | protected route gives 401 without a token (see 5.8 to get one) |
| 3 | `app/services/pdf.py`, `app/services/storage.py`, `app/routers/documents.py`, `app/models.py`, `app/schemas.py` | TRD §5, §6, §7.4 | upload a PDF with curl, see the row in Studio and the file in Storage |
| 4 | `app/services/embeddings.py`, `app/services/ingestion.py` | TRD §8.1–8.3 | after upload, status becomes `ready` and `chunks` has rows with page numbers |
| 5 | `retrieval.py`, `prompts.py`, `llm.py`, `citations.py`, `chat_service.py`, `routers/chat.py`, `services/usage.py`, `routers/usage.py` | TRD §5.3, §7.5, §7.6, §8.4–8.7 | streamed answer with curl (5.9) |
| 6 | `tests/` | TRD §13.2 | `uv run pytest` is green |

Two tips:
- **`config.py`** uses `pydantic-settings`, which reads `.env` automatically, so the server picks up your settings without `--env-file`.
- **`llm.py`** is the same idea as `scripts/check_llm.py`, plus the fallback loop from TRD §8.6. Switching between Ollama, Groq and OpenRouter is then just a change to `LLM_PROVIDER` in `.env`.

### 5.8 Get a login token for testing (local)

The API needs you to be logged in. Before the frontend exists, make a test user and get a token by hand.

**Do this:**
```bash
# 1. Sign up a test user (publishable key from `supabase status`)
export SB_URL=http://127.0.0.1:54321
export SB_KEY=paste-the-Publishable-key-here

curl -s "$SB_URL/auth/v1/signup" -H "apikey: $SB_KEY" -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"test-password-123"}'
```
2. Open **http://127.0.0.1:54324** (Mailpit, the fake inbox) and click the confirmation link in the email. (If the signup already returned an `access_token`, confirmations are off locally and you can skip this.)
```bash
# 3. Log in and save the token
export TOKEN=$(curl -s "$SB_URL/auth/v1/token?grant_type=password" -H "apikey: $SB_KEY" \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"test-password-123"}' \
  | python3 -c "import sys, json; print(json.load(sys.stdin)['access_token'])")
echo $TOKEN | cut -c1-30
```

**What it does:** creates a user in your local Supabase and saves their access token in `$TOKEN` (it lasts one hour; rerun step 3 when it expires).

**Check it worked:** the last line prints the start of a long token (`eyJ...`).

### 5.9 Try the whole AI pipeline with curl

Once the backend is built (5.7), test it end to end. Use any small text PDF, for example a resume.

```bash
# Upload
curl -s -X POST http://localhost:8000/api/v1/documents \
  -H "Authorization: Bearer $TOKEN" -F "file=@$HOME/Downloads/sample.pdf"
# → copy the "id" from the reply
export DOC=paste-the-id-here

# Wait until status is "ready"
curl -s http://localhost:8000/api/v1/documents/$DOC -H "Authorization: Bearer $TOKEN"

# Ask a question (-N shows the stream live)
curl -N -X POST http://localhost:8000/api/v1/documents/$DOC/messages \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"content":"What is this document about?"}'
```

**Check it worked:** you see `event: start`, many `event: token` lines, then `event: citations` and `event: done`. Also ask something unrelated ("What is the capital of France?"): the answer should be *"I couldn't find that in this document."* That's the "done when" for TRD task 1.7.

**Common errors:**
- `401 UNAUTHENTICATED` → token expired (redo 5.8 step 3) or `SUPABASE_JWT_SECRET` in `.env` doesn't match `supabase status`.
- Status stays `processing` → look at the backend Terminal tab for a Python error. A scanned (image-only) PDF ends as `failed` with `NO_TEXT`, which is correct.
- Stream starts but no tokens for a long time → the local model is loading. `FIRST_TOKEN_TIMEOUT_S=60` gives it time. Make sure Ollama is open.

Commit your work:
```bash
cd .. && git add . && git commit -m "Backend and RAG pipeline" && cd backend
```

---

## Part 6. Frontend: Next.js, Tailwind and shadcn/ui

### 6.1 Create the Next.js app

**Do this:**
```bash
cd "/Users/anuj/Desktop/Rajat/Gen AI/DocuChat"
npx create-next-app@latest frontend --ts --tailwind --eslint --app --src-dir --import-alias "@/*" --use-npm
```
If it asks more questions (for example about Turbopack or the React Compiler), press Enter to accept the default.

**What it does:** creates a Next.js 16 app in `frontend/` with TypeScript, Tailwind CSS 4, the App Router, and a `src/` folder, matching TRD §3.1 and §4.

**Check it worked:**
```bash
cd frontend
npm run dev
```
Open **http://localhost:3000**: you see the Next.js welcome page. Press `Ctrl + C` to stop. This is the "done when" for TRD task 2.1.

**Common errors:**
- `The directory frontend contains files that could conflict` → `frontend/` isn't empty. Delete it (`rm -rf frontend`) and run again.

### 6.2 Add shadcn/ui (ready-made buttons, dialogs and so on)

**Do this:**
```bash
npx shadcn@latest init
```
Accept the defaults (pick "Neutral" as the base colour if asked). Then add the components the TRD lists:
```bash
npx shadcn@latest add button input label card dialog alert-dialog dropdown-menu badge progress skeleton tooltip textarea separator avatar sonner
```

**What it does:** copies nicely styled, accessible components into `src/components/ui/`. You own the code and can edit it.

**Check it worked:** `ls src/components/ui` lists `button.tsx`, `dialog.tsx`, etc.

### 6.3 Install the other frontend packages

**Do this:**
```bash
npm install @supabase/supabase-js @supabase/ssr @tanstack/react-query eventsource-parser \
  react-markdown remark-gfm zod react-hook-form @hookform/resolvers lucide-react
```

**What it does:**

| Package | Why |
|---|---|
| `@supabase/supabase-js`, `@supabase/ssr` | Login, signup, sessions stored in cookies |
| `@tanstack/react-query` | Fetches and caches data, and polls while a PDF is processing |
| `eventsource-parser` | Reads the streamed answer from the backend |
| `react-markdown`, `remark-gfm` | Shows answers with bold, lists and tables |
| `zod`, `react-hook-form`, `@hookform/resolvers` | Login and signup forms with validation |
| `lucide-react` | Icons |

(Sentry for the frontend is added on Day 3 with its own wizard, see 8.4.)

### 6.4 Create the frontend `.env.local`

**Do this:**
```bash
cat > .env.local << 'EOF'
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=paste-the-Publishable-key-here
NEXT_PUBLIC_API_URL=http://localhost:8000
NEXT_PUBLIC_SITE_URL=http://localhost:3000
NEXT_PUBLIC_SENTRY_DSN=
EOF
sed -E 's/^(NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)=.*/\1=/' .env.local > .env.example
```
Then replace `paste-the-Publishable-key-here` in `.env.local` with the publishable (anon) key from `supabase status`.

**What it does:** tells the website where Supabase and your backend live. Anything starting with `NEXT_PUBLIC_` is visible in the browser, which is why **only** the publishable key goes here, never the secret key.

**Check it worked:** restart `npm run dev` (Next.js only reads env files at start).

### 6.5 Build the frontend (TRD Day 2)

| Order | What | Build from | Check it worked |
|---|---|---|---|
| 1 | `lib/supabase/client.ts`, `server.ts`, `src/proxy.ts`, auth pages, `auth/callback/route.ts` | TRD §9.1 | sign up, confirm in Mailpit (http://127.0.0.1:54324), log in, log out |
| 2 | `lib/api.ts`, `types/api.ts`, document list, upload with progress, rename, delete, usage | TRD §7.2, §11 | upload → Processing → Ready updates by itself |
| 3 | Chat screen, `lib/sse.ts`, `useChatStream`, citation chips, stop, retry, clear | TRD §11, FRD | answer streams in, page chips appear, follow-ups work |
| 4 | Responsive pass and dark mode | FRD T16 | looks right at 360, 768, 1024 and 1440 px in browser dev tools |
| 5 | Landing page | PRD | looks presentable |

Note: in Next.js 16 the file that protects pages is `src/proxy.ts` (older tutorials call it `middleware.ts`).

---

## Part 7. Run everything together and test

You'll have **four** things running. Use separate Terminal tabs (`Cmd + T`).

| Tab | Command | Leave it running? |
|---|---|---|
| 1 | Open the Ollama app (or `ollama serve`) | yes |
| 2 | `cd ".../DocuChat" && supabase start` | it runs in the background; the tab is free afterwards |
| 3 | `cd ".../DocuChat/backend" && uv run uvicorn app.main:app --reload --port 8000` | yes |
| 4 | `cd ".../DocuChat/frontend" && npm run dev` | yes |

(`...` is `/Users/anuj/Desktop/Rajat/Gen AI`; keep the quotes.)

**The full test (5 minutes):**
1. Go to http://localhost:3000 and sign up with a new email.
2. Open http://127.0.0.1:54324 and click the confirmation link.
3. Log in, upload a PDF, and watch it go from Processing to Ready.
4. Ask three questions: a direct fact, a follow-up ("and what about the second one?"), and something off-topic.
5. Click a page citation chip, rename the PDF, then delete it.
6. Check Studio (http://127.0.0.1:54323): the PDF's rows and storage file are gone.

Then run the backend tests:
```bash
cd backend && uv run pytest -q
```
And the frontend checks:
```bash
cd ../frontend && npm run lint && npm run build
```

The complete list of things to verify is the **acceptance checklist in FRD §9**.

---

## Part 8. Create the cloud accounts and API keys

Do this at the start of Day 3. All of these have free tiers. Store every key in a password manager, and only ever paste them into `.env` files or the hosting dashboards, never into code.

### 8.1 GitHub
1. Create a new **empty** repository at https://github.com/new, named `docuchat` (no README, no .gitignore; you already have them).
2. Connect and push:
   ```bash
   cd "/Users/anuj/Desktop/Rajat/Gen AI/DocuChat"
   git remote add origin https://github.com/YOUR-USERNAME/docuchat.git
   git push -u origin main
   ```
**Check it worked:** the repo page on GitHub shows `backend/`, `frontend/`, `docs/`, `supabase/`, and **no** `.env` files.

### 8.2 Groq (the production AI model)
1. Sign up at https://console.groq.com.
2. Go to **API Keys** → **Create API Key**. Copy it (starts with `gsk_`).
3. Check the model names on https://console.groq.com/docs/models: confirm `openai/gpt-oss-120b` and `openai/gpt-oss-20b` are still listed.
4. Test it from your laptop. In `backend/.env`, set `GROQ_API_KEY=gsk_...` and `LLM_PROVIDER=groq`, then:
   ```bash
   cd backend && uv run --env-file .env python scripts/check_llm.py
   ```
   You should get a fast answer. Set `LLM_PROVIDER` back to `ollama` for everyday work if you like.

### 8.3 OpenRouter (backup AI model)
1. Sign up at https://openrouter.ai and create a key under **Keys** (starts with `sk-or-`).
2. Put it in `OPENROUTER_API_KEY`, set `LLM_PROVIDER=openrouter`, and run `check_llm.py` again. (A few dollars of credit avoids the heavy rate limits of `:free` models.)

That's the "done when" for TRD task 3.2: the same question answered by both providers.

### 8.4 LangSmith and Sentry (optional, but nice for a portfolio)
- **LangSmith** (https://smith.langchain.com): Settings → API Keys → create. Set `LANGSMITH_TRACING=true` and `LANGSMITH_API_KEY=lsv2_...`. Every LangChain call now appears as a trace you can inspect, including which passages were retrieved and their scores.
- **LangSmith env vars:** LangChain reads the `LANGSMITH_*` variables from the process environment, not through `app/config.py`. On Render they are real environment variables, so tracing just works. Locally, start the backend with `uv run --env-file .env uvicorn app.main:app --reload --port 8000` to trace.
- **Sentry** (https://sentry.io): create two projects, "Python / FastAPI" and "Next.js". Put the backend DSN in `SENTRY_DSN` (Render) and the Next.js DSN in `NEXT_PUBLIC_SENTRY_DSN` (Vercel, then redeploy). The code is already in place (`app/observability.py`, `src/instrumentation-client.ts`), so don't run the Sentry wizard. Each stays off while its DSN is empty.

### 8.5 Supabase cloud project
1. Sign up at https://supabase.com → **New project**. Name it `docuchat`, set a strong database password (save it), and pick the area closest to you. The form may offer only a general area (for example "Asia Pacific") and choose the data centre itself; see which one it picked under Project Settings → General (for example `ap-northeast-2`, Seoul). **Later, put Render in its region closest to that one** (Render offers Oregon, Ohio, Virginia, Frankfurt and Singapore; for Asia that is Singapore).
2. Push your tables to it:
   ```bash
   cd "/Users/anuj/Desktop/Rajat/Gen AI/DocuChat"
   supabase login
   supabase link --project-ref YOUR-PROJECT-REF
   supabase db push --remote --dry-run   # lists what will be applied
   supabase db push --remote
   ```
   Supabase CLI 3.x pushes to the **local** database unless you pass `--remote` (it then says "Local database is up to date" and the cloud stays empty). Check with `supabase migration list --remote`: the local and remote columns should match.
   The project ref is the random string in your project URL (`https://supabase.com/dashboard/project/<ref>`).
3. Collect the values you'll need:

| What | Where in the Supabase dashboard | Goes into |
|---|---|---|
| Project URL `https://<ref>.supabase.co` | Project Settings → API (or Data API) | `SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_URL` |
| Publishable key `sb_publishable_...` | Project Settings → API Keys | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (frontend only) |
| Secret key `sb_secret_...` | Project Settings → API Keys | `SUPABASE_SECRET_KEY` (backend only) |
| Session pooler connection string | **Connect** button (top bar) → Session pooler | `DATABASE_URL`, after changing `postgresql://` to `postgresql+asyncpg://` and filling in your DB password |

4. Project Settings → **JWT Keys**: make sure the project uses the new asymmetric signing keys (migrate if it only has the legacy secret). Your backend checks tokens with them (TRD §9.2), so `SUPABASE_JWT_SECRET` stays empty in production.

**Check it worked:** Table Editor shows your four tables; Storage shows a **private** `pdfs` bucket.

**Common errors:**
- `supabase db push` asks for a password → it's the database password from step 1.
- Backend can't connect to the cloud DB → you used the "Direct connection" string (IPv6 only on the free plan). Use the **Session pooler** one (port 5432).

---

## Part 9. Deploy

### 9.1 Add the Dockerfile and test it on your laptop

Render runs your backend inside Docker.

**Do this:**
1. `backend/Dockerfile` and `backend/.dockerignore` are in the repo (TRD §16.2). The image holds only the locked packages, `app/` and the embedding model; `.env`, tests, scripts and evals stay out.
2. Build and run it locally, limited to the 512 MB a Render free instance has:
   ```bash
   cd backend
   docker build -t docuchat-api .
   docker run --rm --memory=512m -p 8000:8000 --env-file .env \
     -e OLLAMA_BASE_URL=http://host.docker.internal:11434 \
     -e SUPABASE_URL=http://host.docker.internal:54321 \
     -e DATABASE_URL=postgresql+asyncpg://postgres:postgres@host.docker.internal:54322/postgres \
     -e FASTEMBED_CACHE_DIR=/app/models \
     docuchat-api
   ```

**What it does:** packages Python, your code and the embedding model into one image. Inside Docker, `localhost` means "the container itself", so we point it at `host.docker.internal`, which means "my Mac". `FASTEMBED_CACHE_DIR=/app/models` is where the model is baked in; your `.env` probably says `.cache/fastembed`, which the container can't write to, so it would fail at startup.

**Check it worked:** `curl localhost:8000/health` returns ok, `curl "localhost:8000/health?deep=1"` shows `"db":"ok"`, and `docker stats` stays well under 512 MB while a PDF is processed (about 400 MB at peak).

**Common errors:**
- `uv.lock not found` / `--frozen` error → run `uv lock` in `backend/`, commit `uv.lock`, rebuild.
- Image build is slow the first time → normal; it downloads Python and the model.

### 9.2 Backend on Render
1. Sign up at https://render.com with GitHub.
2. **New** → **Web Service** → pick your `docuchat` repo.
3. Settings:
   - **Root Directory:** `backend`
   - **Language / Runtime:** Docker
   - **Region:** the Render region closest to your Supabase project (Singapore for an Asia Pacific project such as Seoul)
   - **Instance Type:** Free
   - **Health Check Path:** `/health` (under Advanced)
4. **Environment Variables:** add every variable from TRD §10.1, using the **Production** column. The important differences from your laptop:

```bash
ENV=production
SITE_URL=https://placeholder.vercel.app      # fix after step 9.3
CORS_ORIGINS=https://placeholder.vercel.app  # fix after step 9.3
SUPABASE_URL=https://<ref>.supabase.co
SUPABASE_SECRET_KEY=sb_secret_...
SUPABASE_JWT_SECRET=
DATABASE_URL=postgresql+asyncpg://postgres.<ref>:<db-password>@aws-0-<region>.pooler.supabase.com:5432/postgres
LLM_PROVIDER=groq
LLM_FALLBACK_PROVIDER=openrouter
GROQ_API_KEY=gsk_...
OPENROUTER_API_KEY=sk-or-...
FASTEMBED_CACHE_DIR=/app/models
EMBEDDING_THREADS=1
FIRST_TOKEN_TIMEOUT_S=15
LANGSMITH_PROJECT=docuchat-prod
LOG_LEVEL=INFO
```
   (Tip: Render has "Add from .env" where you can paste many lines at once. If you paste from your local `.env`, make sure `FASTEMBED_CACHE_DIR` ends up as `/app/models`, or delete it so the image default applies: the local value `.cache/fastembed` makes startup fail.)
5. Click **Deploy**. Watch the logs.

**Check it worked:** open `https://<your-service>.onrender.com/health` → `{"status":"ok"...}`, and `/health?deep=1` shows `"db":"ok"`.

**Common errors:**
- Deploy fails with "out of memory" → the free instance has ~512 MB. Set `EMBEDDINGS_PROVIDER=hf_api` and add an `HF_TOKEN` (free from https://huggingface.co/settings/tokens).
- First request takes ~1 minute → the free service sleeps after 15 minutes idle. That's expected; the frontend shows a "waking up" banner.
- `db: error` → wrong `DATABASE_URL`. Re-copy the Session pooler string, keep `+asyncpg`, and check the password.

### 9.3 Frontend on Vercel
1. Sign up at https://vercel.com with GitHub.
2. **Add New** → **Project** → import `docuchat`.
3. **Root Directory:** `frontend`. Framework: Next.js (auto-detected).
4. **Environment Variables:**
   ```bash
   NEXT_PUBLIC_SUPABASE_URL=https://<ref>.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
   NEXT_PUBLIC_API_URL=https://<your-service>.onrender.com
   NEXT_PUBLIC_SITE_URL=https://placeholder.vercel.app
   ```
5. **Deploy**. Copy your real URL (for example `https://docuchat-rajat.vercel.app`).

### 9.4 Connect the pieces with the final URL
Now that you know the real website address, update it everywhere:

| Where | Setting | New value |
|---|---|---|
| Vercel → Settings → Environment Variables | `NEXT_PUBLIC_SITE_URL` | your Vercel URL → then **Redeploy** |
| Render → Environment | `SITE_URL`, `CORS_ORIGINS` | your Vercel URL (no trailing slash) → saves and redeploys |
| Supabase → Authentication → URL Configuration | Site URL | your Vercel URL |
| Same page | Redirect URLs | `https://<your-app>.vercel.app/auth/callback` and `http://localhost:3000/auth/callback` |

**Optional: Google login** (TRD §9.3). In Google Cloud Console → APIs & Services → Credentials → Create OAuth client ID (Web application), redirect URI `https://<ref>.supabase.co/auth/v1/callback`. Paste the client ID and secret into Supabase → Authentication → Sign In / Providers → Google. Skip this if time is short.

**Optional: emails.** Supabase's built-in email sender has a low hourly limit. For a public demo, add free custom SMTP (for example Resend) under Authentication → Emails → SMTP.

### 9.5 Final check on the live site
Run the **FRD §9 acceptance checklist** on your Vercel URL, on your laptop **and** on your phone. Sign up, confirm the email, upload, ask, follow up, delete.

**Common errors:**
- Browser console says **CORS error** → `CORS_ORIGINS` on Render doesn't exactly match your Vercel URL (check `https`, no trailing slash), or the backend hasn't redeployed yet.
- Confirmation email link goes to `localhost` → Supabase Site URL / Redirect URLs not updated (9.4).
- Login works but every API call is `401` → the backend can't verify tokens. Check `SUPABASE_URL` on Render and that JWT signing keys are enabled (8.5 step 4).

---

## Part 10. Troubleshooting cheat sheet

| Symptom | Likely cause | Fix |
|---|---|---|
| `command not found: brew/uv/supabase` | Terminal not refreshed | Close and reopen Terminal |
| `Cannot connect to the Docker daemon` | Docker Desktop closed | Open it, wait for the whale |
| Supabase ports in use | Old stack still running | `supabase stop --all` then `supabase start` |
| Tables missing locally | Migration not applied | `supabase db reset` |
| `Connection refused` to `:11434` | Ollama not running | Open the Ollama app |
| AI answers very slowly locally | Model too big for RAM | Use `qwen2.5:3b` |
| `401` from backend | Token expired or wrong secret | New token (5.8); match `SUPABASE_JWT_SECRET` |
| Upload stuck on Processing | Error in ingestion | Read the backend Terminal / Render logs |
| `NO_TEXT` error | Scanned PDF (only images) | Expected; v1 doesn't do OCR |
| Answer always "couldn't find" | Similarity too strict, wrong embeddings, or the right passage is not retrieved | Check scores in LangSmith or `backend/evals/reports/`; try `MIN_SIMILARITY=0.35` or a higher `TOP_K` |
| Next.js ignores new env values | Env read only at start | Stop and rerun `npm run dev` |
| CORS error in browser | Origin mismatch | `CORS_ORIGINS` must equal the site URL exactly |
| Phone shows "Blocked cross-origin request to Next.js dev resource" | Dev server only trusts `localhost` | Already allowed for LAN IPs in `next.config.ts`; restart `npm run dev`. Then follow "Testing on a phone" below |
| Render first request slow | Free tier sleeping | Normal; wait ~1 min |
| Groq `model_decommissioned` | Model retired | Pick a current one from https://console.groq.com/docs/models, update `GROQ_MODEL` |

**Daily start-up, in short:**
```bash
# open Docker Desktop and Ollama first
cd "/Users/anuj/Desktop/Rajat/Gen AI/DocuChat" && supabase start
cd backend && uv run uvicorn app.main:app --reload --port 8000      # tab 1
cd frontend && npm run dev                                          # tab 2
```
**Shut down:** `Ctrl + C` in both tabs, then `supabase stop`.

**Testing on a phone over Wi-Fi (local stack).** The phone's browser can't use `localhost` or `127.0.0.1`: those mean the phone itself. Use the Mac's LAN IP (`ipconfig getifaddr en0`, e.g. `192.168.1.2`) everywhere the browser connects:
1. `frontend/.env.local`: `NEXT_PUBLIC_SUPABASE_URL=http://192.168.1.2:54321` and `NEXT_PUBLIC_API_URL=http://192.168.1.2:8000`.
2. `backend/.env`: add the phone's origin to CORS, `CORS_ORIGINS=http://localhost:3000,http://192.168.1.2:3000`.
3. Start the backend on all interfaces: `uv run uvicorn app.main:app --reload --host 0.0.0.0 --port 8000`, then restart `npm run dev`.
4. On the phone (same Wi-Fi), open `http://192.168.1.2:3000`. Use the same address on the Mac, so both share one login.

`next.config.ts` already allows private LAN addresses for the dev server (`allowedDevOrigins`). Over plain `http` the page isn't a secure context, so **Copy** shows an error there; it works on the deployed HTTPS site. Email links (password reset) still point to `localhost:3000`, so open them on the Mac. Put the two env files back to `localhost` when you're done, or the app breaks when the Mac's IP changes.

---

## Where to look next
- **What to build, file by file:** [TRD.md](./TRD.md) §4 (folders), §5 (database), §7 (API), §8 (RAG pipeline), §14 (day-by-day plan).
- **How each screen should behave and every error message:** [FRD.md](./FRD.md).
- **Why the app exists and what's in or out of scope:** [PRD.md](./PRD.md).

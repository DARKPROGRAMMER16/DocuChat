# PRD: DocuChat, a "Chat with your PDF" web app

| | |
|---|---|
| Document | Product Requirements Document (PRD) |
| Version | 1.0 (5 December 2026) |
| Owner | Rajat |
| Status | Ready to build |
| Related docs | [FRD.md](./FRD.md) (what each feature does, screen by screen) and [TRD.md](./TRD.md) (how to build it) |

> "DocuChat" is a working name. Change it freely; nothing in the build depends on it.

---

## 1. The idea in plain language

Long PDFs are slow to read. DocuChat lets you upload a PDF, such as a research paper, a contract, a manual or class notes, and then ask questions about it in normal language, as if you were chatting with someone who has read the whole thing.

Every answer:

- comes **only from your PDF**, not from the internet or the AI's general knowledge,
- shows **which page** it came from, so you can check it yourself,
- appears **word by word** as it is written, so you are never staring at a blank screen.

Each PDF has its **own separate chat**. Questions about your contract never mix with questions about your textbook. You need an **account** to use it, and nobody else can see your PDFs or chats. It works on a **phone** as well as a laptop.

If the answer is not in the PDF, DocuChat says so honestly instead of making something up.

### How it works, in one picture

```
 You upload a PDF ──► DocuChat reads it and splits it into small passages
                       and remembers what each passage is about
                                     │
 You ask a question ──► DocuChat finds the 8 passages that best match
                       your question
                                     │
                       An AI model writes an answer using ONLY those
                       passages, and names the pages it used
                                     │
 You see the answer, word by word, with page references you can check
```

This technique is called **RAG (Retrieval-Augmented Generation)**: the AI first *retrieves* the relevant parts of your document, then *generates* an answer from them.

---

## 2. Why build this

| Goal | What it means |
|---|---|
| **Portfolio piece** | Show an end-to-end Gen AI product: frontend, backend, AI pipeline, auth, database and deployment, live on a public URL. |
| **Learn LangChain in practice** | Use LangChain for document loading, text splitting, embeddings, prompts and model switching. |
| **Open models only** | Use open-weight models (Llama, gpt-oss, BGE) so the project costs nothing to run and shows model-agnostic design. |
| **Weekend sized** | Buildable in 2 to 3 focused days. See the build plan in [TRD.md §14](./TRD.md#14-day-by-day-build-plan). |

### Success criteria for v1

1. A stranger can open the live URL, sign up, upload a PDF and get a correct, cited answer within **2 minutes**, without help.
2. A 50-page text PDF is ready to chat in **under 30 seconds** when the backend has a full CPU core (about 4.5 s on a laptop). On the free Render instance (0.1 CPU) ingestion takes about 3–5 s per page (10 pages ≈ 30 s, 32 pages ≈ 2–3 min, measured 2026-12-11); accepted for v1 and listed as a known limitation ([TRD §16.2](./TRD.md#162-backend-on-render)).
3. The first words of an answer appear in **under 3 seconds** (after the server is awake).
4. No user can ever see another user's PDFs or chats (tested on purpose).
5. Total running cost: **$0 per month** on free tiers.
6. The repository has a clear README, a demo GIF and a short architecture section.

---

## 3. Who it is for

| Persona | Need | Example question |
|---|---|---|
| **Student** | Understand lecture notes and papers quickly | "Explain the method in section 3 in simple words." |
| **Professional** | Find terms in contracts, policies and reports | "What is the notice period for termination?" |
| **Recruiter or reviewer** (portfolio audience) | Try the app in 2 minutes and judge the engineering | "Summarize this document." |

---

## 4. Scope

### 4.1 In scope for v1 (must have)

| # | Feature | Plain explanation |
|---|---|---|
| 1 | **Accounts** | Sign up and log in with email and password, or with Google. Reset a forgotten password. Log out. |
| 2 | **Private data** | Each user sees only their own PDFs and chats. The server enforces this, not just the screen. |
| 3 | **Upload PDF** | Add a PDF of up to **20 MB** and **200 pages**. Bad files (broken, password-protected, image-only scans) are rejected with a clear reason. |
| 4 | **Processing status** | Each PDF shows *Uploading → Processing → Ready* or *Failed (with reason)*. You can chat once it is Ready. |
| 5 | **My PDFs dashboard** | A list of your PDFs with name, upload date, pages and status. Search by name. Rename. Delete. |
| 6 | **One chat per PDF** | Each PDF has its own conversation, saved permanently, still there after you log out. |
| 7 | **Grounded answers** | Answers use only the PDF. If the answer is not there, the bot says "I couldn't find that in this document." |
| 8 | **Citations** | Every answer lists the page numbers it used, with a short quote you can expand. |
| 9 | **Streaming answers** | Text appears word by word. |
| 10 | **Follow-up questions** | You can say "explain that more simply" and it understands what "that" means from the conversation. |
| 11 | **Clear chat** | Wipe a PDF's conversation without deleting the PDF. |
| 12 | **Clean delete** | Deleting a PDF removes the file, its search data and its chat. Nothing is left behind. |
| 13 | **Usage limits** | Each user can store up to **10 PDFs** and send up to **50 questions per day**, to keep the free AI quota safe. |
| 14 | **Open the original** | A button opens the original PDF in a new tab (private, time-limited link). |
| 15 | **Mobile friendly** | Works well on a phone screen as well as a laptop. |

### 4.2 Later (v2, not in this build)

1. Suggested starter questions and a one-click summary after upload.
2. A PDF viewer beside the chat that jumps to the cited page.
3. Chat across several PDFs at once.
4. Scanned PDF support (OCR).
5. Export a chat as Markdown or PDF.
6. Thumbs up or down on answers.
7. Languages other than English (needs a multilingual embedding model and re-indexing).
8. Installable app (PWA), delete my account, dark mode toggle.

### 4.3 Out of scope

Payments, team or shared workspaces, native iOS or Android apps, Word or other file types, admin panel.

---

## 5. User stories

Each story has an ID. The [FRD](./FRD.md) maps every functional requirement back to these IDs.

Format: *As a [user], I want [goal] so that [reason].* Acceptance criteria (AC) say exactly when the story is done.

### Accounts and privacy

**US-01 Sign up.** As a new visitor, I want to create an account with my email and a password, or with Google, so that my PDFs are saved to me.
- AC1: Email sign-up asks for email, password (8+ characters) and confirm password.
- AC2: After email sign-up I am told to confirm my email, and I can log in after clicking the link.
- AC3: "Continue with Google" signs me up and logs me in with one click.
- AC4: Signing up with an email that already exists shows a friendly error.

**US-02 Log in and out.** As a returning user, I want to log in and out so that only I can reach my documents.
- AC1: Wrong email or password shows "Invalid email or password" (never says which one).
- AC2: After login I land on My PDFs.
- AC3: I stay logged in after closing the browser until I log out.
- AC4: Logging out returns me to the landing page, and pressing Back does not show my data.

**US-03 Reset password.** As a user who forgot my password, I want a reset link by email so that I can get back in.
- AC1: "Forgot password?" takes my email and always shows "If that email exists, we sent a link" (no account leaks).
- AC2: The link opens a page where I set a new password, and then I am logged in.

**US-04 Privacy.** As a user, I want my PDFs and chats to be visible only to me so that I can upload private documents.
- AC1: Calling the API with another user's document ID returns "not found".
- AC2: PDF files are never publicly reachable; links to open them expire after 60 minutes.

### Documents

**US-05 Upload.** As a user, I want to upload a PDF so that I can ask questions about it.
- AC1: I can pick a file or drag and drop it (drag and drop on desktop only).
- AC2: Files over 20 MB, over 200 pages, not a PDF, password-protected or corrupt are rejected with a specific message.
- AC3: I see upload progress, then "Processing", then "Ready" without refreshing the page.
- AC4: If I already have 10 PDFs, I am told to delete one first.

**US-06 Failed processing.** As a user, I want to know why a PDF failed so that I can fix it.
- AC1: A scanned (image-only) PDF fails with "This PDF has no selectable text. Scanned PDFs aren't supported yet."
- AC2: A failed PDF can be deleted.

**US-07 Dashboard.** As a user, I want to see all my PDFs in one place so that I can pick one to chat with.
- AC1: Each item shows name, upload date, page count and status.
- AC2: Newest first.
- AC3: Typing in a search box filters by name instantly.
- AC4: An empty state explains what to do: "Upload your first PDF".

**US-08 Rename.** As a user, I want to rename a PDF so that I can recognise it.
- AC1: Name is 1 to 120 characters. Saving updates the list immediately.

**US-09 Delete.** As a user, I want to delete a PDF so that it and everything about it is gone.
- AC1: A confirmation dialog warns that the chat will be deleted too.
- AC2: After deletion, the file, its search data and its messages no longer exist in storage or the database.
- AC3: The PDF counts no longer toward my 10-PDF limit.

**US-10 Open original.** As a user, I want to open the original PDF so that I can check the source.
- AC1: "Open PDF" opens the file in a new tab through a link that expires after 60 minutes.

### Chat

**US-11 Ask a question.** As a user, I want to ask a question about a Ready PDF and get an answer from it.
- AC1: The input is disabled until the PDF is Ready.
- AC2: The answer starts appearing within 3 seconds.
- AC3: The answer is formatted (lists, bold, short paragraphs).
- AC4: Questions can be up to 1,000 characters.

**US-12 Citations.** As a user, I want to see which pages the answer came from so that I can trust it.
- AC1: Under each answer there are page chips such as "p. 4", "p. 12".
- AC2: Tapping a chip shows the quoted passage (up to about 300 characters).
- AC3: The answer text itself mentions pages in the form [p. 4].

**US-13 Honest "not found".** As a user, I want the bot to say when the PDF doesn't contain the answer.
- AC1: An off-topic question ("What's the weather today?") gets "I couldn't find that in this document." and no made-up facts.
- AC2: No citations are shown for a "not found" answer.

**US-14 Follow-ups.** As a user, I want to ask follow-up questions naturally.
- AC1: After "What is the refund policy?", asking "Does it apply to digital goods?" is understood as about the refund policy.

**US-15 History.** As a user, I want each PDF's chat to be saved so that I can continue later.
- AC1: Reopening a PDF shows its previous messages, with citations, in order.
- AC2: Chats of different PDFs never mix.

**US-16 Clear chat.** As a user, I want to clear a PDF's chat without deleting the PDF.
- AC1: After confirming, all messages for that PDF are removed and the PDF stays Ready.

**US-17 Limits.** As a user, I want clear messages when I hit a limit.
- AC1: After 50 questions in a day (UTC), I see "You've reached today's limit of 50 questions. It resets at midnight UTC."
- AC2: The dashboard shows "3 of 10 PDFs" and "12 of 50 questions today".

**US-18 Errors.** As a user, I want helpful messages when something breaks.
- AC1: If the AI service is down, the answer area shows "The AI service is busy. Please try again." with a Retry button, and my question is not lost.
- AC2: If the server is waking up (free hosting), I see "Waking up the server, this can take up to a minute."

### Device support

**US-19 Mobile.** As a phone user, I want the app to fit my screen.
- AC1: Usable at 360 px width with no sideways scrolling.
- AC2: On a phone, the PDF list and the chat are separate screens; on a laptop they appear side by side.
- AC3: The chat input stays visible above the phone keyboard.

---

## 6. Non-functional requirements (quality goals)

| Area | Requirement |
|---|---|
| Speed | First answer token under 3 s (p50) when the server is warm. A 50-page text PDF processed in under 30 s. Dashboard loads under 2 s. |
| Security | API keys only on the server. Private file storage. Every database query filtered by the logged-in user. Database row-level security on as a second safety net. HTTPS everywhere. |
| Reliability | If the main AI provider fails, switch automatically to a backup provider. A PDF stuck in Processing for over 10 minutes is marked Failed. |
| Cost | $0 per month on free tiers. Per-user limits protect AI quotas. |
| Observability | Every AI call traced in LangSmith. Errors reported to Sentry. Structured server logs. |
| Accessibility | Keyboard usable, visible focus, labelled buttons, colour contrast WCAG AA. |
| Browsers | Latest Chrome, Safari (including iOS), Firefox, Edge. |
| Language | English UI and English PDFs in v1. |

---

## 7. Product decisions and why

| Decision | Choice | Why |
|---|---|---|
| AI model (live site) | **gpt-oss-120b** (open-weight, Apache 2.0) on **Groq**, with **gpt-oss-20b** for small helper tasks | Groq retired its free-tier Llama 3.3 70B and Llama 3.1 8B on 16 August 2026 and recommends gpt-oss as the replacement. It is still an open model, free tier available, and very fast. |
| AI model (backup) | Same gpt-oss-120b through **OpenRouter** | Same model, different provider, so answers stay consistent if Groq is down. |
| AI model (your laptop) | **Ollama** running `llama3.1:8b` (or `qwen2.5:3b` on 8 GB RAM) | Free, offline development. |
| "Search brain" (embeddings) | **BAAI/bge-small-en-v1.5**, the same model everywhere | Small, accurate, free. It must never change between laptop and live site, or the saved search data stops matching. |
| Accounts, database, files | **Supabase** | One free service gives login, Postgres, vector search (pgvector) and private file storage. |
| Website | **Next.js** on **Vercel** | Free, fast, industry standard. |
| Server | **FastAPI** (Python) + **LangChain** on **Render** | Python is where the AI libraries live. Render's free tier runs Docker. |

Full technical detail is in [TRD.md](./TRD.md).

---

## 8. Risks and how we handle them

| Risk | Impact | Mitigation |
|---|---|---|
| AI provider retires or renames a model (it already happened once) | Chat breaks | Model names live in environment variables only. Automatic fallback to OpenRouter. Check provider model pages before deploying. |
| Free server sleeps after 15 minutes idle | First visit waits about a minute | Show a friendly "waking up" message. Optionally ping `/health` every 10 minutes with a free uptime monitor during demos. |
| Free server has little memory | Crashes while processing PDFs | Use a lightweight embedding runtime (FastEmbed, no PyTorch). Process pages in small batches. Fall back to Hugging Face's hosted embeddings if needed. |
| Free AI quota runs out | Users see errors | 50 questions per user per day, 20 requests per minute per user, fallback provider. |
| Scanned PDFs have no text | Confusing failure | Detect and explain clearly. OCR is a v2 feature. |
| Wrong or invented answers | Loss of trust | Strict "use only the context" prompt, citations, "not found" response, low temperature. |

---

## 9. Release plan

| Milestone | Content | Target |
|---|---|---|
| M1: Backend works locally | Upload, processing, chat with citations, tested with curl | End of Day 1 |
| M2: Full app works locally | Login, dashboard, chat UI, mobile layout | End of Day 2 |
| M3: Live | Deployed to Vercel + Render + Supabase, README and demo GIF | End of Day 3 |

Day-by-day tasks are in [TRD.md §14](./TRD.md#14-day-by-day-build-plan).

---

## 10. Glossary

| Term | Meaning |
|---|---|
| **RAG** | Retrieval-Augmented Generation. Find the relevant passages first, then have the AI answer from them. |
| **Chunk** | A small passage of the PDF (about 1,000 characters) that can be searched. |
| **Embedding** | A list of numbers that captures the meaning of a piece of text, so similar meanings have similar numbers. |
| **Vector search** | Finding the chunks whose embeddings are closest to the question's embedding. |
| **LLM** | Large Language Model, the AI that writes the answer. |
| **Streaming** | Sending the answer piece by piece as it is generated. |
| **Citation** | The page number and quote an answer is based on. |
| **Open-weight model** | An AI model whose weights are published so anyone can run it. |

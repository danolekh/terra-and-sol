# Azulejo Userscripts

Tampermonkey userscripts that automate the manual middle step of the seeding
pipeline — pasting prompts into chatgpt.com and saving the generated
images.

## What's here

- **`azulejo-chatgpt.user.js`** — runs on `https://chatgpt.com`. Polls a
  local queue (the upload-server's `/api/queue/*` endpoints), drives the
  ChatGPT UI to generate one image per prompt, and POSTs the result back
  to the upload-server which saves it to disk and uploads it to MinIO.

## One-time install

1. Install **Tampermonkey** in your browser:
   - Chrome / Edge / Brave: <https://www.tampermonkey.net/?ext=dhdg&browser=chrome>
   - Firefox: <https://www.tampermonkey.net/?ext=dhdg&browser=firefox>

2. Open `azulejo-chatgpt.user.js` in your browser
   (`file:///…/userscripts/azulejo-chatgpt.user.js`). Tampermonkey
   intercepts `.user.js` URLs and shows an install screen. Click
   **Install**.

3. Open `https://chatgpt.com`. A small dark panel should appear in the
   top-right corner. If it doesn't, the userscript didn't load — check
   the Tampermonkey extension icon for errors.

## Running the pipeline

In two terminals at the repo root:

```bash
npm run upload:dev               # terminal A — keep running
npm run generate:images bowls    # terminal B — kicks the queue
```

Then in the browser:

1. Open `https://chatgpt.com` (the userscript panel should be visible).
2. Type the scope into the panel's input field — a category slug
   (e.g. `bowls`) or `artisans` for the artisan-image scope.
3. Click **Start**. The panel will show progress as it processes each
   slot.
4. Walk away. Terminal B will exit when the queue drains.

Review the uploaded images on the storefront PDP. If any failed,
terminal B prints the failure list — rephrase the prompt and re-run.

## When the userscript breaks

The most likely cause is ChatGPT updating its DOM. All selectors live in
one block at the top of `azulejo-chatgpt.user.js` — search for
`SELECTORS`. To find new selectors:

1. Open `https://chatgpt.com` and start a new chat.
2. Right-click the message composer → **Inspect**.
3. Look for a stable attribute: `data-testid`, then `aria-label`, then
   class names. Update the selector in the userscript.
4. Repeat for the send button, the assistant message wrapper, etc.
5. In Tampermonkey, click the extension icon → **Dashboard** → click
   your userscript → save your changes → reload chatgpt.com.

The timing constants (also at the top) can be tuned if your generations
are unusually slow or fast, but the defaults work for typical ChatGPT
image generation (~15–30 seconds per image).

## What the userscript will NOT do

- It will not auto-start. You always click Start in the panel.
- It will not run more than 50 images per session (hard cap). Re-click
  Start to continue past that.
- It will not touch any ChatGPT conversation other than the ones it
  creates. Existing chats are untouched.
- It will not retry refused prompts. Failed slots show up in the
  status panel with a reason; you decide whether to rephrase and re-run.

## ToS note

Automating chatgpt.com violates OpenAI's Terms of Service. The
userscript runs at human-like pacing (4–12 second random delay between
images, ~3–5 images per minute peak) inside your real logged-in browser
session to minimize detectability. At low volume the risk of account
action is small but nonzero. If ChatGPT shows a CAPTCHA or rate-limit,
**stop the script and back off for at least 24 hours**.

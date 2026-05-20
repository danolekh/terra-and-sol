// ==UserScript==
// @name         Project Azulejo — ChatGPT Image Pipeline
// @namespace    https://github.com/danolekh/terra-and-sol
// @version      0.1.0
// @description  Polls a local queue and drives chatgpt.com to generate seed images for Project Azulejo.
// @author       Daniil Olekh
// @match        https://chatgpt.com/*
// @grant        GM_xmlhttpRequest
// @connect      localhost
// @run-at       document-idle
// ==/UserScript==

/* eslint-disable */
(function () {
  "use strict";

  // ===========================================================================
  // SELECTORS — update here when ChatGPT changes its DOM.
  // Find current values via DevTools: right-click the element → Inspect →
  // copy a stable selector (data-testid preferred, then class, then tag).
  // ===========================================================================
  const SELECTORS = {
    COMPOSER:
      '#prompt-textarea, [data-testid="composer-text-input"], div[contenteditable="true"][role="textbox"]',
    SEND_BUTTON:
      'button[data-testid="send-button"], button[data-testid="composer-send-button"], button[aria-label*="Send"]',
    NEW_CHAT_LINK:
      'a[data-testid="create-new-chat-button"], a[href="/"][aria-label*="New"], button[aria-label*="New chat"]',
    ASSISTANT_TURN: '[data-message-author-role="assistant"]',
    STOP_BUTTON:
      'button[data-testid="stop-button"], button[aria-label*="Stop"]',
  };

  // Refusal pattern — text that arrives without an image and matches this is
  // treated as a refusal (after REFUSAL_GRACE_MS to let mixed text+image
  // responses settle).
  const REFUSAL_REGEX =
    /(I can't|I cannot|I can not|I'm unable|I am unable|I'm sorry, but|cannot create|cannot generate|can't create|can't generate)/i;

  // ===========================================================================
  // TIMING
  // ===========================================================================
  const TIMING = {
    POLL_MS: 750,
    IMAGE_TIMEOUT_MS: 120000,
    REFUSAL_GRACE_MS: 8000,
    COMPOSE_WAIT_MS: 15000,
    INTER_REQ_MIN_MS: 4000,
    INTER_REQ_MAX_MS: 12000,
    STATUS_POLL_MS: 2000,
  };

  const ENDPOINT = "http://localhost:3001";
  const MAX_PER_SESSION = 50;
  const MIN_IMAGE_DIM = 256;

  // ===========================================================================
  // State (in-memory, runtime only)
  // ===========================================================================
  const state = {
    running: false,
    categorySlug: "",
    processedThisSession: 0,
    statusPollTimer: null,
    lastStatus: null,
  };

  // ===========================================================================
  // HTTP via GM_xmlhttpRequest (sidesteps chatgpt.com's CSP, which would
  // otherwise block direct fetch to localhost). Tampermonkey passes FormData
  // through to the underlying XHR which sets the multipart boundary itself.
  // ===========================================================================
  function gmRequest(opts) {
    return new Promise((resolve, reject) => {
      GM_xmlhttpRequest({
        ...opts,
        onload: (res) => {
          const ok = res.status >= 200 && res.status < 300;
          resolve({
            ok,
            status: res.status,
            statusText: res.statusText,
            text: () => Promise.resolve(res.responseText),
            json: () => Promise.resolve(JSON.parse(res.responseText)),
          });
        },
        onerror: (err) =>
          reject(
            new Error(
              `GM_xmlhttpRequest error: ${err.error || err.statusText || "unknown"}`,
            ),
          ),
        ontimeout: () => reject(new Error("GM_xmlhttpRequest timeout")),
      });
    });
  }

  async function apiGet(path) {
    const res = await gmRequest({ method: "GET", url: `${ENDPOINT}${path}` });
    if (res.status === 204) return null;
    if (!res.ok) {
      throw new Error(`GET ${path} failed: ${res.status} ${await res.text()}`);
    }
    return res.json();
  }

  async function apiPostJson(path, body) {
    const res = await gmRequest({
      method: "POST",
      url: `${ENDPOINT}${path}`,
      headers: { "Content-Type": "application/json" },
      data: JSON.stringify(body),
    });
    if (!res.ok) {
      throw new Error(`POST ${path} failed: ${res.status} ${await res.text()}`);
    }
    return res.json();
  }

  async function apiPostFormData(path, formData) {
    const res = await gmRequest({
      method: "POST",
      url: `${ENDPOINT}${path}`,
      data: formData,
    });
    if (!res.ok) {
      throw new Error(`POST ${path} failed: ${res.status} ${await res.text()}`);
    }
    return res.json();
  }

  // ===========================================================================
  // DOM helpers
  // ===========================================================================
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const randDelay = () =>
    TIMING.INTER_REQ_MIN_MS +
    Math.random() * (TIMING.INTER_REQ_MAX_MS - TIMING.INTER_REQ_MIN_MS);

  function waitFor(predicate, timeoutMs, intervalMs = 100) {
    return new Promise((resolve, reject) => {
      const start = Date.now();
      const tick = () => {
        try {
          const v = predicate();
          if (v) return resolve(v);
        } catch (_) {}
        if (Date.now() - start > timeoutMs) {
          return reject(new Error(`waitFor timeout after ${timeoutMs}ms`));
        }
        setTimeout(tick, intervalMs);
      };
      tick();
    });
  }

  async function startNewChat() {
    const link = $(SELECTORS.NEW_CHAT_LINK);
    if (link) {
      link.click();
    } else {
      // SPA navigation via history API is gentler than full page load.
      window.history.pushState({}, "", "/");
      window.dispatchEvent(new PopStateEvent("popstate"));
    }
    await waitFor(() => {
      const c = $(SELECTORS.COMPOSER);
      return c && c.isConnected;
    }, TIMING.COMPOSE_WAIT_MS);
    // Brief settle so React finishes any post-mount work.
    await sleep(500);
  }

  async function pastePrompt(text) {
    const composer = $(SELECTORS.COMPOSER);
    if (!composer) throw new Error("compose-failed: composer not found");

    composer.focus();

    if (composer.tagName === "TEXTAREA") {
      const setter = Object.getOwnPropertyDescriptor(
        window.HTMLTextAreaElement.prototype,
        "value",
      ).set;
      setter.call(composer, text);
      composer.dispatchEvent(new Event("input", { bubbles: true }));
    } else {
      // ProseMirror / contenteditable. execCommand is deprecated but is the
      // most reliable way to insert text into a rich editor without forging a
      // sequence of keypress events.
      const ok = document.execCommand("insertText", false, text);
      if (!ok) {
        // Fallback: manipulate selection + insert.
        const sel = window.getSelection();
        sel.removeAllRanges();
        const range = document.createRange();
        range.selectNodeContents(composer);
        range.collapse(false);
        sel.addRange(range);
        document.execCommand("insertText", false, text);
      }
      composer.dispatchEvent(
        new InputEvent("input", {
          bubbles: true,
          inputType: "insertText",
          data: text,
        }),
      );
    }

    await waitFor(
      () => {
        const b = $(SELECTORS.SEND_BUTTON);
        return b && !b.disabled && b.getAttribute("aria-disabled") !== "true";
      },
      TIMING.COMPOSE_WAIT_MS,
    );
  }

  function clickSend() {
    const btn = $(SELECTORS.SEND_BUTTON);
    if (!btn) throw new Error("compose-stuck: send button not found");
    btn.click();
  }

  function countAssistantTurns() {
    return $$(SELECTORS.ASSISTANT_TURN).length;
  }

  function getLatestAssistantTurn() {
    const turns = $$(SELECTORS.ASSISTANT_TURN);
    return turns[turns.length - 1] || null;
  }

  // Finds candidate generated images anywhere in the document. ChatGPT
  // renders the result image inside a positioned wrapper that is NOT
  // necessarily a descendant of `[data-message-author-role="assistant"]`
  // (the wrapper has `class="absolute top-0 z-1 w-full"`), so scoping the
  // search to the assistant turn misses real images. We instead rely on the
  // image source URL pattern: ChatGPT serves generated images from
  // `chatgpt.com/backend-api/estuary/...` or `*.oaiusercontent.com/...`.
  // HTML width/height attributes are used for the size check because the
  // generated <img> has loading="lazy" and naturalWidth stays at 0 until it
  // scrolls into view.
  function findGeneratedImages() {
    const result = [];
    for (const img of document.querySelectorAll("img")) {
      const src = img.getAttribute("src") || "";
      if (!src || src.startsWith("data:")) continue;
      if (!/backend-api|oaiusercontent/.test(src)) continue;
      const wAttr = parseInt(img.getAttribute("width") || "0", 10);
      const hAttr = parseInt(img.getAttribute("height") || "0", 10);
      const w = wAttr || img.naturalWidth || 0;
      const h = hAttr || img.naturalHeight || 0;
      if (w >= MIN_IMAGE_DIM && h >= MIN_IMAGE_DIM) result.push({ img, src });
    }
    return result;
  }

  function turnHasRefusalText(turn) {
    if (!turn) return false;
    return REFUSAL_REGEX.test(turn.textContent || "");
  }

  async function waitForImage(baselineSrcs, prevTurnCount) {
    const start = Date.now();
    while (true) {
      if (!state.running) throw new Error("stopped");
      const elapsed = Date.now() - start;

      // Look for a new generated image anywhere in the document — not
      // scoped to a particular assistant turn, since the image wrapper
      // sits outside the turn element.
      for (const { img, src } of findGeneratedImages()) {
        if (!baselineSrcs.has(src)) return img;
      }

      // Refusal: only check once a new assistant turn has appeared and the
      // grace window has passed, to avoid catching partial streaming text.
      if (
        countAssistantTurns() > prevTurnCount &&
        elapsed > TIMING.REFUSAL_GRACE_MS
      ) {
        const turn = getLatestAssistantTurn();
        if (turnHasRefusalText(turn)) throw new Error("refusal");
      }

      if (elapsed > TIMING.IMAGE_TIMEOUT_MS) {
        throw new Error("image-timeout");
      }
      await sleep(TIMING.POLL_MS);
    }
  }

  async function fetchImageBlob(img) {
    const src = img.getAttribute("src");
    if (!src) throw new Error("image-no-src");
    // This fetch runs in the page context — ChatGPT's CSP allows requests
    // to its own image-serving origins, and blob: URLs are always allowed.
    const res = await fetch(src);
    if (!res.ok) throw new Error(`image-fetch-failed: ${res.status}`);
    return res.blob();
  }

  // ===========================================================================
  // Per-slot processing
  // ===========================================================================
  async function processSlot(next) {
    setStatus(
      `Processing ${next.productSlug}/${next.slot.slot_id} (${next.index}/${next.total})`,
    );

    if (next.isNewProduct) {
      setStatus(`New chat for ${next.productSlug}`);
      await startNewChat();
    }

    setStatus(`Pasting prompt: ${next.slot.slot_id}`);
    const prevCount = countAssistantTurns();
    // Snapshot existing generated-image srcs so waitForImage can return the
    // first one that wasn't present at submit time.
    const baselineSrcs = new Set(findGeneratedImages().map((i) => i.src));
    await pastePrompt(next.slot.prompt);
    clickSend();

    setStatus(`Waiting for image: ${next.slot.slot_id}`);
    const img = await waitForImage(baselineSrcs, prevCount);

    setStatus(`Uploading: ${next.slot.slot_id}`);
    const blob = await fetchImageBlob(img);

    const form = new FormData();
    form.append("categorySlug", next.categorySlug);
    form.append("productSlug", next.productSlug);
    form.append("slotId", next.slot.slot_id);
    form.append(
      "file",
      new File([blob], `${next.slot.slot_id}.png`, {
        type: blob.type || "image/png",
      }),
    );
    await apiPostFormData("/api/queue/complete", form);

    state.processedThisSession += 1;
  }

  async function loop() {
    while (state.running) {
      if (state.processedThisSession >= MAX_PER_SESSION) {
        setStatus(
          `Hit ${MAX_PER_SESSION}-image session cap. Click Start again to resume.`,
        );
        onStop();
        return;
      }

      let next;
      try {
        next = await apiGet(
          `/api/queue/next?categorySlug=${encodeURIComponent(state.categorySlug)}`,
        );
      } catch (err) {
        setStatus(`Local server error: ${err.message}`);
        await sleep(5000);
        continue;
      }

      if (!next) {
        const status = state.lastStatus;
        if (status && status.remaining === 0 && status.inFlight === 0) {
          setStatus(
            `Done. ${status.done} uploaded, ${status.failed.length} failed.`,
          );
          onStop();
          return;
        }
        setStatus("Queue empty; waiting…");
        await sleep(TIMING.STATUS_POLL_MS);
        continue;
      }

      try {
        await processSlot(next);
      } catch (err) {
        const reason = err.message || String(err);
        if (reason === "stopped") return;
        console.error("[azulejo] slot failed:", reason);
        try {
          await apiPostJson("/api/queue/fail", {
            categorySlug: next.categorySlug,
            productSlug: next.productSlug,
            slotId: next.slot.slot_id,
            reason,
          });
        } catch (e) {
          console.error("[azulejo] failed to report failure:", e);
        }
      }

      await sleep(randDelay());
    }
  }

  async function pollStatus() {
    if (!state.categorySlug) return;
    try {
      const status = await apiGet(
        `/api/queue/status?categorySlug=${encodeURIComponent(state.categorySlug)}`,
      );
      state.lastStatus = status;
      const fragment = state.running
        ? ""
        : status.remaining === 0 && status.inFlight === 0
          ? " — drained"
          : "";
      const counter = document.getElementById("azulejo-counter");
      if (counter)
        counter.textContent = `${status.done}/${status.total} (${status.failed.length} failed)${fragment}`;
    } catch (_) {}
  }

  // ===========================================================================
  // UI
  // ===========================================================================
  function injectUI() {
    if (document.getElementById("azulejo-panel")) return;
    const panel = document.createElement("div");
    panel.id = "azulejo-panel";
    panel.style.cssText = [
      "position:fixed",
      "top:20px",
      "right:20px",
      "z-index:99999",
      "background:rgba(20,20,20,0.96)",
      "color:#f0e6d2",
      "font-family:ui-monospace,SFMono-Regular,Menlo,monospace",
      "padding:12px 14px",
      "border-radius:8px",
      "min-width:260px",
      "box-shadow:0 4px 20px rgba(0,0,0,0.5)",
      "font-size:12px",
      "line-height:1.4",
      "border:1px solid #443",
    ].join(";");
    panel.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
        <span style="font-weight:bold;">Azulejo</span>
        <span id="azulejo-counter" style="color:#888;font-size:11px;">—</span>
      </div>
      <div style="margin-bottom:8px;">
        <label>
          Category:
          <input id="azulejo-category" type="text"
            style="background:#222;color:#f0e6d2;border:1px solid #555;padding:3px 5px;width:110px;font-family:inherit;font-size:11px;margin-left:4px;"
            placeholder="bowls" />
        </label>
      </div>
      <div id="azulejo-status" style="margin-bottom:8px;color:#bbb;min-height:1.6em;">Idle.</div>
      <div>
        <button id="azulejo-start"
          style="background:#3a7;color:white;border:none;padding:6px 14px;border-radius:4px;cursor:pointer;font-family:inherit;margin-right:6px;">Start</button>
        <button id="azulejo-stop" disabled
          style="background:#a33;color:white;border:none;padding:6px 14px;border-radius:4px;cursor:pointer;font-family:inherit;opacity:0.5;">Stop</button>
      </div>
    `;
    document.body.appendChild(panel);
    document.getElementById("azulejo-start").addEventListener("click", onStart);
    document.getElementById("azulejo-stop").addEventListener("click", onStop);
  }

  function setStatus(text) {
    const el = document.getElementById("azulejo-status");
    if (el) el.textContent = text;
  }

  function setButtons(running) {
    const startBtn = document.getElementById("azulejo-start");
    const stopBtn = document.getElementById("azulejo-stop");
    if (startBtn) {
      startBtn.disabled = running;
      startBtn.style.opacity = running ? "0.5" : "1";
    }
    if (stopBtn) {
      stopBtn.disabled = !running;
      stopBtn.style.opacity = running ? "1" : "0.5";
    }
  }

  // ===========================================================================
  // Event handlers
  // ===========================================================================
  function onStart() {
    const input = document.getElementById("azulejo-category");
    const categorySlug = (input?.value || "").trim();
    if (!categorySlug) {
      setStatus('Type a category slug first (e.g. "bowls") and click Start.');
      return;
    }

    state.running = true;
    state.categorySlug = categorySlug;
    state.processedThisSession = 0;
    setButtons(true);
    setStatus("Starting…");

    if (state.statusPollTimer) clearInterval(state.statusPollTimer);
    state.statusPollTimer = setInterval(pollStatus, TIMING.STATUS_POLL_MS);

    loop().catch((err) => {
      console.error("[azulejo] loop crashed:", err);
      setStatus(`Loop crashed: ${err.message}`);
      onStop();
    });
  }

  function onStop() {
    state.running = false;
    if (state.statusPollTimer) {
      clearInterval(state.statusPollTimer);
      state.statusPollTimer = null;
    }
    setButtons(false);
  }

  // ===========================================================================
  // Boot — survive ChatGPT's SPA route changes
  // ===========================================================================
  function boot() {
    injectUI();
    new MutationObserver(() => {
      if (!document.getElementById("azulejo-panel")) injectUI();
    }).observe(document.body, { childList: true, subtree: false });
  }

  if (document.body) boot();
  else document.addEventListener("DOMContentLoaded", boot);
})();

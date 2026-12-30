#!/usr/bin/env node
"use strict";

const { chromium } = require("playwright");
const { spawn } = require("child_process");
const path = require("path");
const http = require("http");

const ROOT = path.resolve(__dirname, "..");
const PORT = Number(process.env.PORT || 8123);
const BASE = `http://127.0.0.1:${PORT}/`;

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function waitForServer(url, tries = 40) {
  return new Promise((resolve, reject) => {
    const attempt = (n) => {
      http
        .get(url, (res) => {
          res.resume();
          resolve();
        })
        .on("error", () => {
          if (n <= 0) reject(new Error("server did not start"));
          else setTimeout(() => attempt(n - 1), 150);
        });
    };
    attempt(tries);
  });
}

async function withServer(fn) {
  let child = null;
  const alreadyUp = await new Promise((resolve) => {
    http
      .get(BASE, (res) => {
        res.resume();
        resolve(true);
      })
      .on("error", () => resolve(false));
  });
  if (!alreadyUp) {
    child = spawn("python3", ["-m", "http.server", String(PORT), "--directory", ROOT], {
      stdio: "ignore",
    });
    await waitForServer(BASE);
  }
  try {
    await fn();
  } finally {
    if (child) child.kill("SIGTERM");
  }
}

function attachErrors(page, bag) {
  page.on("pageerror", (err) => bag.push("pageerror: " + err.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") bag.push("console: " + msg.text());
  });
}

async function startFresh(page) {
  await page.goto(BASE, { waitUntil: "domcontentloaded" });
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem(
      "klondike.settings",
      JSON.stringify({
        draw: 1,
        theme: "felt",
        back: "royal",
        sound: false,
        haptics: false,
        autoHint: false,
        reduce: true,
        winnable: false,
        appearance: "dark",
      })
    );
  });
  await page.reload({ waitUntil: "domcontentloaded" });
  const play = page.locator("#tPlay");
  if (await play.count()) await play.click();
  await page.waitForFunction(
    () => window.__sol && !window.__sol.locked && !document.querySelector(".ov.title"),
    null,
    { timeout: 15000 }
  );
}

async function snapshot(page) {
  return page.evaluate(() => JSON.stringify(window.__sol.snap()));
}

async function assertDeal(page) {
  const deal = await page.evaluate(() => {
    const G = window.__sol.G;
    const ids = [...G.stock, ...G.waste, ...G.found.flat(), ...G.tab.flat()].map((c) => c.id);
    return {
      n: ids.length,
      unique: new Set(ids).size,
      stock: G.stock.length,
      tab: G.tab.map((p) => p.length),
      ups: G.tab.map((p) => p.filter((c) => c.up).length),
      live: window.__sol.liveOk(),
    };
  });
  if (deal.n !== 52 || deal.unique !== 52 || !deal.live) {
    throw new Error("deal is not a full unique deck: " + JSON.stringify(deal));
  }
  if (deal.stock !== 24) throw new Error("stock should hold 24 cards");
  if (deal.tab.join(",") !== "1,2,3,4,5,6,7") throw new Error("tableau lengths wrong");
  if (deal.ups.some((n) => n !== 1)) throw new Error("each pile should start with one face-up card");
}

async function playLegalMoves(page, count) {
  return page.evaluate((want) => {
    const sol = window.__sol;
    const G = sol.G;
    let played = 0;
    const log = [];
    const tryMove = () => {
      for (const pile of G.tab) {
        const c = pile[pile.length - 1];
        if (c && c.up && sol.legalOnFound(c, c.suit)) {
          sol.doMove([c], "found", c.suit, {});
          return "found";
        }
      }
      if (G.waste.length) {
        const c = G.waste[G.waste.length - 1];
        if (sol.legalOnFound(c, c.suit)) {
          sol.doMove([c], "found", c.suit, {});
          return "waste-found";
        }
      }
      for (let i = 0; i < 7; i++) {
        const p = G.tab[i];
        const fu = p.findIndex((c) => c.up);
        if (fu < 0) continue;
        for (let k = fu; k < p.length; k++) {
          const st = p.slice(k);
          for (let q = 0; q < 7; q++) {
            if (q !== i && sol.legalOnTab(st[0], q)) {
              sol.doMove(st, "tab", q, {});
              return "tab";
            }
          }
        }
      }
      if (G.waste.length) {
        const c = G.waste[G.waste.length - 1];
        for (let q = 0; q < 7; q++) {
          if (sol.legalOnTab(c, q)) {
            sol.doMove([c], "tab", q, {});
            return "waste-tab";
          }
        }
      }
      sol.drawStock();
      return "draw";
    };
    while (played < want) {
      log.push(tryMove());
      played++;
      if (!sol.liveOk()) throw new Error("state broke after move " + played);
    }
    return log;
  }, count);
}

async function assertButtons(page) {
  const small = await page.evaluate(() => {
    return [...document.querySelectorAll("button")]
      .filter((b) => {
        const r = b.getBoundingClientRect();
        const s = getComputedStyle(b);
        return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none" && !b.hidden;
      })
      .map((b) => {
        const r = b.getBoundingClientRect();
        return { id: b.id || b.className, w: r.width, h: r.height };
      })
      .filter((b) => b.w < 44 || b.h < 44);
  });
  if (small.length) throw new Error("buttons smaller than 44px: " + JSON.stringify(small));
}

async function runViewport(browser, name, viewport, mobile) {
  const context = await browser.newContext({
    viewport,
    isMobile: !!mobile,
    hasTouch: !!mobile,
    colorScheme: "dark",
  });
  const page = await context.newPage();
  const errors = [];
  attachErrors(page, errors);
  await startFresh(page);
  await page.evaluate(() => window.__sol.startGame({ seed: 199982, animate: false }));
  await assertDeal(page);
  await assertButtons(page);

  const before = await snapshot(page);
  const log = await playLegalMoves(page, 8);
  const afterMoves = await snapshot(page);
  if (afterMoves === before) throw new Error(name + ": legal play did not change state");

  const mid = await snapshot(page);
  await page.evaluate(() => window.__sol.undo());
  const undone = await snapshot(page);
  if (undone === mid) throw new Error(name + ": undo did not restore previous state");
  const live = await page.evaluate(() => window.__sol.liveOk());
  if (!live) throw new Error(name + ": undo broke the deck");

  // illegal helpers
  const rules = await page.evaluate(() => {
    const sol = window.__sol;
    const ace = sol.cards.find((c) => c.rank === 1);
    const king = sol.cards.find((c) => c.rank === 13);
    return {
      aceOnKingSlot: sol.legalOnTab(ace, 0),
      kingOnEmptyFound: sol.legalOnFound(king, king.suit),
    };
  });
  if (rules.kingOnEmptyFound) throw new Error(name + ": king should not start a foundation");

  // tap-to-move on a card that can go to a foundation, if any
  const tap = await page.evaluate(() => {
    const sol = window.__sol;
    for (const pile of sol.G.tab) {
      const c = pile[pile.length - 1];
      if (c && c.up && sol.legalOnFound(c, c.suit)) {
        const r = c.el.getBoundingClientRect();
        return { x: r.x + r.width / 2, y: r.y + 10, id: c.id };
      }
    }
    return null;
  });
  if (tap) {
    const movesBefore = await page.evaluate(() => window.__sol.G.moves);
    if (mobile) await page.touchscreen.tap(tap.x, tap.y);
    else await page.mouse.click(tap.x, tap.y);
    await sleep(200);
    const movesAfter = await page.evaluate(() => window.__sol.G.moves);
    if (movesAfter <= movesBefore) throw new Error(name + ": tap-to-move did not play a legal foundation card");
  }

  // drag a face-up card a short distance and ensure the deck stays intact
  const drag = await page.evaluate(() => {
    const sol = window.__sol;
    for (const pile of sol.G.tab) {
      const c = pile[pile.length - 1];
      if (c && c.up) {
        const r = c.el.getBoundingClientRect();
        return { x: r.x + r.width / 2, y: r.y + 12 };
      }
    }
    return null;
  });
  if (drag) {
    await page.mouse.move(drag.x, drag.y);
    await page.mouse.down();
    await page.mouse.move(drag.x + 30, drag.y + 24, { steps: 8 });
    await page.mouse.up();
    await sleep(200);
    const liveAfterDrag = await page.evaluate(() => window.__sol.liveOk());
    if (!liveAfterDrag) throw new Error(name + ": drag broke the deck");
  }

  // save / reload
  await page.evaluate(() => window.__sol.drawStock());
  const saved = await snapshot(page);
  await page.reload({ waitUntil: "domcontentloaded" });
  const cont = page.locator("#tCont");
  if (await cont.count()) await cont.click();
  await page.waitForFunction(() => window.__sol && !window.__sol.locked, null, { timeout: 10000 });
  const restored = await snapshot(page);
  if (saved !== restored) throw new Error(name + ": saved game did not survive reload");

  if (errors.length) throw new Error(name + " console errors: " + errors.join(" | "));
  await context.close();
  return { name, log };
}

async function runDraw3(browser) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: "dark" });
  const page = await context.newPage();
  const errors = [];
  attachErrors(page, errors);
  await page.goto(BASE, { waitUntil: "domcontentloaded" });
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.removeItem("klondike.game");
    localStorage.setItem(
      "klondike.settings",
      JSON.stringify({
        draw: 3,
        theme: "felt",
        back: "royal",
        sound: false,
        haptics: false,
        autoHint: false,
        reduce: true,
        winnable: false,
        appearance: "dark",
      })
    );
  });
  await page.reload({ waitUntil: "domcontentloaded" });
  if (await page.locator("#tPlay").count()) await page.locator("#tPlay").click();
  await page.waitForFunction(() => window.__sol && !window.__sol.locked && !document.querySelector(".ov.title"));
  await page.evaluate(() => window.__sol.startGame({ seed: 99, animate: false }));
  const draw = await page.evaluate(() => window.__sol.G.draw);
  if (draw !== 3) throw new Error("draw 3 setting was not applied");
  await page.evaluate(() => window.__sol.drawStock());
  const waste = await page.evaluate(() => window.__sol.G.waste.length);
  if (waste !== 3) throw new Error("draw 3 should turn three cards, got " + waste);
  await page.evaluate(() => window.__sol.undo());
  const after = await page.evaluate(() => ({ waste: window.__sol.G.waste.length, live: window.__sol.liveOk() }));
  if (after.waste !== 0 || !after.live) throw new Error("undo after draw 3 failed");
  if (errors.length) throw new Error("draw3 console errors: " + errors.join(" | "));
  await context.close();
}

(async () => {
  await withServer(async () => {
    const browser = await chromium.launch({
      args: ["--no-sandbox", "--disable-gpu"],
    });
    try {
      const phone = await runViewport(browser, "phone", { width: 360, height: 740 }, true);
      const desktop = await runViewport(browser, "desktop", { width: 1280, height: 800 }, false);
      await runDraw3(browser);
      console.log("ok", JSON.stringify({ phone: phone.log, desktop: desktop.log }));
    } finally {
      await browser.close();
    }
  });
})().catch((err) => {
  console.error(err);
  process.exit(1);
});

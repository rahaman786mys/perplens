#!/usr/bin/env node
/** Puppeteer capture for screenshots + demo-video frames. Requires `npm run dev` on :5173. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");
const frames = path.join(root, "docs", "frames");
const shots = path.join(root, "docs");
fs.mkdirSync(frames, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({
  headless: "new",
  args: ["--no-sandbox", "--force-device-scale-factor=1", "--hide-scrollbars"],
});

// 1) README stills at 2x
const page = await browser.newPage();
await page.setViewport({ width: 1600, height: 950, deviceScaleFactor: 2 });
await page.goto("http://localhost:5173/", { waitUntil: "networkidle0" });
await page.waitForSelector(".rows .row", { timeout: 15000 });
await sleep(600);
await page.screenshot({ path: path.join(shots, "screenshot-xray.png") });
await page.evaluate(() => {
  const tabs = document.querySelectorAll("button.tab");
  if (tabs[1]) tabs[1].click();
});
await sleep(700);
await page.screenshot({ path: path.join(shots, "screenshot-cascade.png") });
console.log("stills done");

// 2) Video frames at video resolution
const vp = await browser.newPage();
await vp.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });
await vp.goto("http://localhost:5173/", { waitUntil: "networkidle0" });
await vp.waitForSelector(".rows .row", { timeout: 15000 });
await sleep(700);
await vp.screenshot({ path: path.join(frames, "s2_overview.png") });

// crash simulation frames
await vp.evaluate(() => {
  const btn = document.querySelector("button.preset.crash");
  if (btn) btn.click();
});
const FRAMES = 42;
const START = Date.now();
for (let i = 0; i < FRAMES; i++) {
  const target = START + i * 110;
  const wait = target - Date.now();
  if (wait > 0) await sleep(wait);
  await vp.screenshot({ path: path.join(frames, `crash_${String(i).padStart(3, "0")}.png`) });
}
console.log("crash frames done");

// select fragile account, show a -30% scenario
await vp.evaluate(() => {
  const reset = [...document.querySelectorAll("button.preset")].find((b) => b.textContent.trim() === "reset");
  if (reset) reset.click();
});
await sleep(200);
await vp.evaluate(() => {
  const row = document.querySelector(".rows .row");
  if (row) row.click();
});
await sleep(300);
await vp.evaluate(() => {
  const minus30 = [...document.querySelectorAll("button.preset")].find((b) => b.textContent.trim() === "-30%");
  if (minus30) minus30.click();
});
await sleep(500);
await vp.screenshot({ path: path.join(frames, "s4_account.png") });

// cascade
await vp.evaluate(() => {
  const tabs = document.querySelectorAll("button.tab");
  if (tabs[1]) tabs[1].click();
});
await sleep(800);
await vp.screenshot({ path: path.join(frames, "s5_cascade.png") });

await browser.close();
console.log("video frames done");

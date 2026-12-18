"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");
const ORIGIN = "http://127.0.0.1:4173";
const CSP = "default-src 'self'; script-src 'self' https://static.cloudflareinsights.com; script-src-attr 'none'; style-src 'self'; style-src-attr 'none'; img-src 'self' https://follow.it; font-src 'self'; connect-src 'self' https://cloudflareinsights.com; object-src 'none'; base-uri 'none'; frame-src 'none'; form-action https://api.follow.it";
const generated = fs.readdirSync("_site", { recursive: true }).filter(p => p.endsWith(".html") && !p.startsWith("glass-rose-collective/")).map(p => ({ path: p, html: fs.readFileSync(path.join("_site", p), "utf8") })).filter(p => p.html.includes("data-large-text-toggle"));

async function test(browser, mobile) {
  const context = await browser.newContext({ viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 800 } });
  await context.addInitScript(() => {
    window.__violations = [];
    document.addEventListener("securitypolicyviolation", e => window.__violations.push(e.effectiveDirective + ": " + e.blockedURI));
    window.__speech = [];
    window.__prints = 0;
    window.print = () => { window.__prints++; };
    Object.defineProperty(window, "speechSynthesis", { value: {
      speak: utterance => window.__speech.push(["speak", utterance.text, utterance.rate]),
      cancel: () => window.__speech.push(["cancel"]),
      pause: () => {}, resume: () => {}, speaking: false, paused: false,
      getVoices: () => [], addEventListener: () => {}
    }});
  });
  await context.route("**/*", async route => {
    const request = route.request();
    if (request.method() !== "GET") return route.abort();
    // The only network traffic is localhost. Stub known read-only external resources.
    if (!request.url().startsWith(ORIGIN + "/")) {
      if (request.url().startsWith("https://static.cloudflareinsights.com/") && request.resourceType() === "script") return route.fulfill({ contentType: "application/javascript", body: "" });
      if (request.url().startsWith("https://follow.it/") && request.resourceType() === "image") return route.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="17" height="17"/>' });
      return route.abort();
    }
    if (request.resourceType() !== "document") return route.continue();
    const response = await route.fetch({ maxRedirects: 0 });
    return route.fulfill({ response, headers: { ...response.headers(), "content-security-policy": CSP } });
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", e => errors.push(String(e)));
  async function assertClean() {
    assert.deepEqual(await page.evaluate(() => window.__violations), []);
    assert.equal(await page.locator("[style], [onclick], [onerror], script:not([src]):not([type='application/ld+json']):not([type='application/json'])").count(), 0);
  }
  assert.equal((await page.goto(ORIGIN + "/")).status(), 200);
  // Inspect all generated Field Notes layout pages using inert template parsing.
  const staticIssues = await page.evaluate(pages => pages.flatMap(({ path, html }) => {
    const template = document.createElement("template");
    template.innerHTML = html;
    const offenders = [...template.content.querySelectorAll("*")].filter(el =>
      [...el.attributes].some(a => a.name === "style" || a.name.startsWith("on")) ||
      (el.tagName === "SCRIPT" && !el.hasAttribute("src") && !["application/ld+json", "application/json"].includes(el.getAttribute("type"))));
    const hero = template.content.querySelector(".post-hero-image");
    const title = template.content.querySelector(".post-title");
    if (hero && title && hero.getAttribute("alt") !== title.textContent.trim()) return [path + ": hero alt text does not match title"];
    return offenders.map(el => path + ": " + el.tagName + " " + [...el.attributes].filter(a => a.name === "style" || a.name.startsWith("on")).map(a => a.name).join(",") + (el.tagName === "SCRIPT" ? " inline script" : ""));
  }), generated);
  assert.ok(generated.length > 15, "Expected all generated Field Notes pages");
  assert.deepEqual(staticIssues, []);
  const large = page.locator("[data-large-text-toggle]");
  const contrast = page.locator("[data-high-contrast-toggle]");
  await large.click();
  await contrast.click();
  assert.equal(await large.getAttribute("aria-pressed"), "true");
  assert.equal(await contrast.getAttribute("aria-pressed"), "true");
  assert.equal(await page.locator("body.large-text.high-contrast").count(), 1);
  await page.locator("[data-read-page]").click();
  await page.locator("[data-stop-reading]").click();
  assert.ok(await page.evaluate(() => window.__speech.some(call => call[0] === "speak" && call[1].length > 0 && Math.abs(call[2] - 0.95) < 0.0001) && window.__speech.at(-1)[0] === "cancel"));
  const form = page.locator("form").filter({ has: page.locator('input[type="email"]') });
  assert.equal(await form.count(), 1);
  assert.equal(new URL(await form.getAttribute("action")).origin, "https://api.follow.it");
  assert.equal((await form.getAttribute("method")).toLowerCase(), "post");
  await assertClean();
  await page.locator("#search-input").fill("The Singularity We Choose");
  const result = page.locator("#search-results a").filter({ hasText: "The Singularity We Choose" }).first();
  await result.waitFor({ state: "visible" });
  const href = await result.getAttribute("href");
  assert.ok(href.startsWith("/") && !href.startsWith("//"));
  // Search navigation can finish before display-tools.js restores reader preferences.
  // Require the intended destination and both restored classes; never accept the old page.
  await Promise.all([
    page.waitForURL(new URL(href, ORIGIN).href, { waitUntil: "domcontentloaded", timeout: 5000 }),
    result.click()
  ]);
  await page.locator("body.large-text.high-contrast").waitFor({ state: "attached", timeout: 5000 });
  assert.equal(await page.locator("body.large-text.high-contrast").count(), 1);
  assert.equal(await page.locator("[data-large-text-toggle]").getAttribute("aria-pressed"), "true");
  assert.equal(await page.locator("[data-high-contrast-toggle]").getAttribute("aria-pressed"), "true");
  const anchor = page.locator(".citation-anchor");
  assert.equal(await anchor.count(), 15);
  for (const value of await anchor.evaluateAll(nodes => nodes.map(el => [getComputedStyle(el).scrollMarginTop, parseFloat(getComputedStyle(document.documentElement).fontSize) * 18 + "px"]))) assert.equal(value[0], value[1]);
  await page.locator("[data-print-button]").click();
  assert.equal(await page.evaluate(() => window.__prints), 1);
  await assertClean();
  await page.locator("[data-large-text-toggle]").click();
  await page.locator("[data-high-contrast-toggle]").click();
  assert.equal(await page.locator("body.large-text, body.high-contrast").count(), 0);
  await page.reload();
  assert.equal(await page.locator("body.large-text, body.high-contrast").count(), 0);
  await assertClean();
  assert.deepEqual(errors, []);
  await context.close();
  console.log("PASS " + (mobile ? "mobile" : "desktop") + ": " + generated.length + " generated layout pages, local CSP, reader controls and persistence, speech, search, 15 citation offsets, print, and subscription markup; no form submissions or external requests");
}
(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    await test(browser, false);
    await test(browser, true);
  } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });

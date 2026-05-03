import { mkdir } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";

const baseUrl = process.env.LOVE_SPACE_URL || "http://localhost:5188";
const password = process.env.LOVE_SPACE_PASSWORD || "syczjy99";
const outputDir = path.resolve("output", "playwright", "current-audit");
const viewTargets = ["today", "memory", "map", "interaction", "more"];
const profiles = [
  { name: "desktop", viewport: { width: 1440, height: 900 } },
  { name: "mobile", viewport: { width: 390, height: 844 } }
];

await mkdir(outputDir, { recursive: true });

const browser = await chromium.launch();
const results = [];

try {
  for (const profile of profiles) {
    const context = await browser.newContext({ viewport: profile.viewport });
    const page = await context.newPage();
    await page.goto(baseUrl, { waitUntil: "networkidle" });

    const passwordInput = page.locator("input[type='password']").first();
    if (await passwordInput.count()) {
      await passwordInput.fill(password);
      await page.locator("button[type='submit']").first().click();
      await page.waitForLoadState("networkidle");
    }

    for (const view of viewTargets) {
      const targets = await page.locator(`[data-view-target="${view}"]`).all();
      for (const target of targets) {
        if (await target.isVisible()) {
          await target.click();
          break;
        }
      }
      await page.waitForTimeout(350);
      const metrics = await page.evaluate(() => {
        const all = Array.from(document.querySelectorAll("button, input, textarea, select, h1, h2, h3, p, span"));
        const overflowing = all
          .filter((node) => node instanceof HTMLElement && node.scrollWidth > node.clientWidth + 2)
          .map((node) => ({
            tag: node.tagName,
            text: node.textContent?.trim().slice(0, 80) || "",
            scrollWidth: node.scrollWidth,
            clientWidth: node.clientWidth
          }))
          .slice(0, 10);
        return {
          url: window.location.href,
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
          documentHeight: document.documentElement.scrollHeight,
          hasHorizontalScroll: document.documentElement.scrollWidth > window.innerWidth + 2,
          overflowing
        };
      });
      await page.screenshot({ path: path.join(outputDir, `${profile.name}-${view}.png`), fullPage: true });
      results.push({ profile: profile.name, view, ...metrics });
    }

    await context.close();
  }
} finally {
  await browser.close();
}

console.log(JSON.stringify(results, null, 2));

const failures = results.filter((item) => item.hasHorizontalScroll || item.overflowing.length > 0);
if (failures.length) {
  console.error(`UI audit found ${failures.length} layout issue group(s).`);
  process.exit(1);
}

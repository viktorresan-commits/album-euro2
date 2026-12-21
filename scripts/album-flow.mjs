import { readFileSync } from "node:fs";
import { chromium } from "playwright";

const base = process.argv[2] || "http://127.0.0.1:8080/";
const ids = [...readFileSync(new URL("../src/data/coins.ts", import.meta.url), "utf8").matchAll(/id: "([^"]+)"/g)].map(
  (match) => match[1],
);

function blank(qty) {
  return { qty, grade: null, forTrade: false, note: "", valueOverride: null, paid: null, sightings: [], mints: [] };
}

async function ownedCount(page, count) {
  await page.waitForFunction(
    (n) =>
      [...document.querySelectorAll("p")].some((node) => node.textContent.replace(/\s/g, "").includes(`${n}/626`)),
    count,
  );
}

async function runViewport(browser, width, height) {
  const errors = [];
  const pageErrors = [];
  const context = await browser.newContext({ viewport: { width, height }, acceptDownloads: true });
  const page = await context.newPage();
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  page.on("pageerror", (error) => pageErrors.push(String(error)));

  await page.goto(base, { waitUntil: "domcontentloaded" });
  await page.getByRole("heading", { name: "Album €2" }).waitFor();
  await page.getByPlaceholder("Cerca titolo, paese, anno").waitFor();

  const mark = page.getByRole("button", { name: /^Segna / });
  for (let n = 1; n <= 3; n += 1) {
    let marked = false;
    for (let attempt = 0; attempt < 4 && !marked; attempt += 1) {
      await mark.first().click();
      try {
        await page.waitForFunction(
          (count) =>
            [...document.querySelectorAll("p")].some((node) =>
              node.textContent.replace(/\s/g, "").includes(`${count}/626`),
            ),
          n,
          { timeout: 2500 },
        );
        marked = true;
      } catch {
        /* il click è arrivato prima dell'idratazione */
      }
    }
    if (!marked) throw new Error(`non sono riuscito a segnare la moneta ${n}`);
  }

  await page.getByRole("button", { name: "Scheda, conservazione e prezzo" }).first().click();
  const sheet = page.getByRole("dialog");
  await sheet.waitFor();
  await page.keyboard.press("Escape");
  await sheet.waitFor({ state: "hidden" });

  await page.getByRole("button", { name: "Esporta" }).click();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Salva una copia (JSON)" }).click(),
  ]);
  const saved = JSON.parse(readFileSync(await download.path(), "utf8"));
  const savedCoins = Object.values(saved.holdings).filter((holding) => holding.qty > 0).length;
  if (savedCoins !== 3) throw new Error(`JSON con ${savedCoins} monete, attese 3`);

  await page.reload({ waitUntil: "domcontentloaded" });
  await ownedCount(page, 3);
  await page.getByRole("button", { name: "Esporta" }).click();
  await page.locator('input[type="file"]').setInputFiles(await download.path());
  await page.getByText(/3 monete in album/).waitFor();
  await page.getByRole("button", { name: "Sostituisci" }).click();
  await page.getByRole("button", { name: "Conferma sostituzione" }).click();
  await page.keyboard.press("Escape");
  await ownedCount(page, 3);

  const holdings = Object.fromEntries(ids.slice(0, 50).map((id) => [id, blank(1)]));
  await page.evaluate(
    ({ holdings }) => {
      localStorage.setItem(
        "album-euro2",
        JSON.stringify({ state: { holdings, trades: [], customCoins: [] }, version: 1 }),
      );
      localStorage.setItem(
        "album-euro2-ui",
        JSON.stringify({ view: "album", year: "tutti", country: "tutti", bucket: "tutte" }),
      );
    },
    { holdings },
  );
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.getByText("Qui ci sono tutti gli anni, paese per paese.").waitFor();
  await page.getByText("50 schede").waitFor();
  const schede = page.getByRole("button", { name: "Scheda, conservazione e prezzo" });
  const first = await schede.count();
  if (first > 40) throw new Error(`prima schermata con ${first} schede, attese al massimo 40`);
  if (first < 1) throw new Error("nessuna scheda in album");
  await page.locator("ul li").last().scrollIntoViewIfNeeded();
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll("button")].filter((button) =>
        button.textContent?.includes("Scheda, conservazione"),
      ).length > 40,
  );
  const after = await schede.count();
  if (after <= first) throw new Error(`dopo lo scorrimento ancora ${after} schede`);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  if (overflow > 1) throw new Error(`scorrimento orizzontale ${overflow}px`);

  await context.close();
  return { width, height, first, after, overflow, errors, pageErrors, savedCoins };
}

const browser = await chromium.launch({ headless: true });
const results = [];
try {
  for (const viewport of [
    [390, 844],
    [1280, 800],
  ]) {
    results.push(await runViewport(browser, viewport[0], viewport[1]));
  }
} finally {
  await browser.close();
}
const failed = results.some((result) => result.errors.length || result.pageErrors.length);
console.log(JSON.stringify({ ok: !failed, results }, null, 2));
if (failed) process.exit(1);

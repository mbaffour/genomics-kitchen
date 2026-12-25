// Drives the built app (npm run build) in a headless Chrome or Chromium at phone
// width, with no extra packages: a local server serves dist/ plus a page that
// holds the app in a 390x844 frame, clicks through it and reports back.
// CHROME=<path> picks the browser, DIST=<folder> another build, PORT a port.
import { createServer } from "node:http";
import { readFile, mkdtemp, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import { spawn, execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { extname, join, resolve } from "node:path";

const DIST = resolve(process.env.DIST || "dist");
const BASE = "/genomics-kitchen/";
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png" };

// Runs in the browser.
async function drive() {
  const results = [];
  const frame = document.querySelector("iframe");
  const win = () => frame.contentWindow;
  const doc = () => frame.contentDocument;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  // A getter that throws (the page is still being swapped) counts as "not yet".
  async function until(what, get) {
    const end = Date.now() + 15000;
    let problem = "";
    do {
      try {
        const value = get();
        if (value) return value;
      } catch (error) { problem = ` (${error.message})`; }
      await sleep(50);
    } while (Date.now() < end);
    throw new Error(`timed out waiting for ${what}${problem}`);
  }
  // The open tool's own container (older builds draw the page straight into main).
  const view = () => doc().querySelector("main > div:not([hidden])") || doc().querySelector("main");
  const button = (label, root = view()) => [...root.querySelectorAll("button")].find((b) => b.textContent.trim() === label);
  async function open(tool) {
    // Wait for the old page to be gone, or its buttons get clicked just before it is replaced.
    frame.src = "about:blank";
    await until("a blank frame", () => win().location.href === "about:blank" && !doc().querySelector("nav"));
    frame.src = `BASE#${tool}`;
    await until("the app", () => doc().querySelector("nav button"));
    button(tool, doc().querySelector("nav")).click();
    await until(`${tool} to open`, () => doc().querySelector("h1") && button("Load sample data"));
    button("Load sample data").click();
    const run = await until("the run button", () => view().querySelector("button.primary:not([disabled])"));
    run.click();
    await until(`${tool} results`, () => view().querySelector(".result-plate"));
  }
  async function check(name, run) {
    try {
      const problem = await run();
      results.push({ name, pass: !problem, notes: problem || "OK" });
    } catch (error) {
      results.push({ name, pass: false, notes: error.message });
    }
  }

  for (const tool of ["SeqSieve", "ReadLens", "SeqCompare", "ORFScout", "HMMForge"]) {
    await check(`${tool} fits a 390 px screen`, async () => {
      await open(tool);
      await sleep(100);
      const width = doc().documentElement.clientWidth;
      // Tables, previews and wide figures scroll inside their own box.
      const out = [...doc().querySelectorAll("nav button, main *")].filter((el) => {
        const box = el.getBoundingClientRect();
        return box.width && (box.right > width + 1 || box.left < -1) && !el.closest(".table-wrap, pre, .figure-svg");
      });
      if (doc().documentElement.scrollWidth > width) return `page is ${doc().documentElement.scrollWidth} px wide`;
      return out.length ? `${out.length} element(s) off screen, first: ${out[0].tagName} ${out[0].textContent.slice(0, 40)}` : "";
    });
  }

  for (const [tool, label, target] of [
    ["SeqSieve", "Send deduplicated FASTA to ReadLens", "ReadLens"],
    ["ORFScout", "Send protein ORF FASTA to HMMForge", "HMMForge"],
    ["HMMForge", "Send cleaned protein FASTA to SeqSieve", "SeqSieve"],
  ]) {
    await check(`${tool} output arrives in ${target}`, async () => {
      await open(tool);
      button(label).click();
      await until(`${target} to show the file from ${tool}`, () => win().location.hash === `#${target}` && view().querySelector(".ingredient-note")?.textContent.includes(`Received from ${tool}`));
      return "";
    });
  }

  await check("A changed setting marks the results as stale", async () => {
    await open("ReadLens");
    if (view().querySelector(".stale-note")) return "marked stale before any change";
    const field = view().querySelector('input[type="number"]');
    const type = (text) => {
      Object.getOwnPropertyDescriptor(win().HTMLInputElement.prototype, "value").set.call(field, text);
      field.dispatchEvent(new (win().Event)("input", { bubbles: true }));
    };
    type("35");
    await until("the stale note", () => view().querySelector(".stale-note"));
    type("20");
    await until("the stale note to go once the setting is typed back", () => !view().querySelector(".stale-note"));
    return "";
  });

  await check("An export too large to build gives a message, not a blank page", async () => {
    await open("SeqSieve");
    const json = win().JSON;
    const real = json.stringify;
    // What V8 does when the string passes its length limit.
    json.stringify = function stringify(value, ...rest) {
      if (value?.app === "Genomics Kitchen") throw new (win().RangeError)("Invalid string length");
      return real.call(json, value, ...rest);
    };
    button("JSON metadata").click();
    await until("a message in the JSON tab", () => /too large/.test(view()?.querySelector(".alert")?.textContent));
    [...view().querySelectorAll(".export-jar")].find((b) => b.textContent.includes("Reproducibility JSON")).click();
    await until("a message by the export buttons", () => /too large/.test(view().querySelector(".export-pantry .alert")?.textContent));
    if (!view().querySelector(".result-plate")) return "the results were lost";
    json.stringify = real;
    view().querySelector("button.primary").click();
    await until("the old message to go after a new run", () => !view().querySelector(".export-pantry .alert") && view().querySelector(".result-plate"));
    return "";
  });

  await check("The Blog page promises only the SeqCompare reports there are", async () => {
    frame.src = "about:blank";
    await until("a blank frame", () => win().location.href === "about:blank" && !doc().querySelector("nav"));
    frame.src = `BASE#Blog`;
    const card = await until("the SeqCompare card", () => doc().querySelector("main").textContent.match(/Core, accessory[^.]*\./));
    return /subset/i.test(card[0]) ? `still says "${card[0]}"` : "";
  });

  await fetch("/result", { method: "POST", body: JSON.stringify(results) });
}

function findChrome() {
  if (process.env.CHROME) return process.env.CHROME;
  const mac = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
  if (existsSync(mac)) return mac;
  for (const name of ["google-chrome", "chromium", "chromium-browser"]) {
    try { execFileSync("which", [name], { stdio: "ignore" }); return name; } catch { /* try the next */ }
  }
  throw new Error("No Chrome or Chromium found; set CHROME to its path.");
}

if (!existsSync(join(DIST, "index.html"))) throw new Error(`${DIST} has no build; run "npm run build" first.`);
const chrome = findChrome();
let finish;
const report = new Promise((r) => { finish = r; });
const server = createServer(async (request, response) => {
  const path = new URL(request.url, "http://localhost").pathname;
  if (path === "/check") {
    response.writeHead(200, { "content-type": "text/html" });
    response.end(`<!doctype html><body style="margin:0"><iframe style="width:390px;height:844px;border:0"></iframe><script>(${drive.toString().replaceAll("`BASE#", `\`${BASE}#`)})()</script>`);
  } else if (path === "/result") {
    let body = "";
    for await (const chunk of request) body += chunk;
    response.end();
    finish(JSON.parse(body));
  } else {
    const file = join(DIST, path.replace(BASE, "") || "index.html");
    try {
      const data = await readFile(file.startsWith(DIST) ? file : join(DIST, "index.html"));
      response.writeHead(200, { "content-type": TYPES[extname(file)] || "application/octet-stream" });
      response.end(data);
    } catch {
      response.writeHead(404);
      response.end();
    }
  }
});
await new Promise((r) => server.listen(Number(process.env.PORT || 0), "127.0.0.1", r));
const profile = await mkdtemp(join(tmpdir(), "gk-browser-"));
const browser = spawn(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--hide-scrollbars", "--no-first-run", `--user-data-dir=${profile}`, "--window-size=900,900", `http://127.0.0.1:${server.address().port}/check`], { stdio: "ignore" });
const failed = new Promise((_, reject) => {
  browser.on("error", reject);
  setTimeout(() => reject(new Error("The browser did not report within 180 s.")), 180000).unref();
});
try {
  const results = await Promise.race([report, failed]);
  console.table(results);
  if (results.some((r) => !r.pass)) process.exitCode = 1;
} finally {
  const gone = new Promise((r) => browser.once("exit", r));
  browser.kill();
  await Promise.race([gone, new Promise((r) => setTimeout(r, 3000))]);
  server.closeAllConnections();
  server.close();
  await rm(profile, { recursive: true, force: true, maxRetries: 5 });
}

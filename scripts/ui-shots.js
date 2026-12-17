// Temporary: pictures of app.solvedexile.com to match its look (read only, a few pages, no sign-in)
const { chromium } = require(process.env.NPM_ROOT + "/playwright");
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  const out = async (name, full) => { const s64 = (await p.screenshot({ type: "jpeg", quality: 70, fullPage: !!full })).toString("base64"); for (let i = 0; i * 3000 < s64.length; i++) console.log("IMG " + name + " " + i + " " + s64.slice(i * 3000, (i + 1) * 3000)); };
  await p.goto("https://app.solvedexile.com/", { waitUntil: "networkidle", timeout: 60000 }).catch((e) => console.log("ERR " + e.message));
  await p.waitForTimeout(4000); await out("se-home"); await out("se-home-full", true);
  const links = await p.evaluate(() => [...document.querySelectorAll("a[href]")].map((a) => a.href + " | " + a.textContent.trim().slice(0, 40)).filter((x) => x.includes("solvedexile")).slice(0, 60));
  console.log("LINKS " + JSON.stringify(links));
  const css = await p.evaluate(() => { const cs = getComputedStyle(document.body), h = document.querySelector("h1,h2,h3"), n = document.querySelector("nav,aside,header");
    const pick = (el) => el ? (({ fontFamily, fontSize, fontWeight, color, backgroundColor, letterSpacing }) => ({ fontFamily, fontSize, fontWeight, color, backgroundColor, letterSpacing }))(getComputedStyle(el)) : null;
    const cards = [...document.querySelectorAll("div")].filter((d) => { const s = getComputedStyle(d); return s.borderRadius !== "0px" && s.backgroundColor !== "rgba(0, 0, 0, 0)"; }).slice(0, 6).map((d) => { const s = getComputedStyle(d); return [s.backgroundColor, s.borderRadius, s.border, s.boxShadow].join(" ; "); });
    const vars = [...document.styleSheets].flatMap((ss) => { try { return [...ss.cssRules].filter((r) => r.selectorText === ":root" || r.selectorText === ".dark").map((r) => r.cssText.slice(0, 1500)); } catch (e) { return []; } });
    return { body: pick(document.body), heading: pick(h), nav: pick(n), cards, vars }; });
  console.log("CSS " + JSON.stringify(css));
  const seen = new Set();
  for (const l of links.map((x) => x.split(" | ")[0])) { if (seen.size >= 7) break; const u = l.split("#")[0]; if (seen.has(u) || u === "https://app.solvedexile.com/") continue; seen.add(u);
    await p.goto(u, { waitUntil: "networkidle", timeout: 45000 }).catch(() => {}); await p.waitForTimeout(3000);
    await out("se-" + seen.size); console.log("PAGE " + seen.size + " " + u); }
  await b.close();
})();

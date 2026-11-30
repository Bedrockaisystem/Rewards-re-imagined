// Automated rubric checks. Run after `next build`. Exits non-zero on any failure.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { join } from "node:path";
const results = [];
const check = (id, name, ok, detail = "") => results.push({ id, name, ok, detail });

// 2. Landing initial JS <= 250 KB gzip (scripts in the prerendered HTML only; lazy chunks excluded)
const html = readFileSync(".next/server/app/index.html", "utf8");
const srcs = [...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map((m) => m[1]);
const kb = [...new Set(srcs)].reduce((n, s) => n + gzipSync(readFileSync(join(".next", s.replace(/^\/_next\//, "")))).length, 0) / 1024;
check(2, "landing initial JS <= 250 KB gzip", kb <= 250, `${kb.toFixed(1)} KB`);

// 2b. Lazy libs must not be in the initial scripts
const heavy = ["ogl", "gsap", "lenis"];
const leaked = srcs.filter((s) => heavy.some((h) => readFileSync(join(".next", s.replace(/^\/_next\//, "")), "utf8").includes(`from"${h}"`)));
check(2, "WebGL/scroll libs not in initial chunks", leaked.length === 0, leaked.join(","));

// 5/23. transform/opacity-only animation and token use: no animated layout properties in CSS
const css = readdirSync(".next/static/css").map((f) => readFileSync(join(".next/static/css", f), "utf8")).join("\n");
const bad = css.match(/transition(?:-property)?:[^;}]*\b(width|height|top|left|margin|padding)\b/g);
check(5, "no layout-property transitions", !bad, bad?.join(";") ?? "");

// 8. product code (everything outside landing components) has no WebGL imports; HeroShader is the only importer
const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
const offenders = walk("src").filter((f) => /\.(t|j)sx?$/.test(f) && !f.endsWith("HeroShader.ts") && /from "(ogl|three)"/.test(readFileSync(f, "utf8")));
check(8, "WebGL imported only by HeroShader", offenders.length === 0, offenders.join(","));

// 24. dark-pattern copy lint
const copy = walk("src").filter((f) => /\.tsx$/.test(f)).map((f) => readFileSync(f, "utf8")).join("\n").toLowerCase();
const banned = ["hurry", "only .* left", "ends in", "limited time", "don't miss", "(?<!no guilt )streak"].filter((p) => new RegExp(p).test(copy));
check(24, "no dark-pattern copy", banned.length === 0, banned.join(","));

for (const r of results) console.log(`${r.ok ? "PASS" : "FAIL"} #${r.id} ${r.name} ${r.detail}`);
process.exit(results.every((r) => r.ok) ? 0 : 1);

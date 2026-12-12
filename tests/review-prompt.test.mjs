// AI 요청문 시험: 초안 요청문의 보강 규칙, 검토 요청문에 본문·활동 자료가 들어가는지, 빈 본문 차단. 실행: node tests/review-prompt.test.mjs
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert";

const chrome = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const dir = mkdtempSync(join(tmpdir(), "review-"));

async function browserTest() {
  const el = (id) => document.getElementById(id);
  const type = (id, v) => { el(id).value = v; el(id).dispatchEvent(new Event("input", { bubbles: true })); };
  const out = {};
  try {
    localStorage.clear();
    let copied = null;
    Object.defineProperty(navigator, "clipboard", { value: { writeText: async (t) => { copied = t; } } });
    const copy = async (id) => { copied = null; el(id).click(); await new Promise((r) => setTimeout(r, 50)); return copied; };
    type("programName", "함끼든든");
    type("activityMemo", "- 샌드위치를 만들었음");
    type("homepageBody", "");
    out.emptyReview = await copy("btnCopyReviewPrompt");
    out.emptyToast = el("toast").textContent;
    type("postTitle", "[소식] 함끼든든 12월 활동");
    type("homepageBody", "안녕하세요. 참여자들이 샌드위치를 만들엇습니다.");
    out.review = await copy("btnCopyReviewPrompt");
    out.draft = await copy("btnCopyAiPrompt");
  } catch (e) { out.error = String(e.stack || e); }
  await fetch("/result", { method: "POST", body: JSON.stringify(out) });
}

let onResult;
const page = html.replace("</body>", () => `<script>window.addEventListener("load", () => { (${browserTest})(); });</script></body>`);
const server = createServer((req, res) => {
  if (req.url !== "/result") { res.setHeader("Content-Type", "text/html; charset=utf-8"); return res.end(page); }
  let body = "";
  req.setEncoding("utf8");
  req.on("data", (d) => { body += d; }).on("end", () => { res.end(); onResult(JSON.parse(body)); });
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const result = new Promise((resolve, reject) => { onResult = resolve; setTimeout(() => reject(new Error("브라우저 응답 없음")), 60000).unref(); });
const proc = spawn(chrome, ["--headless", "--disable-gpu", "--no-first-run", `--user-data-dir=${join(dir, "profile")}`, `http://127.0.0.1:${server.address().port}/`], { stdio: "ignore" });
const closed = new Promise((r) => proc.on("exit", r));
try {
  const out = await result;
  assert.ok(!out.error, out.error);
  assert.equal(out.emptyReview, null, "빈 본문은 복사하지 않는다");
  assert.match(out.emptyToast, /검토할 본문이 없습니다/);
  assert.match(out.review, /제목: \[소식\] 함끼든든 12월 활동/);
  assert.match(out.review, /만들엇습니다/);
  assert.match(out.review, /핵심 활동 메모:\n- 샌드위치를 만들었음/);
  assert.match(out.review, /확인된 발언: \(없음/);
  assert.match(out.review, /종합 판정/);
  assert.match(out.draft, /상투어/);
  assert.match(out.draft, /확인된 발언: \(없음/);
  console.log("통과");
} finally {
  proc.kill();
  await closed;
  server.close();
  rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
}

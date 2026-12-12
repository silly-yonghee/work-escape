// 초안 생성 시험: 메모 줄을 활동 항목으로 나누는 규칙. 실행: node tests/draft.test.mjs
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert";

const chrome = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const dir = mkdtempSync(join(tmpdir(), "draft-"));

const memos = {
  wrapped: "사회복지법인 기아대책(대표 서경석)이\n강동구청으로부터 위탁 운영하고 있는\n강동종합사회복지관(관장 임정백)에서는\n청년 고립가구 요리동아리 '함끼든든'\n마지막 활동을 진행했습니다!",
  bullets: "- 겨울 마을을 만들었음\n- 서로의 작품을 소개함\n- 단체 사진을 찍었음",
  nouns: "- 윷놀이\n- 제기차기",
  wrappedBullet: "- 참여자들이 직접 고른 재료로\n  샌드위치를 만들었음\n- 남은 음식은 함께 나누었음",
};

async function browserTest(memos) {
  const el = (id) => document.getElementById(id);
  const type = (id, v) => { el(id).value = v; el(id).dispatchEvent(new Event("input", { bubbles: true })); };
  const out = {};
  try {
    localStorage.clear();
    type("programName", "함끼든든");
    for (const [name, memo] of Object.entries(memos)) {
      type("activityMemo", memo);
      el("btnGenerateDraft").click();
      el("btnConfirmOverwrite").click(); // 두 번째부터는 덮어쓰기 확인이 뜰 수 있다
      out[name] = el("homepageBody").value.split("\n\n")[2]; // 인사말, 소개 문장 다음이 메모 문단
    }
  } catch (e) { out.error = String(e.stack || e); }
  await fetch("/result", { method: "POST", body: JSON.stringify(out) });
}

let onResult;
const page = html.replace("</body>", () => `<script>window.addEventListener("load", () => { (${browserTest})(${JSON.stringify(memos)}); });</script></body>`);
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
  assert.equal(out.wrapped, "사회복지법인 기아대책(대표 서경석)이 강동구청으로부터 위탁 운영하고 있는 강동종합사회복지관(관장 임정백)에서는 청년 고립가구 요리동아리 '함끼든든' 마지막 활동을 진행했습니다!");
  assert.equal(out.bullets, "이날은 겨울 마을을 만들었는데요. 또한 서로의 작품을 소개했습니다. 이어서 단체 사진을 찍었답니다.");
  assert.equal(out.nouns, "이날 활동에서는 윷놀이를 중심으로 시간을 보냈는데요. 이어서 제기차기를 함께했답니다.");
  assert.equal(out.wrappedBullet, "이날은 참여자들이 직접 고른 재료로 샌드위치를 만들었는데요. 이어서 남은 음식은 함께 나누었답니다.");
  console.log("통과");
} finally {
  proc.kill();
  await closed;
  server.close();
  rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
}

// 통합 게시물 블록 편집 시험: 나란히·추가·빼기·이동, 사진 변경 반영, 작업원본 왕복. 실행: node tests/blocks.test.mjs
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert";

const chrome = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const dir = mkdtempSync(join(tmpdir(), "blocks-"));

async function browserTest(seed) {
  const el = (id) => document.getElementById(id);
  const q = (s) => [...document.querySelectorAll(s)];
  const wait = async (fn) => { for (let i = 0; i < 300; i++) { if (fn()) return; await new Promise((r) => setTimeout(r, 30)); } throw new Error("timeout " + fn); };
  const type = (node, v) => { node.value = v; node.dispatchEvent(new Event("input", { bubbles: true })); };
  const give = (id, file) => { const dt = new DataTransfer(); dt.items.add(file); el(id).files = dt.files; el(id).dispatchEvent(new Event("change")); };
  const rows = () => q("#unifiedBlockList .block-row").map((r) => r.querySelector(".block-type").textContent + ":" + r.children[2].textContent.replace("따로 놓기", "").replace("다음 사진과 나란히", "").trim());
  const row = (i) => q("#unifiedBlockList .block-row")[i];
  const button = (i, label) => [...row(i).querySelectorAll("button")].find((b) => b.textContent === label);
  const height = () => el("unifiedPostCanvas").height;
  const root = await navigator.storage.getDirectory();
  window.showDirectoryPicker = async () => root.getDirectoryHandle("NAS", { create: true });
  const save = async () => {
    el("toast").textContent = ""; el("btnSaveWork").click();
    await wait(() => /저장했습니다/.test(el("toast").textContent));
    for await (const [name, h] of (await root.getDirectoryHandle("NAS")).entries()) if (name.endsWith(".json")) return (await h.getFile()).text();
  };
  const load = async (text) => { el("toast").textContent = ""; give("workFileInput", new File([text], "w.json")); await wait(() => el("toast").textContent); return el("toast").textContent; };
  const photo = async (k) => {
    const c = document.createElement("canvas"); c.width = 1500; c.height = 1000;
    const g = c.getContext("2d");
    for (let i = 0; i < 200; i++) { g.fillStyle = `hsl(${i * 37 + k * 70},80%,50%)`; g.fillRect((i * 97) % 1500, (i * 61) % 1000, 90, 70); }
    const n = q(".photo-card").length;
    give("photoInput", new File([await new Promise((r) => c.toBlob(r))], `p${k}.png`, { type: "image/png" }));
    await wait(() => q(".photo-card").length === n + 1);
  };
  const out = {};
  try {
    localStorage.clear();
    window.confirm = () => true;
    if (!seed) {
      type(el("programName"), "유아 창의미술"); type(el("activityMemo"), "- 겨울 마을을 만들었음");
      el("btnGenerateDraft").click();
      for (const k of [0, 1, 2]) await photo(k);
      out.auto = rows();
      const h0 = height();
      button(2, "다음 사진과 나란히").click();
      out.paired = rows(); out.pairShorter = height() < h0;

      const add = row(0).querySelector("select");
      add.value = "quote"; add.dispatchEvent(new Event("change"));
      out.focused = document.activeElement === row(1).querySelector("textarea");
      const h1 = height();
      type(row(1).querySelector("textarea"), "처음 만든 눈사람이 제일 커요");
      out.quoteTaller = height() > h1;
      out.quoteKeepsFocus = document.activeElement === row(1).querySelector("textarea");

      const h2 = height();
      const tags = q("#unifiedBlockList .block-row").length - 1;
      row(tags).querySelector("input[type=checkbox]").click();
      out.tagsOffShorter = height() < h2;

      // 블록별 저장: 다운로드 대신 파일 이름과 이미지 크기를 모은다
      const files = [];
      const realClick = HTMLAnchorElement.prototype.click;
      HTMLAnchorElement.prototype.click = function () { files.push({ name: this.download, href: this.href }); };
      el("btnDownloadUnifiedParts").click();
      await wait(() => files.length === 7);
      await new Promise((r) => setTimeout(r, 400));
      HTMLAnchorElement.prototype.click = realClick;
      const sizes = await Promise.all(files.map((f) => new Promise((r) => { const im = new Image(); im.onload = () => r([im.width, im.height]); im.src = f.href; })));
      out.parts = files.map((f, i) => [f.name.replace(/^.*통합게시물_/, ""), ...sizes[i]]);
      out.canvasHeight = height();

      button(4, "↑").click();
      out.moved = rows();

      q('[data-act="delete"]')[0].click(); // 2단계에서 1번 사진 삭제
      out.afterDelete = rows();
      await photo(3);
      out.afterAdd = rows();

      out.work = await save();
      await load(out.work); // 저장된 사진은 JPG라 불러온 뒤의 이미지끼리 비교한다
      out.shot = el("unifiedPostCanvas").toDataURL();

      document.querySelector('[data-layout="grid2"]').click();
      out.reset = rows();
    } else {
      out.toast = await load(seed.work);
      out.rows = rows(); out.shot = el("unifiedPostCanvas").toDataURL(); out.work = await save();
      const old = JSON.parse(seed.work); delete old.state.unifiedBlocks;
      out.oldToast = await load(JSON.stringify(old)); out.oldRows = rows();
      const bad = JSON.parse(seed.work); bad.state.unifiedBlocks = [{ type: "photos", ids: [] }];
      out.badToast = await load(JSON.stringify(bad));
    }
  } catch (e) { out.error = String(e.stack || e); }
  await fetch("/result", { method: "POST", body: JSON.stringify(out) });
}

let page = "", onResult;
const server = createServer((req, res) => {
  if (req.url !== "/result") { res.setHeader("Content-Type", "text/html; charset=utf-8"); return res.end(page); }
  let body = "";
  req.setEncoding("utf8");
  req.on("data", (d) => { body += d; }).on("end", () => { res.end(); onResult(JSON.parse(body)); });
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));

async function run(seed) {
  const code = `(${browserTest})(${JSON.stringify(seed).replaceAll("<", "\\u003c")})`;
  page = html.replace("</body>", () => `<script>window.addEventListener("load", () => { ${code} });</script></body>`);
  let timer;
  const result = new Promise((resolve, reject) => { onResult = resolve; timer = setTimeout(() => reject(new Error("브라우저 응답 없음")), 60000); });
  const proc = spawn(chrome, ["--headless", "--disable-gpu", "--no-first-run", `--user-data-dir=${join(dir, "profile" + (seed ? 2 : 1))}`, `http://127.0.0.1:${server.address().port}/`], { stdio: "ignore" });
  const closed = new Promise((r) => proc.on("exit", r));
  try {
    const out = await result;
    assert.ok(!out.error, out.error);
    return out;
  } finally {
    clearTimeout(timer);
    proc.kill();
    await closed;
  }
}

try {
  const a = await run(null);
  assert.deepEqual(a.auto, ["본문:3단계의 게시물 본문", "소제목:", "사진:사진 1", "사진:사진 2", "사진:사진 3", "해시태그:선택한 해시태그"]);
  assert.deepEqual(a.paired.slice(2, 4), ["사진:사진 1 · 2 나란히", "사진:사진 3"]);
  assert.ok(a.pairShorter, "나란히 놓으면 이미지가 짧아져야 함");
  assert.ok(a.focused && a.quoteTaller && a.quoteKeepsFocus, "인용구를 추가하면 입력 칸에 커서가 가고, 입력하면 이미지에 들어가야 함");
  assert.ok(a.tagsOffShorter, "체크를 끈 블록은 이미지에서 빠져야 함");
  assert.deepEqual(a.parts.map((p) => p[0]), ["01_제목.jpg", "02_본문.jpg", "03_인용구.jpg", "04_소제목.jpg", "05_사진.jpg", "06_사진.jpg", "07_하단.jpg"], "체크한 블록만 순서대로 저장해야 함");
  assert.ok(a.parts.every(([, w, h]) => w === 980 && h > 40 && h < a.canvasHeight), "각 파일은 게시물 폭 그대로, 일부 높이만 담아야 함");
  assert.ok(a.parts[4][2] > a.parts[2][2], "사진 블록이 인용구 블록보다 높아야 함");
  assert.deepEqual(a.moved.slice(3, 5), ["사진:사진 3", "사진:사진 1 · 2 나란히"]);
  assert.deepEqual(a.afterDelete.slice(3, 5), ["사진:사진 2", "사진:사진 1"], "지운 사진은 빠지고 번호가 다시 매겨져야 함");
  assert.deepEqual(a.afterAdd.slice(3, 6), ["사진:사진 2", "사진:사진 1", "사진:사진 3"], "새 사진은 마지막 사진 블록 뒤에 들어가야 함");
  assert.equal(a.reset.length, 5, "사진 배치를 누르면 자동 순서로 돌아가야 함");

  const b = await run({ work: a.work });
  assert.deepEqual(b.rows, a.afterAdd, "불러온 뒤 블록 순서가 같아야 함");
  assert.ok(b.shot === a.shot && b.work === a.work, "불러온 뒤 이미지와 작업원본이 같아야 함");
  assert.match(b.oldToast, /불러왔습니다/);
  assert.equal(b.oldRows.length, 6, "블록 정보가 없는 예전 작업원본은 자동 순서로 열려야 함");
  assert.match(b.badToast, /읽을 수 없습니다/);
  console.log("통과");
} finally {
  server.close();
  rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
}

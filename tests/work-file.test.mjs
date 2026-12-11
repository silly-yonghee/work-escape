// 작업원본 왕복 시험: 저장 → 새로 연 페이지에서 불러오기 → 다시 저장. 실행: node tests/work-file.test.mjs
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert";

const chrome = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const dir = mkdtempSync(join(tmpdir(), "work-file-"));

async function browserTest(seed) {
  const el = (id) => document.getElementById(id);
  const wait = async (fn) => { for (let i = 0; i < 200; i++) { if (fn()) return; await new Promise((r) => setTimeout(r, 30)); } throw new Error("timeout " + fn); };
  const type = (id, v) => { el(id).value = v; el(id).dispatchEvent(new Event("input", { bubbles: true })); };
  const give = (id, file) => { const dt = new DataTransfer(); dt.items.add(file); el(id).files = dt.files; el(id).dispatchEvent(new Event("change")); };
  // 실제 폴더 대신 브라우저 안의 시험용 폴더(OPFS)를 쓴다. 폴더 기억 기능까지 그대로 시험된다.
  const root = await navigator.storage.getDirectory();
  const out = { picked: 0 };
  let savedAs = null, asked = 0;
  window.showDirectoryPicker = async () => { out.picked++; return root.getDirectoryHandle("NAS", { create: true }); };
  window.showSaveFilePicker = async () => ({ name: "t", createWritable: async () => ({ write: async (b) => { savedAs = b; }, close: async () => {} }) });
  const click = async (id) => { el("toast").textContent = ""; el(id).click(); await wait(() => /저장했습니다/.test(el("toast").textContent)); };
  const inFolder = async () => {
    const dir = await root.getDirectoryHandle("NAS");
    for await (const [name, h] of dir.entries()) if (name.endsWith(".json")) return (await h.getFile()).text();
  };
  const save = async () => { await click("btnSaveWork"); return inFolder(); };
  const load = async (text) => {
    el("toast").textContent = "";
    give("workFileInput", new File([text], "w.json"));
    await wait(() => el("toast").textContent);
    return el("toast").textContent;
  };
  const shots = () => ["unifiedPostCanvas", "thumbnailCanvas", "cardNewsCanvas"].map((id) => el(id).toDataURL());
  try {
    localStorage.clear();
    window.confirm = () => { asked++; return true; };
    if (!seed) {
      const c = document.createElement("canvas"); c.width = 1500; c.height = 1000;
      const g = c.getContext("2d");
      for (let i = 0; i < 300; i++) { g.fillStyle = `hsl(${i * 37},80%,50%)`; g.fillRect((i * 97) % 1500, (i * 61) % 1000, 90, 70); }
      give("photoInput", new File([await new Promise((r) => c.toBlob(r))], "사진.png", { type: "image/png" }));
      await wait(() => document.querySelector(".photo-card"));
      type("programName", "유아 창의미술"); type("activityMemo", "- 겨울 마을을 만들었음");
      el("btnGenerateDraft").click();
      type("homepageBody", el("homepageBody").value + "\n직접 고친 문장"); type("thumbMainTitle", "손으로 쓴 제목");
      document.querySelector('[data-layout="heroGrid"]').click();
      document.querySelector('.swatch-btn[data-color="blue"]').click();
      el("btnRatio4x5").click(); type("thumbZoom", "150");
      const w = JSON.parse(await save());
      w.photos[0].mosaicRects = [{ x: 100, y: 100, w: 300, h: 200 }]; w.photos[0].mosaicEnabled = true; w.photos[0].caption = "설명 </textarea>";
      const before = shots()[0];
      await load(JSON.stringify(w));
      out.mosaicChanged = before !== shots()[0];
      out.work = await save(); out.shots = shots();
    } else {
      out.toast = await load(seed.work);
      out.work = await save(); out.shots = shots(); out.body = el("homepageBody").value;
      const bad = JSON.parse(seed.work); bad.photos[0].sourceDataUrl = "https://example.com/a.jpg";
      out.badToasts = [await load("{"), await load("{}"), await load(JSON.stringify(bad))];
      out.afterBad = await save();
      window.confirm = () => false;
      const other = JSON.parse(seed.work); other.fields.postTitle = "다른 제목";
      give("workFileInput", new File([JSON.stringify(other)], "w.json"));
      await new Promise((r) => setTimeout(r, 800));
      await click("btnSaveWork"); // 덮어쓰기 거절 → 다른 이름으로 저장
      out.afterCancel = await savedAs.text(); out.keptInFolder = await inFolder() === out.afterBad; out.asked = asked;
      let downloaded = null;
      HTMLAnchorElement.prototype.click = function () { downloaded = fetch(this.href).then((r) => r.text()); };
      const proto = FileSystemFileHandle.prototype, realWritable = proto.createWritable;
      proto.createWritable = async () => ({ write: async () => {}, close: async () => {}, abort: async () => {} }); // 저장이 끝났다고 하지만 빈 파일만 남는 경우
      const nas = await root.getDirectoryHandle("NAS");
      const workName = (await nas.keys().next()).value;
      await nas.removeEntry(workName);
      await click("btnSaveWork");
      out.afterEmpty = await downloaded; out.emptyInFolder = await inFolder();
      // NAS 응답 없음: 다운로드로 남기고, 뒤늦게 풀려도 NAS에 쓰지 않는다
      const realTimeout = window.setTimeout;
      window.setTimeout = (fn, ms, ...args) => realTimeout(fn, ms === 30000 ? 300 : ms, ...args);
      let release, closed = 0, aborted = 0, opened = 0;
      proto.createWritable = async () => { opened++; return { write: () => new Promise((r) => { release = r; }), close: async () => { closed++; }, abort: async () => { aborted++; } }; };
      downloaded = null; await click("btnSaveWork"); out.afterHang = await downloaded;
      downloaded = null; await click("btnSaveWork"); out.whileHang = await downloaded;
      release(); await wait(() => aborted);
      out.hang = { opened, closed, aborted };
      // 마무리 단계에서 멈췄다가 늦게 끝나면 알린다
      let finish;
      proto.createWritable = async () => ({ write: async () => {}, close: () => new Promise((r) => { finish = r; }), abort: async () => {} });
      proto.getFile = ((real) => async function () { return finish ? new Blob([seed.work]) : real.call(this); })(proto.getFile);
      downloaded = null; await click("btnSaveWork"); out.afterCloseHang = await downloaded;
      el("toast").textContent = ""; finish(); await wait(() => el("toast").textContent); out.lateToast = el("toast").textContent;
      finish = null;
      const realGet = FileSystemDirectoryHandle.prototype.getFileHandle;
      FileSystemDirectoryHandle.prototype.getFileHandle = () => new Promise(() => {});
      downloaded = null; await click("btnSaveWork"); out.afterGetHang = await downloaded;
      FileSystemDirectoryHandle.prototype.getFileHandle = realGet;
      window.setTimeout = realTimeout;
      proto.createWritable = realWritable;
      await nas.getFileHandle(workName, { create: true });
      asked = 0; await click("btnSaveWork"); // 빈 파일은 묻지 않고 다시 쓴다
      out.afterRetry = await inFolder(); out.askedForEmpty = asked;
      el("toast").textContent = ""; give("workFileInput", new File([""], "w.json"));
      await wait(() => el("toast").textContent); out.emptyToast = el("toast").textContent;
      // 남은 빈 파일 정리: 1시간이 지난 빈 작업원본만 지운다
      const put = async (name, text) => { const w = await (await nas.getFileHandle(name, { create: true })).createWritable(); await w.write(text); await w.close(); };
      const names = async () => { const list = []; for await (const n of nas.keys()) list.push(n); return list.sort(); };
      window.confirm = () => true;
      await click("btnSaveWork");
      const keep = await names();
      const old = "20261211_옛글_작업원본.json";
      await put(old, ""); await put(`${old}.crswap`, ""); await put("20261211_다른글_작업원본.json", "내용"); await put("메모.txt", "");
      await click("btnSaveWork"); await new Promise((r) => setTimeout(r, 300));
      out.recentKept = (await names()).length === keep.length + 4;
      const realNow = Date.now; Date.now = () => realNow() + 7200000;
      await click("btnSaveWork"); await new Promise((r) => setTimeout(r, 500));
      Date.now = realNow;
      out.cleaned = JSON.stringify(await names()) === JSON.stringify([...keep, "20261211_다른글_작업원본.json", "메모.txt"].sort());
      downloaded = null;
      await root.removeEntry("NAS", { recursive: true }); // NAS 연결 끊김
      await click("btnSaveWork");
      out.afterGone = await downloaded;
    }
  } catch (e) { out.error = String(e.stack || e); }
  await fetch("/result", { method: "POST", body: JSON.stringify(out) });
}

let page = "", onResult;
const server = createServer((req, res) => {
  if (req.url !== "/result") { res.setHeader("Content-Type", "text/html; charset=utf-8"); return res.end(page); }
  let body = "";
  req.setEncoding("utf8"); // 한글이 조각 경계에서 깨지지 않게 한다
  req.on("data", (d) => { body += d; }).on("end", () => { res.end(); onResult(JSON.parse(body)); });
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));

async function run(seed) {
  const code = `(${browserTest})(${JSON.stringify(seed).replaceAll("<", "\\u003c")})`;
  page = html.replace("</body>", () => `<script>window.addEventListener("load", () => { ${code} });</script></body>`);
  let timer;
  const result = new Promise((resolve, reject) => { onResult = resolve; timer = setTimeout(() => reject(new Error("브라우저 응답 없음")), 60000); });
  const proc = spawn(chrome, ["--headless", "--disable-gpu", "--no-first-run", `--user-data-dir=${join(dir, "profile")}`, `http://127.0.0.1:${server.address().port}/`], { stdio: "ignore" });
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
  const a = await run(null), b = await run({ work: a.work });
  assert.ok(a.mosaicChanged, "모자이크가 게시물에 반영되어야 함");
  assert.equal(b.work === a.work, true, "불러온 뒤 다시 저장한 내용이 같아야 함");
  a.shots.forEach((s, i) => assert.ok(s === b.shots[i], `결과 이미지 ${i}가 같아야 함`));
  assert.match(b.body, /직접 고친 문장/);
  b.badToasts.forEach((t) => assert.match(t, /읽을 수 없습니다/));
  assert.ok(b.afterBad === b.work && b.afterCancel === b.work, "잘못된 파일·취소 시 현재 작업이 유지되어야 함");
  assert.ok(a.picked === 1 && b.picked === 0, "폴더는 처음 한 번만 골라야 함");
  assert.ok(b.asked > 0 && b.keptInFolder, "덮어쓰기를 거절하면 폴더의 원본이 그대로여야 함");
  assert.ok(b.afterGone === b.work, "폴더가 없어지면 다른 위치에 저장해야 함");
  assert.ok(b.emptyInFolder === undefined && b.afterEmpty === b.work, "빈 파일만 저장되면 지우고 다운로드로 남겨야 함");
  assert.ok(b.afterRetry === b.work && b.askedForEmpty === 0, "남은 빈 파일에는 묻지 않고 다시 저장해야 함");
  assert.ok([b.afterHang, b.whileHang, b.afterCloseHang, b.afterGetHang].every((t) => t === b.work), "NAS가 멈추면 다운로드로 남겨야 함");
  assert.match(b.lateToast, /뒤늦게/);
  assert.deepEqual(b.hang, { opened: 1, closed: 0, aborted: 1 });
  assert.ok(b.recentKept && b.cleaned, "1시간이 지난 빈 작업원본만 지워야 함");
  assert.match(b.emptyToast, /빈 파일/);
  console.log(`통과 (사진 1장 작업원본 ${Math.round(a.work.length / 1024)}KB)`);
} finally {
  server.close();
  rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
}

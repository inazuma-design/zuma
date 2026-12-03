import { test } from "node:test";
import assert from "node:assert/strict";
import { countReport } from "../src/report.mjs";

test("シートとサイトの作品数が同じで先生の作品もあれば ok", () => {
  const r = countReport({ expected: 17, shown: 17, warnings: ["行 3: Instagram「x」の形式が不正なためリンクを出しません"], skipped: [] });
  assert.equal(r.ok, true);
  assert.deepEqual(r.problems, []);
});

test("数が合わないときは件数と、出ていない理由（スキップした行・作品）を返す", () => {
  const r = countReport({
    expected: 17,
    shown: 15,
    warnings: ["行 5: 作品名が空のためスキップしました", "行 6: Instagram「x」の形式が不正なためリンクを出しません"],
    skipped: ["作品「春」（ゆっきー）をスキップ: 画像「春.jpg」が共有フォルダに見つかりません（ファイル名を確認してください）"],
  });
  assert.equal(r.ok, false);
  assert.match(r.problems[0], /スプレッドシート.*17.*サイト.*15/);
  assert.equal(r.reasons.length, 2);
  assert.ok(r.reasons.some((s) => /行 5/.test(s)));
  assert.ok(r.reasons.some((s) => /春/.test(s)));
  assert.ok(!r.reasons.some((s) => /Instagram/.test(s)));
});

test("先生の作品を読み込めなかったときも知らせる", () => {
  const r = countReport({ expected: 3, shown: 3, heroError: "画像「先生.jpg」が共有フォルダに見つかりません" });
  assert.equal(r.ok, false);
  assert.match(r.problems.join("\n"), /先生の作品/);
});

test("知らせる本文に件数・理由・直し方の目安が入る", () => {
  const r = countReport({ expected: 2, shown: 1, skipped: ["作品「春」（ゆっきー）をスキップ: 画像「春.jpg」が 2 件あります"] });
  assert.match(r.body, /2 件/);
  assert.match(r.body, /1 件/);
  assert.match(r.body, /春/);
  assert.match(r.body, /作品画像/);
});

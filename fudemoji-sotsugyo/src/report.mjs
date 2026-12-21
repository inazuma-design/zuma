// スプレッドシートの作品数と、サイトに出せた作品数を比べる。
// 合わないとき（画像が見つからない・同じ名前の画像が2つある・必須の欄が空 など）は、
// Actions でサイトを作ったあとに GitHub の Issue で知らせる（.github/workflows/fudemoji-sotsugyo.yml）。
import { appendFile } from "node:fs/promises";

/**
 * expected: シートで掲載するはずの行数（空行・掲載×・別の期は除く）
 * shown: サイトに出せた作品数
 */
export function countReport({ expected, shown, warnings = [], skipped = [], heroError = null }) {
  const problems = [];
  if (shown !== expected) problems.push(`スプレッドシートの作品は ${expected} 件ですが、サイトに出ているのは ${shown} 件です。`);
  if (heroError) problems.push(`先生の作品（トップの画像）を読み込めませんでした: ${heroError}`);
  // 出ていない理由: 画像を読めずに飛ばした作品と、欄の不備・重複で飛ばした行
  const reasons = [...skipped, ...warnings.filter((w) => /スキップしました/.test(w))];
  const body = problems.length === 0
    ? `スプレッドシートの作品 ${expected} 件が、すべてサイトに出ています。`
    : [
        ...problems,
        "",
        reasons.length ? "**出ていない理由**" : "",
        ...reasons.map((r) => `- ${r}`),
        "",
        "**よくある直し方**",
        "- スプレッドシートの「作品画像」の名前と、ドライブのファイル名が1文字も違わないか確かめる（拡張子・空白も）",
        "- ドライブに同じ名前のファイルが2つあれば、古い方をゴミ箱に入れる",
        "- ニックネーム・作品名・作品画像の欄が空でないか確かめる",
        "",
        "直したあと、次に GitHub の Actions でサイトを作り直したときに合っていれば、この知らせは自動で閉じます。",
      ].filter((l, i, a) => !(l === "" && a[i - 1] === "")).join("\n");
  return { ok: problems.length === 0, expected, shown, problems, reasons, body };
}

/** GitHub Actions の中では、結果を次の段（知らせる係）に渡す。 */
export async function writeGithubOutput(report, env = process.env) {
  if (!env.GITHUB_OUTPUT) return;
  const delim = `EOF_${Math.random().toString(36).slice(2)}`;
  await appendFile(env.GITHUB_OUTPUT, `count_ok=${report.ok}\ncount_body<<${delim}\n${report.body}\n${delim}\n`);
  if (env.GITHUB_STEP_SUMMARY) await appendFile(env.GITHUB_STEP_SUMMARY, `## 作品数の確認\n\n${report.body}\n`);
}

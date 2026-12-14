import { formatJst } from "./publish.mjs";
import { FONT_CSS_URL } from "./fonts.mjs";

export function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** メインコピー。改行ごとに行を span で包む（縦書きで 2 列目を字下げするため）。 */
function headlineHtml(text) {
  return String(text ?? "").replace(/\r\n?/g, "\n").split("\n").map((l) => `<span class="hl-line">${escapeHtml(l)}</span>`).join("<br>");
}

/** 改行だけ <br> にする。それ以外の HTML は一切通さない（自動リンクもしない）。 */
export function nl2br(text) {
  return escapeHtml(text).replace(/\n/g, "<br>");
}

/** 空行で段落（<p>）に分け、段落内の改行は <br> にする。HTML は通さない。 */
export function paragraphs(text) {
  return String(text ?? "")
    .replace(/\r\n?/g, "\n")
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${nl2br(p)}</p>`)
    .join("");
}

const attr = escapeHtml;

/**
 * 展覧会名を語のまとまり（.kw）ごとに包み、まとまりの間でだけ改行させる。
 * 「作家養成講｜座」「2｜期」のような途中改行を防ぐ。区切りは 空白・数字＋期・よく使う語。
 * 区切りに当たらない部分も 1 つのまとまりにする（例「デジタル筆文字」）。
 */
const TITLE_PHRASES = /(\s+|\d+\s*期|作家養成講座|養成講座|講座|卒業制作展|卒業制作)/;
function titleHtml(title) {
  return String(title)
    .split(TITLE_PHRASES)
    .filter(Boolean)
    .map((part) => (/^\s+$/.test(part) ? " " : `<span class="kw">${escapeHtml(part.replace(/(\d+)\s*期/, "$1期"))}</span>`))
    .join("");
}

/**
 * 作品名。英語・ハワイ語など空白で区切る言葉の続き（例「Mahalo i ka hui ʻana」）をひとまとまり（.kw）にし、
 * 見出しの行の長さをそろえる指定（text-wrap: balance）が言葉の途中で折らないようにする。日本語の部分はそのまま。
 */
const LATIN_WORD = "[A-Za-z0-9\\u00C0-\\u024F\\u02B0-\\u02FF\\u2018\\u2019'.,!?&:;()\\-]+";
const LATIN_RUN = new RegExp(`${LATIN_WORD}(?:[ \\t]+${LATIN_WORD})+`, "g");
function workTitleHtml(title) {
  const s = String(title ?? "");
  let out = "";
  let last = 0;
  for (const m of s.matchAll(LATIN_RUN)) {
    out += escapeHtml(s.slice(last, m.index)) + `<span class="kw">${escapeHtml(m[0])}</span>`;
    last = m.index + m[0].length;
  }
  return out + escapeHtml(s.slice(last));
}

function publishDateLabel(publishAt) {
  const d = new Date(publishAt);
  return new Intl.DateTimeFormat("ja-JP", { timeZone: "Asia/Tokyo", month: "long", day: "numeric" }).format(d);
}

function head({ title, description, canonical, ogImage, ogType = "website", urls, assetVersion = "", extraCss = "", noindex = false }) {
  const v = assetVersion ? `?v=${encodeURIComponent(assetVersion)}` : "";
  return `<!DOCTYPE html>
<html lang="ja">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${noindex ? '<meta name="robots" content="noindex, nofollow">\n' : ""}<title>${escapeHtml(title)}</title>
<meta name="description" content="${attr(description)}">
<link rel="canonical" href="${attr(canonical)}">
<meta property="og:type" content="${ogType}">
<meta property="og:title" content="${attr(title)}">
<meta property="og:description" content="${attr(description)}">
<meta property="og:url" content="${attr(canonical)}">
<meta property="og:site_name" content="${attr(title)}">
<meta property="og:locale" content="ja_JP">
${ogImage ? `<meta property="og:image" content="${attr(ogImage)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="${attr(ogImage)}">` : `<meta name="twitter:card" content="summary">`}
<meta name="twitter:title" content="${attr(title)}">
<meta name="twitter:description" content="${attr(description)}">
<meta name="theme-color" content="#FDF8F2">
<link rel="icon" href="${attr(urls.path("favicon.ico"))}" sizes="48x48">
<link rel="icon" href="${attr(urls.path("icon-192.png"))}" type="image/png" sizes="192x192">
<link rel="apple-touch-icon" href="${attr(urls.path("apple-touch-icon.png"))}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="${attr(FONT_CSS_URL)}">
<link rel="stylesheet" href="${attr(urls.path("assets/styles.css") + v)}">
${extraCss}
</head>`;
}

const INSTA_ICON = `<svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20"><rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="17.3" cy="6.7" r="1.1" fill="currentColor"/></svg>`;

/**
 * ページ最後の案内ボタン。講座の LP・公式LINE・ホームページのうち設定があるものを並べ、
 * 1つ目を主ボタン（塗り）、残りを枠線にする。Instagram は控えめな文字リンクで最後に置く。空の設定は出さない。
 */
function courseLinks(links = {}) {
  const items = [
    [links.course, "講座のご案内はこちら"],
    [links.line, "公式LINE"],
    [links.homepage, "ホームページ"],
  ].filter(([url]) => url);
  const out = items.map(([url, label], i) => `<li><a class="${i === 0 ? "btn-primary" : "btn-secondary"}" href="${attr(url)}" target="_blank" rel="noopener noreferrer">${label}</a></li>`);
  if (links.instagram) out.push(`<li><a class="btn-text" href="${attr(links.instagram)}" target="_blank" rel="noopener noreferrer">${INSTA_ICON}<span>Instagram</span></a></li>`);
  return out.join("\n    ");
}

/** 講師紹介（ページ最後の案内の上）。名前がなければ出さない。写真は templates/ の画像を assets/ に置いたもの。 */
/** 空白で区切った語を、途中で折り返さないかたまりにする（空白の位置でだけ改行させる） */
const keepWords = (text) => String(text).split(/[ 　]+/).filter(Boolean).map((w) => `<span class="nb">${escapeHtml(w)}</span>`).join(" ");

function instructorBlock(ins, urls, v = "") {
  if (!ins?.name) return "";
  const photo = ins.photo ? `<img class="instructor-photo" src="${attr(urls.path("assets/" + ins.photo) + v)}" alt="${attr(ins.photoAlt || ins.name)}" width="120" height="120" loading="lazy" decoding="async">` : "";
  return `<div class="instructor">
    <h2 class="instructor-heading">${escapeHtml(ins.heading || "講師紹介")}</h2>
    <div class="instructor-head">${photo}<div class="instructor-id"><p class="instructor-name">${keepWords(ins.name)}</p>${ins.role ? `<p class="instructor-role">${keepWords(ins.role)}</p>` : ""}</div></div>
    ${ins.bio ? `<div class="instructor-bio">${paragraphs(ins.bio)}</div>` : ""}
  </div>
  <hr class="course-sep">`;
}

/** 作品の Instagram リンク。1つなら「Instagram」、複数なら見分けがつくよう「@アカウント名」で並べる。 */
function instagramLinks(work) {
  const list = work.instagramUrls?.length ? work.instagramUrls : work.instagramUrl ? [work.instagramUrl] : [];
  if (list.length === 0) return "";
  const many = list.length > 1;
  return list
    .map((url) => {
      const handle = "@" + (url.match(/instagram\.com\/([^/]+)/)?.[1] ?? "");
      const aria = many ? `${work.nickname}のInstagram（${handle}）` : `${work.nickname}のInstagram`;
      return `<a class="insta" href="${attr(url)}" target="_blank" rel="noopener noreferrer" aria-label="${attr(aria)}">${INSTA_ICON}<span>${escapeHtml(many ? handle : "Instagram")}</span></a>`;
    })
    .join("\n      ");
}


/** ヒーローに置く先生の作品（受講生の一覧とは別）。無ければ空文字。 */
function heroArtFigure(heroArt, urls, { eager = true } = {}) {
  if (!heroArt) return "";
  return `<figure class="hero-art">
    <a class="hero-art-frame" href="${attr(urls.path(`assets/${heroArt.full}`))}" target="_blank" rel="noopener">
      <img src="${attr(urls.path(`assets/${heroArt.full}`))}" srcset="${attr(urls.path(`assets/${heroArt.thumb}`))} 640w, ${attr(urls.path(`assets/${heroArt.full}`))} 1600w" sizes="(min-width: 1000px) 640px, 92vw" width="${heroArt.width}" height="${heroArt.height}" alt="${attr(heroArt.alt || heroArt.caption || "")}"${eager ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async">
    </a>
    ${heroArt.caption ? `<figcaption class="hero-art-caption">${escapeHtml(heroArt.caption)}</figcaption>` : ""}
  </figure>`;
}

function footer(config, urls) {
  const year = new Date(config.publishAt).getFullYear();
  return `<footer class="site-foot">
  <p class="foot-title">${escapeHtml(config.title)}</p>
  <p class="foot-note">作品の著作権は、それぞれの作者にあります。無断転載はご遠慮ください。</p>
  <p class="foot-credit">© ${year} 筆文字似顔絵師Hira</p>
  ${staffCredit(config.credits)}
</footer>`;
}

const EXT_ICON = `<svg aria-hidden="true" viewBox="0 0 16 16" width="10" height="10"><path d="M9 2h5v5M14 2 7.5 8.5M12 9.5V13a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h3.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

/** フッターの制作スタッフ。URL があれば別タブのリンクにする。名前が無ければ出さない。 */
function staffCredit(credits) {
  const staff = (credits?.staff || []).filter((s) => s?.name);
  if (!staff.length) return "";
  const names = staff.map((s) => s.url
    ? `<a class="kw" href="${attr(s.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(s.name)}${EXT_ICON}<span class="sr-only">（別タブで開く）</span></a>`
    : `<span class="kw">${escapeHtml(s.name)}</span>`).join(" ／ ");
  return `<p class="foot-staff">${credits.label ? `<span class="kw">${escapeHtml(credits.label)}</span><br>` : ""}${names}</p>`;
}

function workCard(w, urls) {
  const href = urls.workPath(w.slug);
  const img = w.image;
  return `<li class="work-card">
  <a class="work-frame" href="${attr(href)}" aria-label="${attr(w.title)}（${attr(w.nickname)}）の作品ページ">
    <img src="${attr(urls.path(`assets/works/${img.thumb}`))}" srcset="${attr(urls.path(`assets/works/${img.thumb}`))} 640w, ${attr(urls.path(`assets/works/${img.full}`))} 1600w" sizes="(min-width: 1000px) 340px, (min-width: 600px) 46vw, 92vw" width="${img.thumbWidth}" height="${img.thumbHeight}" alt="${attr(w.nickname)}さんの作品「${attr(w.title)}」" loading="lazy" decoding="async" data-full="${attr(urls.path(`assets/works/${img.full}`))}" data-full-width="${img.width}" data-full-height="${img.height}">
  </a>
  <div class="work-caption">
    <h3 class="work-title"><a href="${attr(href)}">${workTitleHtml(w.title)}</a></h3>
    <p class="work-author">${escapeHtml(w.nickname)}</p>
    <p class="work-comment">${w.comment ? nl2br(w.comment) : ""}</p>
    <div class="work-actions">
      <a class="work-link" href="${attr(href)}">作品ページを見る</a>
      <button type="button" class="work-zoom" data-lightbox="${attr(w.slug)}">拡大して見る</button>
    </div>
    <div class="work-sns">${instagramLinks(w)}</div>
  </div>
</li>`;
}

export function renderIndex({ config, works, urls, assetVersion = "", heroArt = null, noindex = false }) {
  const v = assetVersion ? `?v=${encodeURIComponent(assetVersion)}` : "";
  const description = config.hero?.description || `${config.title}。受講生の卒業作品をオンラインで展示しています。`;
  const count = works.length;
  // トップの OGP 画像は、掲載同意が取れた代表作品（config.representativeWorkId）だけに使う
  const representative = config.representativeWorkId ? works.find((w) => w.id === config.representativeWorkId) : null;
  const heroImage = heroArt ? urls.abs(`assets/${heroArt.ogp}`) : representative ? urls.abs(`assets/works/${representative.image.ogp}`) : null;
  const gallery = count
    ? `<ul class="work-grid" id="work-grid">${works.map((w) => `${workCard(w, urls)}\n<li class="work-sep" aria-hidden="true"></li>`).join("\n")}</ul>`
    : `<p class="empty">展示準備中です。作品の掲載まで、もう少しお待ちください。</p>`;

  return `${head({ title: config.title, description, canonical: urls.abs(""), ogImage: heroImage, urls, assetVersion, noindex })}
<body class="page-index">
<a class="skip" href="#works">作品一覧へ</a>
<header class="hero${heroArt ? " has-art" : ""}">
  <div class="hero-text">
    <h1 class="hero-title">${titleHtml(config.title)}</h1>
    ${config.hero?.subheadline ? `<p class="hero-sub">${escapeHtml(config.hero.subheadline)}</p>` : ""}
    ${config.hero?.description ? `<p class="hero-desc">${nl2br(config.hero.description)}</p>` : ""}
    <p class="hero-date">${publishDateLabel(config.publishAt)} 公開</p>
  </div>
  ${heroArtFigure(heroArt, urls)}
  <p class="hero-headline">${headlineHtml(config.hero?.headline || "")}</p>
</header>
<main>
${config.greeting ? `<section class="greeting" id="greeting" aria-labelledby="greeting-heading">
  <h2 id="greeting-heading" class="section-title">ごあいさつ</h2>
  <div class="greeting-body">${paragraphs(config.greeting)}${config.greetingSign ? `<p class="greeting-sign">${escapeHtml(config.greetingSign)}</p>` : ""}</div>
</section>` : ""}
<section class="works" id="works" aria-labelledby="works-heading">
  <h2 id="works-heading" class="section-title">${escapeHtml(config.galleryHeading || "それぞれの一筆、それぞれの世界。")}</h2>
  ${config.galleryLead ? `<p class="gallery-lead">${nl2br(config.galleryLead)}</p>` : ""}
  <p class="count-line">全 <span class="count">${count}</span> 作品</p>
  ${gallery}
</section>
${config.digitalIntro ? `<section class="about" id="about" aria-label="デジタル筆文字について">
  <p class="about-body">${nl2br(config.digitalIntro)}</p>
</section>` : ""}
${config.courseIntro || config.links ? `<section class="course" id="course" aria-labelledby="course-heading">
  <div class="course-card">
  ${instructorBlock(config.instructor, urls, v)}
  <h2 id="course-heading" class="section-title course-title">${escapeHtml(config.courseHeading || "あなたも、デジタル筆文字の世界へ。")}</h2>
  ${config.courseIntro ? `<p class="course-body">${nl2br(config.courseIntro)}</p>` : ""}
  <ul class="course-links">
    ${courseLinks(config.links)}
  </ul>
  </div>
</section>` : ""}
</main>
${footer(config, urls)}
<dialog class="lightbox" id="lightbox" aria-label="作品の拡大表示">
  <button type="button" class="lb-close" data-lb-close aria-label="閉じる">×</button>
  <figure class="lb-figure">
    <img class="lb-img" alt="">
    <figcaption class="lb-caption"><span class="lb-title"></span><span class="lb-author"></span><a class="lb-link" href="#">作品ページを見る</a></figcaption>
  </figure>
  <button type="button" class="lb-nav lb-prev" data-lb-prev aria-label="前の作品">‹</button>
  <button type="button" class="lb-nav lb-next" data-lb-next aria-label="次の作品">›</button>
</dialog>
<script src="${attr(urls.path("assets/lightbox.js") + v)}" defer></script>
</body>
</html>
`;
}

export function renderWork({ config, work, prev, next, urls, index, total, assetVersion = "", noindex = false }) {
  const v = assetVersion ? `?v=${encodeURIComponent(assetVersion)}` : "";
  const title = `${work.title} ｜ ${work.nickname} ｜ ${config.title}`;
  const description = work.comment ? work.comment.replace(/\s+/g, " ").slice(0, 120) : `${work.nickname}さんの卒業作品「${work.title}」。${config.title}より。`;
  const canonical = urls.workAbs(work.slug);
  const img = work.image;
  return `${head({ title, description, canonical, ogImage: urls.abs(`assets/works/${img.ogp}`), ogType: "article", urls, assetVersion, noindex })}
<body class="page-work">
<header class="work-head">
  <a class="back" href="${attr(urls.path("#works"))}">← 展覧会にもどる</a>
  <p class="work-head-title">${escapeHtml(config.title)}</p>
</header>
<main class="work-main">
  <figure class="work-stage">
    <img src="${attr(urls.path(`assets/works/${img.full}`))}" width="${img.width}" height="${img.height}" alt="${attr(work.nickname)}さんの作品「${attr(work.title)}」" fetchpriority="high" decoding="async">
    <figcaption class="work-stage-tools"><button type="button" class="open-full" data-full="${attr(urls.path(`assets/works/${img.full}`))}">画面いっぱいで見る（指で拡大できます）</button></figcaption>
  </figure>
  <div class="work-info-col">
  <section class="work-info">
    <h1 class="work-page-title">${workTitleHtml(work.title)}</h1>
    <p class="work-page-author">${escapeHtml(work.nickname)}</p>
    ${work.comment ? `<div class="work-page-comment"><p>${nl2br(work.comment)}</p></div>` : ""}
    <div class="work-page-actions">
      <button type="button" class="share" data-share-url="${attr(canonical)}" data-share-title="${attr(title)}">この作品を共有</button>
      ${instagramLinks(work)}
    </div>
    <p class="share-note" aria-live="polite" hidden></p>
  </section>
  </div>
  <nav class="work-nav" aria-label="前後の作品">
    ${prev ? `<a class="nav-prev" href="${attr(urls.workPath(prev.slug))}" rel="prev"><span class="nav-label">前の作品</span><span class="nav-title">${escapeHtml(prev.title)}</span></a>` : `<span class="nav-empty"></span>`}
    <span class="nav-pos">${index + 1} / ${total}</span>
    ${next ? `<a class="nav-next" href="${attr(urls.workPath(next.slug))}" rel="next"><span class="nav-label">次の作品</span><span class="nav-title">${escapeHtml(next.title)}</span></a>` : `<span class="nav-empty"></span>`}
  </nav>
</main>
${footer(config, urls)}
<dialog class="lightbox" id="work-full" aria-label="作品の拡大表示">
  <button type="button" class="lb-close" data-lb-close aria-label="閉じる">×</button>
  <figure class="lb-figure">
    <img class="lb-img" alt="${attr(work.nickname)}さんの作品「${attr(work.title)}」">
    <figcaption class="lb-caption"><span class="lb-title">${escapeHtml(work.title)}</span><span class="lb-author">${escapeHtml(work.nickname)}</span></figcaption>
  </figure>
</dialog>
<script src="${attr(urls.path("assets/share.js") + v)}" defer></script>
</body>
</html>
`;
}

export function renderTeaser({ config, urls, assetVersion = "", heroArt = null }) {
  const dateLabel = publishDateLabel(config.publishAt);
  const description = `${config.title}は ${dateLabel} に公開予定です。`;
  return `${head({ title: config.title, description, canonical: urls.abs(""), ogImage: heroArt ? urls.abs(`assets/${heroArt.ogp}`) : null, urls, assetVersion })}
<body class="page-teaser">
<main class="teaser${heroArt ? " has-art" : ""}">
  <h1 class="hero-title">${titleHtml(config.title)}</h1>
  ${heroArtFigure(heroArt, urls)}
  <p class="teaser-date"><span class="teaser-date-num">${escapeHtml(dateLabel)}</span>公開予定</p>
  ${config.hero?.headline ? `<p class="hero-headline">${headlineHtml(config.hero.headline)}</p>` : ""}
  <p class="teaser-note">受講生の卒業作品を、ここに展示します。公開までもう少しお待ちください。</p>
</main>
${footer(config, urls)}
</body>
</html>
`;
}

export function renderSitemap({ works, urls }) {
  const items = [urls.abs(""), ...works.map((w) => urls.workAbs(w.slug))];
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${items.map((u) => `  <url><loc>${escapeHtml(u)}</loc></url>`).join("\n")}
</urlset>
`;
}

export function render404({ config, urls, assetVersion = "" }) {
  return `${head({ title: `ページが見つかりません ｜ ${config.title}`, description: config.title, canonical: urls.abs(""), ogImage: null, urls, assetVersion })}
<body class="page-teaser">
<main class="teaser">
  <h1 class="hero-title">ページが見つかりません</h1>
  <p class="teaser-note">URL が変わったか、作品が取り下げられた可能性があります。</p>
  <p><a class="back" href="${attr(urls.path(""))}">展覧会のトップへ</a></p>
</main>
${footer(config, urls)}
</body>
</html>
`;
}

export { formatJst };

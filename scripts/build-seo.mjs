#!/usr/bin/env node
/**
 * Runs after `vite build`: writes the pages search engines can read.
 *
 * Every page in Dutch and in English (/en/…), linked with hreflang and an NL/EN
 * switch that also sets the app's language (localStorage "nts-lang"):
 *
 *   /nederlandse-les/  · /en/dutch-lessons/   lessons and the contact form
 *   /reviews/          · /en/reviews/          students' reviews (in their own language)
 *   /video/…           · /en/video/…           one watch page per YouTube video: Emma's intro
 *                                              video and Taal Studio's lesson videos (LESSON_VIDEOS),
 *                                              which are also embedded on their grammar page
 *   /grammatica/…      · /en/grammar/…         grammar topics: title, summary and the
 *                                              short explanation (the full one and the
 *                                              exercises stay in the app, behind the login)
 *   sitemap.xml, robots.txt
 *
 * The topics come from the public_topics() function in Supabase (anon key, the
 * same env vars as the app). SEO_TOPICS_JSON=<file> uses a saved list instead.
 * The videos of the app's video library (content items of type video, already
 * published) come from public_videos() (SEO_VIDEOS_JSON=<file> instead): a
 * topic's page embeds its lesson video and links its Shorts. A lesson video
 * only gets its own watch page (for Google's video results) with an entry in
 * LESSON_VIDEOS, which has what YouTube knows and the app doesn't: upload date,
 * length, chapters.
 * Without either, only robots.txt and the sitemap of the home page are written:
 * the build never fails over SEO.
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import path from "node:path";
import { marked } from "marked";
import { PLAN_FEATURES, PLAN_OFFERS, PLAN_TEXT } from "../src/data/plans.js";

const SITE = "https://mijntaalstudio.nl";
const DIST = path.resolve("dist");
const LEVELS = ["A0", "A1", "A2", "B1", "B2"];

/** The app's paths behind the login: not for search engines. */
const PRIVATE = ["/leerpad", "/dashboard", "/lesprogramma", "/leerpaden", "/bibliotheek", "/feedback", "/flashcards", "/nakijken", "/voorstellen", "/gebruikers", "/abonnement"];

function readEnvFile(file) {
  if (!existsSync(file)) return {};
  return Object.fromEntries(
    readFileSync(file, "utf8")
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith("#") && l.includes("="))
      .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).replace(/^"|"$/g, "")]),
  );
}

const ENV = { ...readEnvFile(".env.local"), ...readEnvFile(".env.production.local"), ...process.env };
const SUPABASE_URL = ENV.VITE_SUPABASE_URL;
const SUPABASE_KEY = ENV.VITE_SUPABASE_ANON_KEY;
const hosted = SUPABASE_URL && SUPABASE_KEY && !SUPABASE_URL.includes("127.0.0.1") && !SUPABASE_URL.includes("localhost");

async function loadTopics() {
  if (process.env.SEO_TOPICS_JSON) return JSON.parse(readFileSync(process.env.SEO_TOPICS_JSON, "utf8"));
  if (!hosted) {
    console.warn("build-seo: no hosted Supabase in the env; skipping the grammar pages.");
    return [];
  }
  try {
    return await rpc("public_topics");
  } catch (e) {
    console.warn(`build-seo: could not load the topics (${e.message}); skipping the grammar pages.`);
    return [];
  }
}

/** The app's published videos ({ id, youtube_id, kind, level, title, title_en, topic_slugs }). */
async function loadVideos() {
  if (process.env.SEO_VIDEOS_JSON) return JSON.parse(readFileSync(process.env.SEO_VIDEOS_JSON, "utf8"));
  if (!hosted) return [];
  try {
    return await rpc("public_videos");
  } catch (e) {
    console.warn(`build-seo: could not load the videos (${e.message}); topic pages without the app's videos.`);
    return [];
  }
}

/** Call a public (anon) function in Supabase. */
async function rpc(name) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, "Content-Type": "application/json" },
    body: "{}",
  });
  if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
  return await res.json();
}

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/** The short explanation as HTML (it is HTML or Markdown), without anything that could run. */
function richHtml(text) {
  const html = /^\s*</.test(text || "") ? text : marked.parse(text || "");
  return html
    .replace(/<\s*(script|style|iframe|object|embed|form)[\s\S]*?<\s*\/\s*\1\s*>/gi, "")
    .replace(/<\s*(script|style|iframe|object|embed|form|input|button)[^>]*>/gi, "")
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(href|src)\s*=\s*("|')\s*javascript:[^"']*\2/gi, '$1="#"');
}

const plain = (html) => String(html || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

const levelOf = (t) => (LEVELS.includes(t.level) ? t.level : "A1");

const CSS = `
:root{--bg:#0f1115;--surface:#1a1d24;--surface-2:#20242c;--border:#2a2f3a;--text:#e6e8ec;--dim:#9aa3b2;--accent:#4f9cf9;--green:#2fd27a;--orange:#f08c3c}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--text);font:16px/1.65 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif}
a{color:var(--accent)}
.wrap{max-width:760px;margin:0 auto;padding:1.25rem 1rem 3rem}
header.site{display:flex;align-items:center;justify-content:space-between;gap:1rem;padding:.25rem 0 1.5rem}
.brand{display:flex;align-items:center;gap:.6rem;color:var(--text);text-decoration:none;font-weight:800;font-size:1.15rem;white-space:nowrap}
.brand img{width:34px;height:34px}
.btn{display:inline-block;padding:.6rem 1rem;border-radius:10px;background:var(--accent);color:#0b0d11;font-weight:700;text-decoration:none}
.btn.ghost{background:transparent;color:var(--text);border:1px solid var(--border)}
nav.menu{display:flex;align-items:center;gap:1rem;flex-wrap:wrap;justify-content:flex-end}
nav.menu a:not(.btn){color:var(--text);text-decoration:none;font-weight:600;font-size:.95rem}
nav.menu a:not(.btn):hover{color:var(--accent)}
.langs{display:inline-flex;border:1px solid var(--border);border-radius:8px;overflow:hidden}
.langs a{padding:.3rem .55rem;font-size:.8rem;font-weight:700;color:var(--dim)!important;text-decoration:none}
.langs a[aria-current]{background:rgba(79,156,249,.15);color:var(--accent)!important}
@media (max-width:700px){header.site{flex-direction:column;align-items:flex-start}nav.menu{justify-content:flex-start;gap:.8rem}}
.hero{padding:1rem 0 .5rem}
.hero .lead{font-size:1.2rem}
.actions{display:flex;gap:.7rem;flex-wrap:wrap;margin:1.2rem 0 1.5rem}
.video{margin:1.5rem 0;border-radius:14px;overflow:hidden;border:1px solid var(--border);aspect-ratio:16/10;background:#0b0d11}
.video video{width:100%;height:100%;display:block;object-fit:cover}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:.8rem;margin:.6rem 0}
.card{padding:1rem;border-radius:12px;background:var(--surface);border:1px solid var(--border)}
.card h3{margin:0 0 .3rem;font-size:1rem}
.card p{margin:0;color:var(--dim);font-size:.95rem}
blockquote{margin:0;padding:1rem 1.1rem;border-radius:12px;background:var(--surface);border:1px solid var(--border)}
blockquote p{margin:0 0 .5rem}
blockquote cite{color:var(--dim);font-style:normal;font-size:.9rem}
.stars{color:#f5b301;letter-spacing:.1em}
.reviews{display:grid;gap:.9rem;margin:1rem 0}
.reviews .who{display:flex;align-items:center;gap:.75rem;margin-bottom:.6rem;line-height:1.3}
.reviews .avatar{width:42px;height:42px;border-radius:50%;display:flex;align-items:center;justify-content:center;color:#0b0d11;font-weight:800;flex:none}
.faq h3{margin-top:1.2rem}
.plans{align-items:start;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr))}
.plan{position:relative}
.plan.featured{border-color:var(--accent);box-shadow:0 10px 30px rgba(0,0,0,.25)}
.plan .price{margin:.5rem 0 0;color:var(--text)}
.plan .price strong{font-size:1.8rem;letter-spacing:-.02em}
.plan .deal{margin:.3rem 0 0;color:#2fd27a;font-weight:600;font-size:.9rem}
.plan ul{list-style:none;padding:0;margin:.9rem 0 0;display:grid;gap:.4rem;font-size:.92rem}
.plan li::before{content:"✓";color:#2fd27a;font-weight:800;margin-right:.45rem}
.plan li.off{color:var(--dim)}
.plan li.off::before{content:"–";color:var(--dim)}
form.contact{display:grid;gap:.9rem;margin:1rem 0}
form.contact label{display:grid;gap:.35rem;font-weight:600;font-size:.95rem}
form.contact input,form.contact select,form.contact textarea{font:inherit;color:var(--text);background:var(--surface);border:1px solid var(--border);border-radius:10px;padding:.65rem .75rem}
form.contact textarea{min-height:8rem;resize:vertical}
form.contact .hp{position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden}
form.contact button{justify-self:start;border:0;cursor:pointer;font:inherit}
.note{color:var(--dim);font-size:.9rem}
.msg{padding:.8rem 1rem;border-radius:10px}
.yt{position:relative;display:block;aspect-ratio:16/9;border-radius:14px;overflow:hidden;border:1px solid var(--border);background:#000}
.yt picture{display:contents}
.yt img,.yt iframe{display:block;width:100%;height:100%;border:0;object-fit:cover}
.yt .play{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:2.6rem;color:#fff;background:rgba(0,0,0,.25);text-shadow:0 4px 20px rgba(0,0,0,.6)}
a.yt:hover .play{background:rgba(0,0,0,.1)}
.yt-meta{color:var(--dim);font-size:.9rem;margin:.6rem 0 0}
ul.shorts{list-style:none;padding:0;margin:0;display:flex;gap:.8rem;overflow-x:auto}
ul.shorts li{flex:none;width:150px}
ul.shorts a{display:block;color:var(--text);text-decoration:none;font-size:.85rem;font-weight:600}
ul.shorts img{display:block;width:150px;height:auto;aspect-ratio:9/16;object-fit:cover;border-radius:12px;border:1px solid var(--border);background:#000;margin-bottom:.35rem}
.chapters{list-style:none;padding:0;margin:.6rem 0 1.2rem;display:grid;gap:.15rem}
.chapters a{display:flex;gap:.8rem;padding:.35rem .5rem;border-radius:8px;text-decoration:none;color:var(--text)}
.chapters a:hover{background:var(--surface)}
.chapters time{color:var(--accent);font-variant-numeric:tabular-nums;min-width:2.6rem}
.msg.ok{background:rgba(47,210,122,.12);border:1px solid rgba(47,210,122,.4)}
.msg.err{background:rgba(240,90,90,.12);border:1px solid rgba(240,90,90,.4)}
nav.crumbs{font-size:.85rem;color:var(--dim);margin-bottom:.5rem}
nav.crumbs a{color:var(--dim)}
h1{font-size:2rem;line-height:1.2;margin:.2rem 0 .6rem;letter-spacing:-.02em}
h2{font-size:1.3rem;margin:2rem 0 .6rem}
h3{font-size:1.05rem;margin:1.4rem 0 .4rem}
.lead{color:var(--dim);font-size:1.1rem;margin:0 0 1.25rem}
.badge{display:inline-block;padding:.1rem .5rem;border-radius:6px;font-size:.8rem;font-weight:700;background:rgba(79,156,249,.15);color:var(--accent);margin-right:.4rem}
.rich div[data-callout]{--c:#4f9cf9;position:relative;margin:.4rem 0 .9rem;padding:1.7rem .95rem .75rem;border-radius:8px;background:color-mix(in srgb,var(--c) 11%,transparent);border:1px solid color-mix(in srgb,var(--c) 35%,transparent)}
.rich div[data-callout]::before{position:absolute;top:.45rem;left:.95rem;font-size:.68rem;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:color-mix(in srgb,var(--c) 80%,var(--text))}
.rich div[data-callout="regel"]::before{content:"Regel"}
html[lang=en] .rich div[data-callout="regel"]::before{content:"Rule"}
html[lang=en] .rich div[data-callout="letop"]::before{content:"Watch out"}
html[lang=en] .rich div[data-callout="voorbeeld"]::before{content:"Example"}
.rich div[data-callout="tip"]{--c:#3fbf7f}.rich div[data-callout="tip"]::before{content:"Tip"}
.rich div[data-callout="letop"]{--c:#f08c3c}.rich div[data-callout="letop"]::before{content:"Let op"}
.rich div[data-callout="voorbeeld"]{--c:#a67cf0}.rich div[data-callout="voorbeeld"]::before{content:"Voorbeeld"}
.rich div[data-callout]>:last-child{margin-bottom:0}
.rich div[data-example]{margin:.3rem 0 .8rem;padding:.45rem .8rem;border-radius:8px;background:var(--surface-2)}
.rich div[data-example]>p{margin:0}.rich div[data-example]>p:first-child{font-weight:600}
.rich div[data-example]>p+p{color:var(--dim);font-style:italic;font-size:.9rem}
.rich div[data-example]>p:nth-child(n+3){margin-top:.3rem;color:#ffa657;font-style:normal;font-weight:700;font-size:.85rem}
.rich div[data-example]>p:nth-child(n+3)::before{content:"↳ "}
.rich [data-role="werkwoord"]{color:#6aaefb}.rich [data-role="deel"]{color:#ffa657}
.rich [data-role="markeer"]{background:#6b5a17;color:#fff4c2;padding:0 .2em;border-radius:3px}
.rich p[data-kicker]{margin:1.3rem 0 0;font-size:.72rem;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--accent)}
.rich p[data-kicker]+h2,.rich p[data-kicker]+h3{margin-top:.1rem}
.rich div[data-formula]{width:fit-content;max-width:100%;margin:.4rem 0 .9rem;padding:.45rem .95rem;border-radius:10px;background:var(--surface-2);font-size:1.35rem;font-weight:800}
.rich div[data-formula]>p{margin:0}
.rich div[data-quiz]{margin:.4rem 0 .9rem;padding:.7rem .95rem;border:1px dashed var(--border);border-radius:10px}
.rich div[data-quiz]>p{margin:0}.rich div[data-quiz]>p:first-child{font-weight:600}
.rich div[data-quiz]>p+p{margin-top:.3rem;color:var(--dim)}.rich div[data-quiz]>p+p::before{content:"→ "}
.rich table{border-collapse:collapse;width:100%;margin:.6rem 0 1rem;font-size:.95rem}
.rich th,.rich td{border:1px solid var(--border);padding:.4rem .6rem;text-align:left}
.cta{margin:2rem 0;padding:1.25rem;border-radius:14px;background:var(--surface);border:1px solid var(--border)}
.cta p{margin:0 0 .9rem}
details.en{margin-top:2rem;padding:.8rem 1rem;border-radius:10px;background:var(--surface);border:1px solid var(--border)}
details.en summary{cursor:pointer;font-weight:700}
ul.topics{list-style:none;padding:0;margin:0;display:grid;gap:.6rem}
ul.topics li a{display:block;padding:.8rem 1rem;border-radius:10px;background:var(--surface);border:1px solid var(--border);color:var(--text);text-decoration:none}
ul.topics li a:hover{border-color:var(--accent)}
ul.topics li strong{display:block}
ul.topics li span{color:var(--dim);font-size:.92rem}
footer.site{margin-top:3rem;padding-top:1.25rem;border-top:1px solid var(--border);color:var(--dim);font-size:.9rem}
footer.site a{color:var(--dim)}
`;

const SUPERPROF = "https://www.super-prof.nl/sessions-combined-with-full-access-online-program-including-agent-practice-conversation-prepare-for-exams.html";
/** Emma's YouTube channel (also in sameAs in index.html). */
const CHANNEL = "https://www.youtube.com/@emmadenie2981";
/** Taal Studio's own channel, with the lesson videos (also in sameAs in index.html). */
const STUDIO_CHANNEL = "https://www.youtube.com/@mijntaalstudio";
const EMMA = `${SITE}/#emma`;

/**
 * Emma's videos, one per language, each with its own watch page (Google only
 * shows a video in its video results from a page where the video is the main
 * content). Dates and durations are YouTube's own; the names and descriptions
 * are the site's, so each video has a unique one.
 */
const VIDEOS = {
  nl: {
    id: "RPqN1txdEV4",
    path: "/video/maak-kennis-met-emma/",
    name: "Maak kennis met Emma, docent Nederlands in Rotterdam",
    description: "Hoi, ik ben Emma en ik geef les aan wie snel Nederlands wil leren. In deze video vertel ik wie ik ben en hoe ik les geef: Nederlandse les en bijles NT2, online en in Rotterdam.",
    uploadDate: "2025-01-14T06:04:57-08:00",
    seconds: 152,
  },
  en: {
    id: "MQ0Imarwjyw",
    path: "/en/video/meet-emma/",
    name: "Meet Emma, Dutch tutor in Rotterdam",
    description: "Hi, I am Emma and I tutor those who want to learn Dutch quickly. In this video I tell you who I am and how I teach: Dutch lessons and NT2 tutoring, online and in Rotterdam.",
    uploadDate: "2025-01-06T06:09:05-08:00",
    seconds: 179,
  },
};

/**
 * Taal Studio's lesson videos on its own channel, per grammar topic (slug) and
 * language. Each gets a watch page (/video/<slug>/, /en/video/<slug>/) and is
 * embedded on the topic's grammar page. A new video is one entry here: the id,
 * a name and description of its own (unique per video), YouTube's upload date
 * and length, and the chapters as they are in the YouTube description.
 */
const LESSON_VIDEOS = {
  "werkwoorden-vervoegen": {
    en: {
      id: "MMWpaC7vw_4",
      name: "Dutch verbs in the present tense: regular verbs (A1)",
      description: "Dutch regular verbs in the present tense (A1), in 4 steps: the stem, the ending, a stem ending in -t, and jij after the verb. Then a quiz with 8 questions.",
      uploadDate: "2026-11-20T06:23:56-08:00",
      seconds: 236,
      chapters: ["0:00 Intro", "0:24 The stem", "1:12 The ending", "1:39 Stem ending in -t", "1:54 Jij after the verb", "2:17 Summary", "2:29 Quiz"],
    },
  },
  "huis-en-thuis": {
    en: {
      id: "gfF97z6taMw",
      name: "Huis or thuis? Dutch has two words for home (A1)",
      description: "Dutch has two words for home: huis (the building), thuis (at home) and naar huis (going home). A Dutch house tour, when Dutch needs naar, a trick to choose, and a quiz.",
      uploadDate: "2026-12-13T10:58:30-08:00",
      seconds: 136,
      chapters: ["0:00 A Dutch house tour", "0:38 huis = a house", "0:48 thuis = at home", "0:56 naar huis = going home", "1:06 Watch out: naar", "1:23 The trick", "1:33 Good to know", "1:47 Quiz"],
    },
  },
  "scheidbare-werkwoorden": {
    en: {
      id: "pLESqV-gUz0",
      name: "Dutch separable verbs (scheidbare werkwoorden): ik bel je op (A2)",
      description: "Dutch separable verbs (scheidbare werkwoorden, A2): two parts, one meaning. Where the first part goes in a main clause, when the parts stay together, and which verbs look alike. With 7 everyday verbs and a quiz with 6 questions.",
      uploadDate: "2026-11-23T10:36:03-08:00",
      seconds: 147,
      chapters: ["0:00 Intro and the rule", "0:17 Seven verbs", "0:59 When they stay together", "1:14 Watch out: same base verb", "1:28 Quiz"],
    },
  },
};
for (const [slug, langs] of Object.entries(LESSON_VIDEOS)) {
  for (const [lang, v] of Object.entries(langs)) {
    v.slug = slug;
    v.path ??= `${lang === "en" ? "/en" : ""}/video/${slug}/`;
    v.chapters = (v.chapters || []).map((c) => {
      const [, time, name] = c.match(/^(\d+(?::\d+)+)\s+(.+)$/);
      return { start: time.split(":").reduce((s, n) => s * 60 + Number(n), 0), time, name };
    });
  }
}

const watchUrl = (v) => `https://www.youtube.com/watch?v=${v.id}`;
const embedUrl = (v) => `https://www.youtube.com/embed/${v.id}`;
const thumb = (v, q = "maxresdefault") => `https://i.ytimg.com/vi/${v.id}/${q}.jpg`;
const isoDuration = (s) => `PT${Math.floor(s / 60)}M${s % 60}S`;
const ORG = { "@type": "EducationalOrganization", "@id": `${SITE}/#org`, name: "Taal Studio", url: `${SITE}/`, logo: { "@type": "ImageObject", url: `${SITE}/logo-icon-180.png` }, sameAs: [STUDIO_CHANNEL] };

function videoObject(v, lang) {
  return {
    "@context": "https://schema.org",
    "@type": "VideoObject",
    "@id": `${SITE}${v.path}#video`,
    name: v.name,
    description: v.description,
    thumbnailUrl: [thumb(v), thumb(v, "hqdefault")],
    uploadDate: v.uploadDate,
    duration: isoDuration(v.seconds),
    embedUrl: embedUrl(v),
    url: SITE + v.path,
    inLanguage: lang,
    isFamilyFriendly: true,
    creator: { "@type": "Person", "@id": EMMA, name: "Emma de Nie", url: SITE + PATHS.nl.lessons, sameAs: [CHANNEL] },
    publisher: ORG,
    sameAs: [watchUrl(v)],
    // Key moments: each chapter links to the watch page at its start (?t=).
    ...(v.chapters?.length
      ? { hasPart: v.chapters.map((c, i, all) => ({ "@type": "Clip", name: c.name, startOffset: c.start, endOffset: all[i + 1]?.start ?? v.seconds, url: `${SITE}${v.path}?t=${c.start}` })) }
      : {}),
  };
}

/** Paths per language. */
const PATHS = {
  nl: { lessons: "/nederlandse-les/", reviews: "/reviews/", grammar: "/grammatica/" },
  en: { lessons: "/en/dutch-lessons/", reviews: "/en/reviews/", grammar: "/en/grammar/" },
};
const other = (lang) => (lang === "nl" ? "en" : "nl");

/** Everything the pages say, per language. */
const T = {
  nl: {
    locale: "nl_NL",
    menuLessons: "Lessen &amp; contact",
    menuPlans: "Abonnementen",
    plansAnchor: "abonnementen",
    menuReviews: "Reviews",
    login: "Inloggen",
    footer: "Nederlands taalplatform en taalapp · Online Nederlandse les en bijles NT2, van A0 tot B2, in Rotterdam en online",
    switchTo: "Switch to English",
    superprof: "Vind me op Superprof",
    // lessons
    lessonsTitle: "Nederlandse les en bijles NT2, online en in Rotterdam: lessen en contact | Taal Studio",
    lessonsDescription: "Persoonlijke Nederlandse les en bijles NT2, online of in Rotterdam, met het Taal Studio-taalplatform: eigen leerpad, uitleg en oefeningen van A0 tot B2. Proefles mogelijk, 2e les gratis.",
    h1: "Nederlandse les en bijles NT2, online en in Rotterdam",
    lead: "Taal Studio is een Nederlands taalplatform met persoonlijke lessen. Je krijgt een eigen leerpad, heldere uitleg en oefeningen op jouw niveau, van A0 tot B2. Boek een proefles, dan krijg je de 2e les gratis.",
    signup: "Maak gratis een account aan",
    contactH2: "Plan een proefles of stel je vraag",
    contactIntro: "Stuur een bericht, dan hoor je snel van me. Boek je een proefles, dan krijg je de 2e les gratis.",
    meetH2: "Maak alvast kennis",
    meetText: `In <a href="${VIDEOS.nl.path}">mijn video</a> vertel ik wie ik ben en hoe ik les geef. Meer op <a href="${CHANNEL}" rel="noopener" target="_blank">mijn YouTube-kanaal</a>.`,
    play: "Speel de video af",
    youtube: "YouTube",
    videoTitle: (v) => `${v.name} (video) | Taal Studio`,
    videoCrumb: "Video",
    videoMeta: (v) => `Video · ${Math.floor(v.seconds / 60)}:${String(v.seconds % 60).padStart(2, "0")} min · in het Nederlands`,
    videoLinks: (v) => `<a href="${watchUrl(v)}" rel="noopener" target="_blank">Bekijk op YouTube</a> · <a href="${CHANNEL}" rel="noopener" target="_blank">Mijn YouTube-kanaal</a>`,
    videoCta: "<strong>Zin om met me te beginnen?</strong> Plan een proefles, dan kijken we samen naar je niveau en je doel. De 2e les is gratis.",
    // lesson videos
    lessonVideoLinks: (v) => `<a href="${watchUrl(v)}" rel="noopener" target="_blank">Bekijk op YouTube</a> · <a href="${STUDIO_CHANNEL}" rel="noopener" target="_blank">Taal Studio op YouTube</a>`,
    chaptersH2: "Hoofdstukken",
    readTopic: (title, href) => `De uitleg om na te lezen: <a href="${href}">${esc(title)}</a>.`,
    topicVideoH2: "Uitleg in een video",
    topicShortsH2: "Korte video's",
    topicVideoMeta: (v) => `Video · ${Math.floor(v.seconds / 60)}:${String(v.seconds % 60).padStart(2, "0")} min · <a href="${v.path}">Met hoofdstukken</a> · <a href="${STUDIO_CHANNEL}" rel="noopener" target="_blank">Meer lesvideo's op YouTube</a>`,
    howH2: "Zo werkt Taal Studio",
    how: [
      ["Je eigen leerpad", "Je docent zet de lessen die bij jou passen op je bord: wat je nu doet, je huiswerk en wat je al beheerst."],
      ["Heldere uitleg", "Bij elke les een korte uitleg, met één klik uitgebreid, plus de werkwoorden en woordenlijsten die erbij horen."],
      ["Direct oefenen", "Invullen in hele zinnen, werkwoorden vervoegen en flashcards per niveau, met directe feedback."],
      ["Persoonlijke les", "1-op-1 Nederlandse les of bijles, online of in Rotterdam, afgestemd op jouw doel."],
    ],
    whoH2: "Voor wie?",
    who: [
      "Iedereen die <strong>Nederlands als tweede taal (NT2)</strong> leert, van beginner (A0) tot B2.",
      "Voorbereiding op het <strong>inburgeringsexamen</strong> of het <strong>Staatsexamen NT2</strong>.",
      "Expats en professionals die snel en gestructureerd Nederlands willen leren.",
      "Wie naast een cursus <strong>bijles Nederlands</strong> zoekt om gericht te oefenen.",
    ],
    saysH2: "Wat leerlingen zeggen",
    rating: (n) => `5,0 uit ${n} reviews`,
    allReviews: "Lees alle reviews",
    faqH2: "Veelgestelde vragen",
    faq: [
      ["Kan ik een proefles doen?", "Ja. In de proefles maken we kennis en kijken we samen waar je staat en wat je wilt bereiken. Ga je daarna verder, dan krijg je de 2e les gratis."],
      ["Kan ik online Nederlandse les krijgen?", "Ja. Lessen zijn online of op locatie in Rotterdam. Tussen de lessen door oefen je in de Taal Studio-app."],
      ["Voor welke niveaus is Taal Studio?", "Van A0 (beginner) tot B2. Je leerpad past zich aan je niveau aan: je begint waar je staat."],
      ["Helpt Taal Studio bij de inburgering en het Staatsexamen NT2?", "Ja. Je oefent gericht met de onderwerpen die je voor het inburgeringsexamen of het Staatsexamen NT2 nodig hebt, en je docent stemt je leerpad daarop af."],
      ["Wat is het verschil met een gewone taalapp?", "In Taal Studio werk je met een eigen leerpad dat je docent voor je samenstelt, met uitleg, oefeningen en flashcards per onderwerp. Je combineert persoonlijke (bij)les met zelf oefenen."],
    ],
    ctaText: "<strong>Zin om te beginnen?</strong> Plan een proefles, dan kijken we samen naar je niveau en je doel. De 2e les is gratis.",
    ctaButton: "Neem contact op",
    serviceName: "Nederlandse les en bijles NT2",
    serviceDescription: "Persoonlijke Nederlandse les en bijles NT2, online en in Rotterdam, met een eigen leerpad, uitleg en oefeningen in de Taal Studio-app. Van A0 tot B2.",
    offer: "Proefles; de 2e les is gratis",
    // form
    form: {
      name: "Naam", email: "E-mailadres", level: "Je niveau", choose: "Kies…", dontKnow: "Weet ik niet", message: "Bericht",
      placeholder: "Bijvoorbeeld: ik wil een proefles, ik bereid me voor op het inburgeringsexamen.",
      send: "Versturen", sending: "Versturen…", missing: "Vul je naam, e-mailadres en bericht in.",
      sent: "Dank je wel! Je bericht is verstuurd. Je hoort snel van me.", failed: "Versturen lukte niet.",
      privacy: "Je gegevens gebruik ik alleen om je bericht te beantwoorden.",
    },
    // reviews
    reviewsTitle: "Reviews van leerlingen: Nederlandse les en bijles NT2 | Taal Studio",
    reviewsDescription: (n) => `5,0 uit ${n} reviews. Leerlingen over de Nederlandse lessen en bijles NT2 bij Taal Studio: geduldig, gestructureerd en persoonlijk.`,
    reviewsH1: "Reviews van leerlingen",
    reviewsLead: (n) => `5,0 uit ${n} reviews. Wat leerlingen zeggen over de Nederlandse lessen en bijles bij Taal Studio, in hun eigen woorden.`,
    student: "Leerling",
    reviewsCta: "<strong>Zelf ervaren?</strong> Boek een proefles: de 2e les krijg je gratis.",
    reviewsCtaButton: "Plan een proefles",
    // grammar
    grammar: "Grammatica",
    grammarIndexTitle: "Nederlandse grammatica uitgelegd (A0–B2) | Taal Studio",
    grammarIndexDescription: (n) => `Heldere uitleg van ${n} onderwerpen Nederlandse grammatica, per niveau van A0 tot B2. Voor NT2, inburgering en het Staatsexamen.`,
    grammarH1: "Nederlandse grammatica uitgelegd, van A0 tot B2",
    grammarLead: (n) => `Korte, heldere uitleg van ${n} onderwerpen uit de Nederlandse grammatica, spelling en uitspraak. Voor iedereen die Nederlands leert als tweede taal (NT2), voor de inburgering of het Staatsexamen NT2.`,
    level: "Niveau",
    grammarCta: "<strong>Oefenen op jouw niveau?</strong> In Taal Studio krijg je een eigen leerpad, de volledige uitleg en oefeningen met directe feedback.",
    toApp: "Naar Taal Studio",
    topicTitle: (t, lv) => `${t} – uitleg Nederlandse grammatica (${lv}) | Taal Studio`,
    topicCta: "<strong>Lees de volledige uitleg, gratis.</strong> Met een gratis account lees je in Taal Studio de hele uitleg van elk onderwerp. Wil je het echt onder de knie krijgen? Dan oefen je met invullen, vervoegen en flashcards op jouw niveau.",
    topicButton: "Lees verder met een gratis account",
    otherVersion: "In English",
    more: (lv) => `Meer grammatica op niveau ${lv}`,
    resourceType: "Grammatica-uitleg",
  },
  en: {
    locale: "en_GB",
    menuLessons: "Lessons &amp; contact",
    menuPlans: "Plans",
    plansAnchor: "plans",
    menuReviews: "Reviews",
    login: "Log in",
    footer: "Dutch language platform and app · Online Dutch lessons and NT2 tutoring, A0 to B2, in Rotterdam and online",
    switchTo: "Naar het Nederlands",
    superprof: "Find me on Superprof",
    lessonsTitle: "Dutch lessons and NT2 tutoring, online and in Rotterdam: lessons and contact | Taal Studio",
    lessonsDescription: "Personal Dutch lessons and NT2 tutoring, online or in Rotterdam, with the Taal Studio language platform: your own learning path, explanations and exercises from A0 to B2. Book a trial lesson, the 2nd lesson is free.",
    h1: "Dutch lessons and NT2 tutoring, online and in Rotterdam",
    lead: "Taal Studio is a Dutch language platform with personal lessons. You get your own learning path, clear explanations and exercises at your level, from A0 to B2. Book a trial lesson and your 2nd lesson is free.",
    signup: "Create a free account",
    contactH2: "Book a trial lesson or ask a question",
    contactIntro: "Send me a message and you will hear from me soon. Book a trial lesson and your 2nd lesson is free.",
    meetH2: "Get to know me",
    meetText: `In <a href="${VIDEOS.en.path}">my video</a> I tell you who I am and how I teach. More on <a href="${CHANNEL}" rel="noopener" target="_blank">my YouTube channel</a>.`,
    play: "Play the video",
    youtube: "YouTube",
    videoTitle: (v) => `${v.name} (video) | Taal Studio`,
    videoCrumb: "Video",
    videoMeta: (v) => `Video · ${Math.floor(v.seconds / 60)}:${String(v.seconds % 60).padStart(2, "0")} min · in English`,
    videoLinks: (v) => `<a href="${watchUrl(v)}" rel="noopener" target="_blank">Watch on YouTube</a> · <a href="${CHANNEL}" rel="noopener" target="_blank">My YouTube channel</a>`,
    videoCta: "<strong>Want to start with me?</strong> Book a trial lesson and we will look at your level and your goal together. Your 2nd lesson is free.",
    // lesson videos
    lessonVideoLinks: (v) => `<a href="${watchUrl(v)}" rel="noopener" target="_blank">Watch on YouTube</a> · <a href="${STUDIO_CHANNEL}" rel="noopener" target="_blank">Taal Studio on YouTube</a>`,
    chaptersH2: "Chapters",
    readTopic: (title, href) => `The written explanation: <a href="${href}">${esc(title)}</a>.`,
    topicVideoH2: "Video explanation",
    topicShortsH2: "Short videos",
    topicVideoMeta: (v) => `Video · ${Math.floor(v.seconds / 60)}:${String(v.seconds % 60).padStart(2, "0")} min · <a href="${v.path}">With chapters</a> · <a href="${STUDIO_CHANNEL}" rel="noopener" target="_blank">More lesson videos on YouTube</a>`,
    howH2: "How Taal Studio works",
    how: [
      ["Your own learning path", "Your teacher puts the lessons that suit you on your board: what you are working on, your homework and what you already master."],
      ["Clear explanations", "A short explanation with every lesson, the full version one click away, plus the verbs and word lists that go with it."],
      ["Practise right away", "Fill in the gaps in whole sentences, conjugate verbs and use flashcards by level, with instant feedback."],
      ["Personal lessons", "1-to-1 Dutch lessons or tutoring, online or in Rotterdam, tailored to your goal."],
    ],
    whoH2: "Who is it for?",
    who: [
      "Anyone learning <strong>Dutch as a second language (NT2)</strong>, from beginner (A0) to B2.",
      "Preparing for the <strong>civic integration exam (inburgering)</strong> or the <strong>Staatsexamen NT2</strong>.",
      "Expats and professionals who want to learn Dutch quickly and in a structured way.",
      "Anyone looking for <strong>Dutch tutoring</strong> alongside a course, to practise what they need.",
    ],
    saysH2: "What students say",
    rating: (n) => `5.0 from ${n} reviews`,
    allReviews: "Read all reviews",
    faqH2: "Frequently asked questions",
    faq: [
      ["Can I book a trial lesson?", "Yes. In the trial lesson we get to know each other and look at where you are and what you want to achieve. If you continue, your 2nd lesson is free."],
      ["Can I take Dutch lessons online?", "Yes. Lessons are online or in person in Rotterdam. Between lessons you practise in the Taal Studio app."],
      ["Which levels is Taal Studio for?", "From A0 (beginner) to B2. Your learning path matches your level: you start where you are."],
      ["Does Taal Studio help with the inburgering exam and the Staatsexamen NT2?", "Yes. You practise the topics you need for the civic integration exam or the Staatsexamen NT2, and your teacher builds your learning path around it."],
      ["How is this different from a regular language app?", "In Taal Studio you work with a learning path your teacher puts together for you, with explanations, exercises and flashcards per topic. You combine personal lessons or tutoring with practising on your own."],
    ],
    ctaText: "<strong>Ready to start?</strong> Book a trial lesson and we will look at your level and your goal together. Your 2nd lesson is free.",
    ctaButton: "Get in touch",
    serviceName: "Dutch lessons and NT2 tutoring",
    serviceDescription: "Personal Dutch lessons and NT2 tutoring, online and in Rotterdam, with your own learning path, explanations and exercises in the Taal Studio app. From A0 to B2.",
    offer: "Trial lesson; the 2nd lesson is free",
    form: {
      name: "Name", email: "E-mail address", level: "Your level", choose: "Choose…", dontKnow: "I don't know", message: "Message",
      placeholder: "For example: I would like a trial lesson, I am preparing for the inburgering exam.",
      send: "Send", sending: "Sending…", missing: "Please fill in your name, e-mail address and message.",
      sent: "Thank you! Your message has been sent. You will hear from me soon.", failed: "Sending failed.",
      privacy: "I only use your details to answer your message.",
    },
    reviewsTitle: "Student reviews: Dutch lessons and NT2 tutoring | Taal Studio",
    reviewsDescription: (n) => `5.0 from ${n} reviews. Students on the Dutch lessons and NT2 tutoring at Taal Studio: patient, structured and personal.`,
    reviewsH1: "Student reviews",
    reviewsLead: (n) => `5.0 from ${n} reviews. What students say about the Dutch lessons and tutoring at Taal Studio, in their own words.`,
    student: "Student",
    reviewsCta: "<strong>Want to try it yourself?</strong> Book a trial lesson: your 2nd lesson is free.",
    reviewsCtaButton: "Book a trial lesson",
    grammar: "Grammar",
    grammarIndexTitle: "Dutch grammar explained (A0–B2) | Taal Studio",
    grammarIndexDescription: (n) => `Clear explanations of ${n} Dutch grammar topics, by level from A0 to B2. For NT2 learners, the inburgering exam and the Staatsexamen.`,
    grammarH1: "Dutch grammar explained, from A0 to B2",
    grammarLead: (n) => `Short, clear explanations of ${n} topics in Dutch grammar, spelling and pronunciation. For anyone learning Dutch as a second language (NT2), for the inburgering exam or the Staatsexamen NT2.`,
    level: "Level",
    grammarCta: "<strong>Practise at your level?</strong> In Taal Studio you get your own learning path, the full explanations and exercises with instant feedback.",
    toApp: "Go to Taal Studio",
    topicTitle: (t, lv) => `${t} – Dutch grammar explained (${lv}) | Taal Studio`,
    topicCta: "<strong>Read the full explanation, free.</strong> With a free account you read the whole explanation of every topic in Taal Studio. Want to really master it? Then practise with fill-in exercises, conjugation and flashcards at your level.",
    topicButton: "Read on with a free account",
    otherVersion: "In het Nederlands",
    more: (lv) => `More grammar at level ${lv}`,
    resourceType: "Grammar explanation",
  },
};

const LANG_SCRIPT = `<script>document.querySelectorAll("[data-lang]").forEach(function(a){a.addEventListener("click",function(){try{localStorage.setItem("nts-lang",a.dataset.lang)}catch(e){}})})</script>`;

function page({ lang, title, description, path: here, alt, body, jsonLd, og = {} }) {
  const L = T[lang];
  const canonical = SITE + here;
  const alternates = alt
    ? `<link rel="alternate" hreflang="${lang}" href="${canonical}" />
<link rel="alternate" hreflang="${other(lang)}" href="${SITE + alt}" />
<link rel="alternate" hreflang="x-default" href="${SITE + (lang === "nl" ? here : alt)}" />`
    : "";
  const switcher = `<span class="langs" role="group" aria-label="Taal / Language">${["nl", "en"]
    .map((l) => (l === lang ? `<a aria-current="true" href="${here}" data-lang="${l}">${l.toUpperCase()}</a>` : `<a href="${alt || PATHS[l].lessons}" hreflang="${l}" lang="${l}" data-lang="${l}" title="${T[lang].switchTo}">${l.toUpperCase()}</a>`))
    .join("")}</span>`;
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}" />
<link rel="canonical" href="${canonical}" />
${alternates}
<link rel="icon" type="image/svg+xml" href="/logo-icon.svg?v=4" />
<link rel="apple-touch-icon" href="/logo-icon-180.png?v=4" />
<meta name="theme-color" content="#0f1115" />
<meta property="og:type" content="${og.type || "website"}" />
<meta property="og:site_name" content="Taal Studio" />
<meta property="og:locale" content="${L.locale}" />
<meta property="og:url" content="${canonical}" />
<meta property="og:title" content="${esc(title)}" />
<meta property="og:description" content="${esc(description)}" />
<meta property="og:image" content="${og.image || `${SITE}/og-image.jpg?v=2`}" />
<meta property="og:image:width" content="${og.image ? 1280 : 1200}" />
<meta property="og:image:height" content="${og.image ? 720 : 630}" />
<meta name="twitter:card" content="summary_large_image" />
<style>${CSS}</style>
${jsonLd.map((j) => `<script type="application/ld+json">${JSON.stringify(j).replace(/</g, "\\u003c")}</script>`).join("\n")}
</head>
<body>
<div class="wrap">
<header class="site">
  <a class="brand" href="/"><img src="/logo-icon.svg?v=4" alt="" width="34" height="34" />Taal Studio</a>
  <nav class="menu"><a href="${PATHS[lang].lessons}">${L.menuLessons}</a><a href="${PATHS[lang].lessons}#${L.plansAnchor}">${L.menuPlans}</a><a href="${PATHS[lang].reviews}">${L.menuReviews}</a>${switcher}<a class="btn ghost" href="/">${L.login}</a></nav>
</header>
${body}
<footer class="site">
  <p><a href="/">Taal Studio</a> · ${L.footer} · <a href="${PATHS[lang].lessons}">${L.menuLessons}</a> · <a href="${PATHS[lang].lessons}#${L.plansAnchor}">${L.menuPlans}</a> · <a href="${PATHS[lang].reviews}">${L.menuReviews}</a> · <a href="${SUPERPROF}" rel="noopener" target="_blank">${L.superprof}</a> · <a href="${STUDIO_CHANNEL}" rel="noopener" target="_blank">YouTube</a></p>
</footer>
</div>
${LANG_SCRIPT}
</body>
</html>
`;
}

const breadcrumbs = (items) => ({
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: items.map(([name, item], i) => ({ "@type": "ListItem", position: i + 1, name, item })),
});

/** A topic in a language: its texts, or null when that language is missing. */
function inLang(t, lang) {
  if (lang === "nl") return { title: t.title, summary: t.summary, short: t.short, otherTitle: t.title_en, otherSummary: t.summary_en, otherShort: t.short_en };
  if (!t.title_en || !t.short_en) return null;
  return { title: t.title_en, summary: t.summary_en, short: t.short_en, otherTitle: t.title, otherSummary: t.summary, otherShort: t.short };
}

/** The app's videos of a topic: its lesson video(s) and its Shorts and teasers. */
function topicVideos(slug, videos) {
  const mine = videos.filter((v) => /^[\w-]{11}$/.test(v.youtube_id || "") && (v.topic_slugs || []).includes(slug));
  return { lessons: mine.filter((v) => v.kind === "lesson"), shorts: mine.filter((v) => v.kind !== "lesson") };
}

/** A lesson video from the app without a LESSON_VIDEOS entry: embedded, with YouTube as its page. */
const appVideo = (v, lang) => ({ id: v.youtube_id, name: (lang === "en" && v.title_en) || v.title, path: `https://www.youtube.com/watch?v=${v.youtube_id}` });

/** The Shorts of a topic: thumbnails that open them on YouTube. */
function shortsList(shorts, lang) {
  return `<ul class="shorts">${shorts
    .map((v) => {
      const name = (lang === "en" && v.title_en) || v.title;
      return `<li><a href="https://www.youtube.com/shorts/${v.youtube_id}" rel="noopener" target="_blank"><img src="https://i.ytimg.com/vi/${v.youtube_id}/hqdefault.jpg" alt="" width="180" height="320" loading="lazy" /><span>${esc(name)}</span></a></li>`;
    })
    .join("")}</ul>`;
}

function topicPage(t, all, lang, videos = []) {
  const L = T[lang];
  const c = inLang(t, lang);
  const level = levelOf(t);
  const here = `${PATHS[lang].grammar}${t.slug}/`;
  const alt = inLang(t, other(lang)) ? `${PATHS[other(lang)].grammar}${t.slug}/` : null;
  const description = (c.summary || plain(c.short)).slice(0, 155);
  const related = all.filter((o) => o.slug !== t.slug && levelOf(o) === level && inLang(o, lang)).slice(0, 6);
  // The lesson video for users; its VideoObject is on its own watch page. Without
  // one in LESSON_VIDEOS: the first lesson video the app has for this topic.
  const fromApp = topicVideos(t.slug, videos);
  const video = LESSON_VIDEOS[t.slug]?.[lang];
  const plainVideo = !video && fromApp.lessons[0] ? appVideo(fromApp.lessons[0], lang) : null;
  const body = `
<nav class="crumbs"><a href="/">Taal Studio</a> › <a href="${PATHS[lang].grammar}">${L.grammar}</a> › ${esc(c.title)}</nav>
<article>
  <h1>${esc(c.title)}</h1>
  <p><span class="badge">${level}</span>${c.otherTitle ? `<span lang="${other(lang)}" style="color:var(--dim)">${esc(c.otherTitle)}</span>` : ""}</p>
  ${c.summary ? `<p class="lead">${esc(c.summary)}</p>` : ""}
  <div class="rich">${richHtml(c.short)}</div>
  ${video ? `<h2>${L.topicVideoH2}</h2>\n${liteEmbed(video, lang)}\n<p class="yt-meta">${L.topicVideoMeta(video)}</p>` : ""}
  ${plainVideo ? `<h2>${L.topicVideoH2}</h2>\n${liteEmbed(plainVideo, lang)}\n<p class="yt-meta">${L.lessonVideoLinks(plainVideo)}</p>` : ""}
  ${fromApp.shorts.length ? `<h2>${L.topicShortsH2}</h2>\n${shortsList(fromApp.shorts, lang)}` : ""}
  <div class="cta">
    <p>${L.topicCta}</p>
    <a class="btn" href="/bibliotheek/grammatica/${encodeURIComponent(t.slug)}">${L.topicButton}</a>
  </div>
  ${
    c.otherShort
      ? `<details class="en" lang="${other(lang)}"><summary>${L.otherVersion}: ${esc(c.otherTitle || c.title)}</summary>${c.otherSummary ? `<p>${esc(c.otherSummary)}</p>` : ""}<div class="rich">${richHtml(c.otherShort)}</div></details>`
      : ""
  }
</article>
${related.length ? `<h2>${L.more(level)}</h2><ul class="topics">${related.map((o) => `<li><a href="${PATHS[lang].grammar}${o.slug}/"><strong>${esc(inLang(o, lang).title)}</strong><span>${esc(inLang(o, lang).summary || "")}</span></a></li>`).join("")}</ul>` : ""}
`;
  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "LearningResource",
      name: c.title,
      headline: c.title,
      description,
      url: SITE + here,
      inLanguage: lang,
      educationalLevel: level,
      learningResourceType: L.resourceType,
      teaches: t.title,
      isAccessibleForFree: true,
      dateModified: t.updated_at,
      isPartOf: { "@type": "WebSite", name: "Taal Studio", url: `${SITE}/` },
      provider: { "@type": "EducationalOrganization", name: "Taal Studio", url: `${SITE}/` },
    },
    breadcrumbs([["Taal Studio", `${SITE}/`], [L.grammar, SITE + PATHS[lang].grammar], [c.title, SITE + here]]),
  ];
  return page({ lang, title: L.topicTitle(c.title, level), description, path: here, alt, body, jsonLd });
}

function indexPage(all, lang) {
  const L = T[lang];
  const list = all.filter((t) => inLang(t, lang));
  const byLevel = LEVELS.map((lv) => [lv, list.filter((t) => levelOf(t) === lv)]).filter(([, ts]) => ts.length);
  const here = PATHS[lang].grammar;
  const body = `
<nav class="crumbs"><a href="/">Taal Studio</a> › ${L.grammar}</nav>
<h1>${L.grammarH1}</h1>
<p class="lead">${L.grammarLead(list.length)}</p>
${byLevel.map(([lv, ts]) => `<h2>${L.level} ${lv}</h2><ul class="topics">${ts.map((t) => `<li><a href="${here}${t.slug}/"><strong>${esc(inLang(t, lang).title)}</strong><span>${esc(inLang(t, lang).summary || "")}</span></a></li>`).join("")}</ul>`).join("\n")}
<div class="cta">
  <p>${L.grammarCta}</p>
  <a class="btn" href="/">${L.toApp}</a>
</div>
`;
  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: L.grammarH1,
      url: SITE + here,
      inLanguage: lang,
      hasPart: list.map((t) => ({ "@type": "LearningResource", name: inLang(t, lang).title, url: `${SITE}${here}${t.slug}/`, educationalLevel: levelOf(t) })),
    },
    breadcrumbs([["Taal Studio", `${SITE}/`], [L.grammar, SITE + here]]),
  ];
  return page({ lang, title: L.grammarIndexTitle, description: L.grammarIndexDescription(list.length), path: here, alt: PATHS[other(lang)].grammar, body, jsonLd });
}

/** All students' recommendations, word for word, in their own language, first names only. */
const ALL_REVIEWS = [
  { name: "Bence", lang: "en", text: "Perfect! Emma offers fun and personalized lessons. She’s attentive to my needs and improves her methods using my feedback." },
  { name: "Ana Catalina", lang: "en", text: "Together with Emma I was able to take my dutch from A0 to A2 in one month as preparation for my Inburgeringsexamen. She’s an amazing teacher, very structured, patient and kind. Great in both online and in-person lessons. She has many kinds of interactive materials for learning which makes it very easy to follow and don’t get overwhelmed with a new language." },
  { name: null, lang: "nl", text: "Ik heb veel van Emma geleerd. Mijn gesprek vaardigheden zijn enorm verbeterd." },
  { name: "Mason", lang: "en", text: "With Emma’s help, I have been able to quickly progress my Dutch learning and begin passing my NT2 exams. We throughly covered all the necessary grammer topics at my own pace, slowing down when I needed more time. She is able to give good explanations of these topics. Emma provides good feedback on which areas need improvement. I definitely recommend Emma for your Dutch lessons!" },
  { name: "Isaac", lang: "en", text: "Emma has a very patient and structured teaching style. She takes time to understand your level, explains concepts in simple terms, and uses practical examples that make the lessons easy to follow. I especially appreciated how she adapted her approach to fit my pace and made sure I was confident before moving on." },
  { name: "Lara", lang: "nl", text: "Met Emma wandel ik altijd in het park. Over het afgelopen jaar heeft zij mij enorm geholpen met Nederlands praten. Inmiddels geniet ik van onze Nederlandse gesprekken en verheug ik me buiten het park steeds meer Nederlands te praten. Met Emma is het altijd gezellig en ze is super geduldig." },
  { name: "Marija", lang: "en", text: "With Emma learning Dutch is a lot of fun. She is very patient and explains concepts in an easy manner. From time to time she sends me fun songs and video’s that help out with the homework I have. On whatsapp she also sends me voice fragments of things I am having difficulty pronouncing. Her approach is just great and her online board is very clear and gives a great overview." },
];

function reviewsPage(lang) {
  const L = T[lang];
  const here = PATHS[lang].reviews;
  const colours = ["#4f9cf9", "#2fd27a", "#f08c3c"];
  const body = `
<nav class="crumbs"><a href="/">Taal Studio</a> › Reviews</nav>
<h1>${L.reviewsH1}</h1>
<p class="lead"><span class="stars">★★★★★</span> ${L.reviewsLead(ALL_REVIEWS.length)}</p>
<p><a href="${SUPERPROF}" rel="noopener" target="_blank">${L.superprof}</a></p>
<div class="reviews">
${ALL_REVIEWS.map((r, i) => {
    const name = r.name ?? L.student;
    return `  <blockquote lang="${r.lang}">
    <div class="who"><span class="avatar" style="background:${colours[i % 3]}">${esc(name[0])}</span><span><strong>${esc(name)}</strong><br /><span class="stars">★★★★★</span></span></div>
    <p>${esc(r.text)}</p>
  </blockquote>`;
  }).join("\n")}
</div>
<div class="cta">
  <p>${L.reviewsCta}</p>
  <a class="btn" href="${PATHS[lang].lessons}#contact">${L.reviewsCtaButton}</a>
</div>
`;
  return page({
    lang,
    title: L.reviewsTitle,
    description: L.reviewsDescription(ALL_REVIEWS.length),
    path: here,
    alt: PATHS[other(lang)].reviews,
    body,
    jsonLd: [breadcrumbs([["Taal Studio", `${SITE}/`], ["Reviews", SITE + here]])],
  });
}

/** The plans of the app, from the same list as the app's Mijn abonnement page. */
function plansSection(lang) {
  const P = PLAN_TEXT[lang];
  const card = (o) => `  <div class="card plan${o.featured ? " featured" : ""}">
    <h3>Taal Studio ${esc(P.name[o.id])}</h3>
    <p>${esc(P.tagline[o.id])}</p>
    <p class="price"><strong>${P.price(o.price)}</strong> ${esc(P.perMonth)}</p>
${o.freeWithLessons ? `    <p class="deal">${esc(P.freeWith(o.freeWithLessons))} · ${esc(P.viaDocent)}</p>\n` : ""}    <ul>
${PLAN_FEATURES.map((f) => `      <li${o.features.includes(f) ? "" : ' class="off"'}>${esc(P.feature[f])}</li>`).join("\n")}
    </ul>
  </div>`;
  return `<h2 id="${T[lang].plansAnchor}">${esc(P.title)}</h2>
<p>${esc(P.intro)}</p>
<div class="grid plans">
${PLAN_OFFERS.map(card).join("\n")}
</div>`;
}

/** The contact form (mails the docent through the `contact` edge function). */
function contactForm(lang) {
  const F = T[lang].form;
  const endpoint = hosted ? `${SUPABASE_URL}/functions/v1/contact` : "";
  return `
<form class="contact" id="contact-form" novalidate>
  <label>${F.name}<input name="name" autocomplete="name" required maxlength="100" /></label>
  <label>${F.email}<input name="email" type="email" autocomplete="email" required maxlength="200" /></label>
  <label>${F.level}
    <select name="level">
      <option value="">${F.choose}</option>
      <option>A0</option><option>A1</option><option>A2</option><option>B1</option><option>B2</option>
      <option value="weet ik niet">${F.dontKnow}</option>
    </select>
  </label>
  <label>${F.message}<textarea name="message" required maxlength="3000" placeholder="${esc(F.placeholder)}"></textarea></label>
  <input type="hidden" name="lang" value="${lang}" />
  <label class="hp" aria-hidden="true">Website<input name="website" tabindex="-1" autocomplete="off" /></label>
  <button class="btn" type="submit">${F.send}</button>
  <div id="status" role="status" aria-live="polite"></div>
</form>
<p class="note">${F.privacy}</p>
<script>
(() => {
  const form = document.getElementById("contact-form");
  const status = document.getElementById("status");
  const endpoint = ${JSON.stringify(endpoint)};
  const key = ${JSON.stringify(hosted ? SUPABASE_KEY : "")};
  const F = ${JSON.stringify({ sending: F.sending, missing: F.missing, sent: F.sent, failed: F.failed })};
  const show = (cls, text) => { status.className = "msg " + cls; status.textContent = text; };
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    if (!data.name || !data.email || !data.message) return show("err", F.missing);
    const button = form.querySelector("button");
    button.disabled = true;
    show("", F.sending);
    try {
      const res = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json", apikey: key }, body: JSON.stringify(data) });
      const out = await res.json().catch(() => ({}));
      if (!res.ok || !out.sent) throw new Error(out.error || F.failed);
      form.reset();
      show("ok", F.sent);
    } catch (err) {
      show("err", err.message);
    } finally {
      button.disabled = false;
    }
  });
})();
</script>`;
}

/**
 * A thumbnail that loads YouTube's player only when clicked (keeps the page
 * fast). Without JavaScript it is a link to the video's watch page.
 */
function liteEmbed(v, lang) {
  return `<a class="yt" href="${v.path}" data-yt="${v.id}" aria-label="${esc(T[lang].play)}: ${esc(v.name)}">
  <picture><source type="image/webp" srcset="https://i.ytimg.com/vi_webp/${v.id}/maxresdefault.webp" /><img src="${thumb(v)}" alt="${esc(v.name)}" width="1280" height="720" loading="lazy" /></picture>
  <span class="play" aria-hidden="true">▶</span>
</a>
<script>document.querySelectorAll("a.yt[data-yt]").forEach(function(a){a.addEventListener("click",function(e){e.preventDefault();var f=document.createElement("iframe");f.src="https://www.youtube-nocookie.com/embed/"+a.dataset.yt+"?autoplay=1&rel=0";f.title=a.getAttribute("aria-label");f.allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";f.allowFullscreen=true;var d=document.createElement("div");d.className="yt";d.appendChild(f);a.replaceWith(d)})})</script>`;
}

/**
 * The watch page of a video: the player itself is the main content, loaded
 * straight away (Google doesn't index a video that needs a click to load).
 */
function videoPage(lang) {
  const L = T[lang];
  const v = VIDEOS[lang];
  const here = v.path;
  const body = `
<nav class="crumbs"><a href="/">Taal Studio</a> › <a href="${PATHS[lang].lessons}">${L.menuLessons}</a> › ${L.videoCrumb}</nav>
<h1>${esc(v.name)}</h1>
<div class="yt"><iframe src="${embedUrl(v)}?rel=0" title="${esc(v.name)}" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe></div>
<p class="yt-meta">${L.videoMeta(v)} · ${L.videoLinks(v)}</p>
<p class="lead">${esc(v.description)}</p>
<div class="cta">
  <p>${L.videoCta}</p>
  <a class="btn" href="${PATHS[lang].lessons}#contact">${L.ctaButton}</a>
</div>
`;
  const jsonLd = [
    videoObject(v, lang),
    { "@context": "https://schema.org", "@type": "WebPage", "@id": `${SITE}${here}`, url: SITE + here, name: v.name, inLanguage: lang, primaryImageOfPage: thumb(v), mainEntity: { "@id": `${SITE}${here}#video` }, isPartOf: { "@id": `${SITE}/#website` } },
    breadcrumbs([["Taal Studio", `${SITE}/`], [L.serviceName, SITE + PATHS[lang].lessons], [v.name, SITE + here]]),
  ];
  return page({ lang, title: L.videoTitle(v), description: v.description, path: here, alt: VIDEOS[other(lang)].path, body, jsonLd, og: { type: "video.other", image: thumb(v) } });
}

/**
 * The watch page of a Taal Studio lesson video, like videoPage: the player is
 * the main content. The chapters link to ?t=<seconds>, which starts the player
 * there (also what the Clip markup points to, for Google's key moments).
 */
function lessonVideoPage(v, topics, lang) {
  const L = T[lang];
  const here = v.path;
  const topic = topics.find((t) => t.slug === v.slug);
  const c = topic && inLang(topic, lang);
  // Without the topic list (no Supabase in the env) the topic page is assumed to exist.
  const topicHref = c || !topics.length ? `${PATHS[lang].grammar}${v.slug}/` : PATHS[lang].grammar;
  const topicTitle = c?.title || v.name;
  const alt = LESSON_VIDEOS[v.slug][other(lang)]?.path || null;
  const body = `
<nav class="crumbs"><a href="/">Taal Studio</a> › <a href="${PATHS[lang].grammar}">${L.grammar}</a> › <a href="${topicHref}">${esc(topicTitle)}</a> › ${L.videoCrumb}</nav>
<h1>${esc(v.name)}</h1>
<div class="yt"><iframe src="${embedUrl(v)}?rel=0" title="${esc(v.name)}" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe></div>
<p class="yt-meta">${L.videoMeta(v)} · ${L.lessonVideoLinks(v)}</p>
<p class="lead">${esc(v.description)}</p>
${v.chapters.length ? `<h2>${L.chaptersH2}</h2>\n<ol class="chapters">${v.chapters.map((ch) => `<li><a href="?t=${ch.start}" data-t="${ch.start}"><time>${ch.time}</time>${esc(ch.name)}</a></li>`).join("")}</ol>` : ""}
<p>${L.readTopic(topicTitle, topicHref)}</p>
<div class="cta">
  <p>${L.topicCta}</p>
  <a class="btn" href="/bibliotheek/grammatica/${encodeURIComponent(v.slug)}">${L.topicButton}</a>
</div>
<script>(function(){var f=document.querySelector(".yt iframe"),base=f.src.split("?")[0];function go(t){f.src=base+"?rel=0&autoplay=1&start="+t}var t=parseInt(new URLSearchParams(location.search).get("t"),10);if(t>0)go(t);document.querySelectorAll("a[data-t]").forEach(function(a){a.addEventListener("click",function(e){e.preventDefault();go(a.dataset.t);history.replaceState(null,"","?t="+a.dataset.t);f.scrollIntoView({behavior:"smooth",block:"center"})})})})()</script>
`;
  const level = topic ? levelOf(topic) : undefined;
  const jsonLd = [
    { ...videoObject(v, lang), creator: ORG, educationalLevel: level, about: { "@type": "LearningResource", name: topicTitle, url: SITE + topicHref } },
    { "@context": "https://schema.org", "@type": "WebPage", "@id": `${SITE}${here}`, url: SITE + here, name: v.name, inLanguage: lang, primaryImageOfPage: thumb(v), mainEntity: { "@id": `${SITE}${here}#video` }, isPartOf: { "@id": `${SITE}/#website` } },
    breadcrumbs([["Taal Studio", `${SITE}/`], [L.grammar, SITE + PATHS[lang].grammar], [topicTitle, SITE + topicHref], [v.name, SITE + here]]),
  ];
  return page({ lang, title: L.videoTitle(v), description: v.description, path: here, alt, body, jsonLd, og: { type: "video.other", image: thumb(v) } });
}

function lessonsPage(lang) {
  const L = T[lang];
  const here = PATHS[lang].lessons;
  const body = `
<section class="hero">
  <h1>${L.h1}</h1>
  <p class="lead">${L.lead}</p>
  <div class="actions"><a class="btn" href="/" data-lang="${lang}">${L.signup}</a><a class="btn ghost" href="/" data-lang="${lang}">${L.login}</a></div>
</section>

<section id="contact">
  <h2>${L.contactH2}</h2>
  <p>${L.contactIntro}</p>
  ${contactForm(lang)}
</section>

<h2>${L.meetH2}</h2>
${liteEmbed(VIDEOS[lang], lang)}
<p>${L.meetText}</p>

<h2>${L.howH2}</h2>
<div class="grid">
${L.how.map(([h, p]) => `  <div class="card"><h3>${h}</h3><p>${p}</p></div>`).join("\n")}
</div>

${plansSection(lang)}

<h2>${L.whoH2}</h2>
<ul>
${L.who.map((w) => `  <li>${w}</li>`).join("\n")}
</ul>

<h2>${L.saysH2}</h2>
<p><span class="stars">★★★★★</span> ${L.rating(ALL_REVIEWS.length)} · <a href="${PATHS[lang].reviews}">${L.allReviews}</a> · <a href="${SUPERPROF}" rel="noopener" target="_blank">${L.superprof}</a></p>

<h2>${L.faqH2}</h2>
<div class="faq">
${L.faq.map(([q, a]) => `<h3>${esc(q)}</h3><p>${esc(a)}</p>`).join("\n")}
</div>

<div class="cta">
  <p>${L.ctaText}</p>
  <a class="btn" href="#contact">${L.ctaButton}</a>
</div>
`;
  const url = SITE + here;
  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "Service",
      name: L.serviceName,
      serviceType: L.serviceName,
      description: L.serviceDescription,
      url,
      inLanguage: lang,
      areaServed: [{ "@type": "City", name: "Rotterdam" }, { "@type": "Country", name: "Nederland" }],
      provider: { "@type": "EducationalOrganization", "@id": `${SITE}/#org`, name: "Taal Studio", url: `${SITE}/` },
      offers: { "@type": "Offer", description: L.offer },
      subjectOf: { "@id": `${SITE}${VIDEOS[lang].path}#video` },
    },
    { "@context": "https://schema.org", "@type": "ContactPage", name: L.lessonsTitle, url, about: { "@id": `${SITE}/#org` } },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      inLanguage: lang,
      mainEntity: L.faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
    },
    breadcrumbs([["Taal Studio", `${SITE}/`], [L.serviceName, url]]),
  ];
  return page({ lang, title: L.lessonsTitle, description: L.lessonsDescription, path: here, alt: PATHS[other(lang)].lessons, body, jsonLd });
}

/**
 * mijntaalstudio.nl/links: the one link in the Instagram bio. Big buttons to
 * everything else; Dutch or English after the visitor's browser language, with
 * a switch. Not indexed: it only repeats links to the real pages.
 */
const INSTAGRAM = "https://www.instagram.com/mijntaalstudio/";

const LINKS = [
  // The content first (videos, Instagram, the app, highlighted); lessons with Emma further down.
  { nl: ["Lesvideo's op YouTube", "Uitleg, voorbeelden en quizzen"], en: ["Lesson videos on YouTube", "Explanations, examples and quizzes"], href: { nl: STUDIO_CHANNEL, en: STUDIO_CHANNEL }, external: true },
  { nl: ["Instagram @mijntaalstudio", "Korte lessen en quizzen"], en: ["Instagram @mijntaalstudio", "Short lessons and quizzes"], href: { nl: INSTAGRAM, en: INSTAGRAM }, external: true },
  { nl: ["Oefen in de app", "Je leerpad, flashcards en oefeningen"], en: ["Practise in the app", "Your learning path, flashcards and exercises"], href: { nl: "/", en: "/" }, main: true },
  { nl: ["Abonnementen", "Gratis, Onderweg, Compleet of Partner"], en: ["Plans", "Free, On the go, Compleet or Partner"], href: { nl: `${PATHS.nl.lessons}#${T.nl.plansAnchor}`, en: `${PATHS.en.lessons}#${T.en.plansAnchor}` } },
  { nl: ["Les met een docent", "Online of in Rotterdam"], en: ["Lessons with a teacher", "Online or in Rotterdam"], href: { nl: PATHS.nl.lessons, en: PATHS.en.lessons } },
  { nl: ["Reviews ★ 5,0", "Wat leerlingen zeggen"], en: ["Reviews ★ 5.0", "What students say"], href: { nl: PATHS.nl.reviews, en: PATHS.en.reviews } },
];
const LINKS_TEXT = {
  nl: { tagline: "Nederlands leren, stap voor stap: uitleg, quizzen en oefeningen", other: "English" },
  en: { tagline: "Learn Dutch, step by step: explanations, quizzes and practice", other: "Nederlands" },
};

function linksPage() {
  const button = (l, lang) => {
    const [title, sub] = l[lang];
    const ext = l.external ? ` rel="noopener" target="_blank"` : "";
    return `<a class="link${l.main ? " main" : ""}" href="${l.href[lang]}"${ext}><strong>${esc(title)}</strong><span>${esc(sub)}</span></a>`;
  };
  const block = (lang) => `<div class="links" lang="${lang}" data-links="${lang}"${lang === "en" ? " hidden" : ""}>
  <p class="tagline">${esc(LINKS_TEXT[lang].tagline)}</p>
  ${LINKS.map((l) => button(l, lang)).join("\n  ")}
  <button type="button" class="switch" data-show="${other(lang)}">${LINKS_TEXT[lang].other}</button>
</div>`;
  return `<!doctype html>
<html lang="nl">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Taal Studio · Links</title>
<meta name="description" content="${esc(LINKS_TEXT.nl.tagline)}" />
<meta name="robots" content="noindex, follow" />
<link rel="icon" type="image/svg+xml" href="/logo-icon.svg?v=4" />
<link rel="apple-touch-icon" href="/logo-icon-180.png?v=4" />
<meta name="theme-color" content="#0f1115" />
<meta property="og:title" content="Taal Studio" />
<meta property="og:description" content="${esc(LINKS_TEXT.nl.tagline)}" />
<meta property="og:image" content="${SITE}/og-image.jpg?v=2" />
<style>${CSS}
.links-page{max-width:460px;margin:0 auto;padding:2.5rem 1rem 3rem;text-align:center}
.links-page .logo{width:84px;height:84px}
.links-page h1{margin:.6rem 0 .2rem;font-size:1.7rem}
.tagline{color:var(--dim);margin:0 0 1.6rem}
.links{display:flex;flex-direction:column;gap:.75rem}
.links[hidden]{display:none}
.link{display:flex;flex-direction:column;gap:.1rem;padding:.95rem 1.1rem;border-radius:14px;background:var(--surface);border:1px solid var(--border);color:var(--text);text-decoration:none}
.link strong{font-size:1.08rem}
.link span{color:var(--dim);font-size:.9rem}
.link:hover{border-color:var(--accent)}
.link.main{background:linear-gradient(90deg,#4f9cf9,#2fd27a);border:none;color:#0b0d11}
.link.main span{color:rgba(11,13,17,.75)}
.switch{margin-top:1rem;align-self:center;background:none;border:1px solid var(--border);border-radius:8px;color:var(--dim);font:inherit;font-size:.85rem;padding:.35rem .8rem;cursor:pointer}
</style>
</head>
<body>
<main class="links-page">
  <img class="logo" src="/logo-icon.svg?v=4" alt="" width="84" height="84" />
  <h1>Taal Studio</h1>
  ${block("nl")}
  ${block("en")}
</main>
<script>
(function () {
  var show = function (lang) {
    document.querySelectorAll("[data-links]").forEach(function (el) { el.hidden = el.dataset.links !== lang; });
    document.documentElement.lang = lang;
  };
  var saved = null;
  try { saved = localStorage.getItem("nts-lang"); } catch (e) {}
  show(saved || ((navigator.language || "nl").toLowerCase().indexOf("nl") === 0 ? "nl" : "en"));
  document.querySelectorAll("[data-show]").forEach(function (b) {
    b.addEventListener("click", function () {
      show(b.dataset.show);
      try { localStorage.setItem("nts-lang", b.dataset.show); } catch (e) {}
    });
  });
})();
</script>
</body>
</html>
`;
}

const write = (rel, content) => {
  const file = path.join(DIST, rel.replace(/^\//, ""));
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, content);
};

if (!existsSync(DIST)) throw new Error("build-seo: run vite build first (no dist/)");
const topics = (await loadTopics()).filter((t) => t.slug && /^[a-z0-9-]+$/.test(t.slug));
const appVideos = topics.length ? await loadVideos() : [];
// A lesson video in the app without a watch page: say so (it is embedded, but Google won't list it as a video).
for (const v of appVideos.filter((v) => v.kind === "lesson")) {
  for (const slug of v.topic_slugs || []) {
    if (!LESSON_VIDEOS[slug]) console.warn(`build-seo: ${v.id} (${v.youtube_id}) on ${slug} has no LESSON_VIDEOS entry: no watch page.`);
  }
}

const today = new Date().toISOString().slice(0, 10);
const urls = [{ loc: `${SITE}/`, lastmod: today, priority: "1.0" }];
const add = (p, priority, lastmod = today, video = null) => urls.push({ loc: SITE + p, lastmod, priority, video });
let grammarPages = 0;

// The Instagram bio link (not in the sitemap: noindex).
write("/links/index.html", linksPage());

for (const lang of ["nl", "en"]) {
  write(`${PATHS[lang].lessons}index.html`, lessonsPage(lang));
  add(PATHS[lang].lessons, "0.9");
  write(`${PATHS[lang].reviews}index.html`, reviewsPage(lang));
  add(PATHS[lang].reviews, "0.6");
  write(`${VIDEOS[lang].path}index.html`, videoPage(lang));
  add(VIDEOS[lang].path, "0.6", today, VIDEOS[lang]);
  for (const v of Object.values(LESSON_VIDEOS).map((l) => l[lang]).filter(Boolean)) {
    write(`${v.path}index.html`, lessonVideoPage(v, topics, lang));
    add(v.path, "0.6", v.uploadDate.slice(0, 10), v);
  }
  if (topics.length) {
    write(`${PATHS[lang].grammar}index.html`, indexPage(topics, lang));
    add(PATHS[lang].grammar, "0.7");
    for (const t of topics) {
      if (!inLang(t, lang)) continue;
      write(`${PATHS[lang].grammar}${t.slug}/index.html`, topicPage(t, topics, lang, appVideos));
      add(`${PATHS[lang].grammar}${t.slug}/`, "0.6", (t.updated_at || today).slice(0, 10));
      grammarPages++;
    }
  }
}

/** A video's entry in the sitemap (Google's video sitemap extension). */
const videoTag = (v) =>
  `<video:video><video:thumbnail_loc>${thumb(v)}</video:thumbnail_loc><video:title>${esc(v.name)}</video:title><video:description>${esc(v.description)}</video:description><video:player_loc>${embedUrl(v)}</video:player_loc><video:duration>${v.seconds}</video:duration><video:publication_date>${v.uploadDate}</video:publication_date><video:family_friendly>yes</video:family_friendly></video:video>`;

write(
  "sitemap.xml",
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:video="http://www.google.com/schemas/sitemap-video/1.1">
${urls.map((u) => `  <url><loc>${u.loc}</loc><lastmod>${u.lastmod}</lastmod><priority>${u.priority}</priority>${u.video ? videoTag(u.video) : ""}</url>`).join("\n")}
</urlset>
`,
);

write(
  "robots.txt",
  `# Taal Studio. The home page and the public pages are open; the app behind the login is not.
User-agent: *
Allow: /
${PRIVATE.map((p) => `Disallow: ${p}`).join("\n")}

Sitemap: ${SITE}/sitemap.xml
`,
);

console.log(`build-seo: lessons & contact, reviews and video in NL and EN, ${Object.keys(LESSON_VIDEOS).length} lesson video topic(s), ${grammarPages} grammar pages, sitemap with ${urls.length} URLs, robots.txt`);

// Fills in the pages: the post list on index.html and the article on post.html.
import {markdownToHtml} from "./markdown.js";

const WORDS_PER_MINUTE = 200;   // typical reading speed, for the "5 min read" labels
const DATE_FORMAT = new Intl.DateTimeFormat("en-GB", {day: "numeric", month: "long", year: "numeric"});

/**
 * Pure function. Reading time label for a text.
 *
 * @example readingTime("word ".repeat(900)) // "5 min read"
 */
export function readingTime(text) {
  const words = text.split(/\s+/).filter(Boolean).length;
  return `${Math.max(1, Math.round(words / WORDS_PER_MINUTE))} min read`;
}

/**
 * Pure function. "2025-11-04" -> "4 November 2025".
 *
 * @example formatDate("2025-11-04") // "4 November 2025"
 */
export function formatDate(iso) {
  return DATE_FORMAT.format(new Date(iso + "T12:00:00"));
}

/**
 * Query. Fetches a site file and fails loudly if it is missing.
 *
 * @param {string} path - Relative to the page, e.g. "posts/index.json"
 * @param {"json"|"text"} kind
 */
async function load(path, kind) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`Could not load ${path} (${response.status})`);
  return kind === "json" ? response.json() : response.text();
}

/**
 * Query. The slug of the post to show: post.html#first-light or post.html?slug=first-light.
 */
function currentSlug() {
  return location.hash.slice(1) || new URLSearchParams(location.search).get("slug") || "";
}

/**
 * Command. Renders the list of posts into #posts, newest first.
 */
async function renderIndex(target) {
  const posts = await load("posts/index.json", "json");
  target.innerHTML = posts
    .toSorted((a, b) => b.date.localeCompare(a.date))
    .map((p) => `
      <li class="card">
        <a href="post.html#${p.slug}">
          <span class="meta"><time datetime="${p.date}">${formatDate(p.date)}</time> · ${p.tag}</span>
          <h2>${p.title}</h2>
          <p>${p.summary}</p>
          <span class="more">Read the entry →</span>
        </a>
      </li>`)
    .join("");
}

/**
 * Command. Renders one post into #article, with previous and next links.
 */
async function renderPost(target) {
  const posts = (await load("posts/index.json", "json")).toSorted((a, b) => a.date.localeCompare(b.date));
  const index = posts.findIndex((p) => p.slug === currentSlug());
  if (index < 0) {
    target.innerHTML = `<h1>Entry not found</h1><p>There is no entry called “${currentSlug()}”. <a href="index.html">Back to the journal</a>.</p>`;
    return;
  }
  const post = posts[index];
  const markdown = await load(`posts/${post.slug}.md`, "text");
  document.title = `${post.title} · Field Notes`;
  const prev = posts[index - 1];
  const next = posts[index + 1];
  target.innerHTML = `
    <p class="meta"><time datetime="${post.date}">${formatDate(post.date)}</time> · ${post.tag} · ${readingTime(markdown)}</p>
    ${markdownToHtml(markdown)}
    <nav class="pager">
      ${prev ? `<a href="post.html#${prev.slug}"><span>← Earlier</span>${prev.title}</a>` : "<span></span>"}
      ${next ? `<a class="next" href="post.html#${next.slug}"><span>Later →</span>${next.title}</a>` : "<span></span>"}
    </nav>`;
  window.scrollTo(0, 0);
}

/**
 * Command. Shows a load error on the page instead of leaving it blank.
 */
function showError(target, error) {
  target.innerHTML = `<p class="error">Something went wrong: ${error.message}</p>`;
  throw error;
}

const list = document.getElementById("posts");
const article = document.getElementById("article");
if (list) renderIndex(list).catch((e) => showError(list, e));
if (article) {
  renderPost(article).catch((e) => showError(article, e));
  window.addEventListener("hashchange", () => renderPost(article).catch((e) => showError(article, e)));
}

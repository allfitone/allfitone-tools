/**
 * Command line of the images tool.
 *
 *   new <name>        start a post in posts/<date>-<name>/post.json
 *   check [slug]      validate posts: shape and brand copy rules (no browser)
 *   preview           open the live gallery while editing posts or templates
 *   render [slug]     export every target of every post to out/<slug>/
 *   matte <photo>     cut the people out of a photograph, for what is set behind them;
 *                     with --people, keep the people alone and leave out what they hold
 *
 * Rendering serves the same page the preview shows and photographs it with Chromium at the
 * exact canvas size, so an export never differs from what was previewed. A render fails,
 * and says why, when a slide does not fit its safe area.
 *
 * Runs on Node's own TypeScript support: keep this file and what it imports free of JSX.
 */

import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { checkPost } from "./check.ts";
import type { CheckedPost } from "./check.ts";
import { formats } from "./formats.ts";
import { findAsset, findPhoto, findPhotoLibrary, mattePeople, mattePhoto } from "./photos/library.ts";
import type { Format, Network } from "./formats.ts";
import type { Post } from "./post.ts";
import { slugPattern } from "./schema.ts";

const toolRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const postsRoot = path.join(toolRoot, "posts");
const outRoot = path.join(toolRoot, "out");

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

async function loadPosts(only?: string): Promise<CheckedPost[]> {
  const entries = await readdir(postsRoot, { withFileTypes: true });
  const slugs = entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
  const wanted = only ? slugs.filter((slug) => slug === only) : slugs;
  if (only && wanted.length === 0) fail(`No post named "${only}" in posts/. Found: ${slugs.join(", ") || "none"}.`);

  return Promise.all(
    wanted.map(async (slug) => {
      const file = path.join(postsRoot, slug, "post.json");
      let raw: unknown;
      try {
        raw = JSON.parse(await readFile(file, "utf8"));
      } catch (error) {
        return { slug, post: null, errors: [`post.json: cannot be read as JSON (${error instanceof Error ? error.message : String(error)})`] };
      }
      return checkPost(raw, slug);
    }),
  );
}

function printErrors(checked: CheckedPost[]): boolean {
  let failed = false;
  for (const { slug, errors } of checked) {
    if (errors.length === 0) continue;
    failed = true;
    console.error(`\n${slug}`);
    for (const error of errors) console.error(`  - ${error}`);
  }
  return failed;
}

async function check(only?: string): Promise<void> {
  const checked = await loadPosts(only);
  if (printErrors(checked)) fail("\nFix the posts above and run check again.");
  console.log(`${checked.length} post${checked.length === 1 ? "" : "s"} valid.`);
}

async function createPost(name?: string): Promise<void> {
  if (!name) fail("Give the post a short name: npm run images new portable-history");
  const slug = `${new Date().toISOString().slice(0, 10)}-${name}`;
  if (!slugPattern.test(slug)) fail(`"${name}" must be lower-case words joined by hyphens, such as portable-history.`);

  const folder = path.join(postsRoot, slug);
  const starter = {
    lang: "es",
    targets: ["instagram-feed", "tiktok-photo", "linkedin-square"],
    slides: [{ template: "statement", tone: "void", title: ["Tu titular,", "línea por línea."] }],
    caption: "El texto que acompaña al post.",
  };
  await mkdir(folder, { recursive: false }).catch(() => fail(`posts/${slug} already exists.`));
  await writeFile(path.join(folder, "post.json"), `${JSON.stringify(starter, null, 2)}\n`);
  console.log(`Created posts/${slug}/post.json. Edit it, then run: npm run images preview`);
}

async function startServer(quiet: boolean) {
  const { createServer } = await import("vite");
  const server = await createServer({ root: toolRoot, configFile: path.join(toolRoot, "vite.config.ts"), logLevel: quiet ? "warn" : "info" });
  await server.listen();
  const url = server.resolvedUrls?.local[0];
  if (!url) fail("The preview server started without an address.");
  return { server, url };
}

async function preview(): Promise<void> {
  const { server } = await startServer(false);
  server.printUrls();
}

/** A post's photographs live in the studio folder; a render stops early when one, its notes or its matte are not there. */
async function missingPhotos(checked: CheckedPost[]): Promise<string[]> {
  const named = checked.flatMap(({ slug, post }) =>
    (post?.slides ?? []).flatMap((slide, index) =>
      slide.template === "photo" || slide.template === "photo-behind" || slide.template === "photo-product" || slide.template === "photo-mark" || slide.template === "photo-line" || slide.template === "photo-poster"
        ? [{ where: `${slug} · slides[${index}].photo`, name: slide.photo, behind: slide.template === "photo-behind", people: slide.template === "photo-mark" && slide.mark === "behind" }]
        : slide.template === "circled" && slide.wall !== undefined
          ? [{ where: `${slug} · slides[${index}].wall`, name: slide.wall, behind: false, people: false }]
          : [],
    ),
  );
  if (named.length === 0) return [];
  const library = await findPhotoLibrary();
  const found = await Promise.all(
    named.map(async ({ where, name, behind, people }) => {
      const { photo, errors } = await findPhoto(library, name);
      if (photo && (behind || people) && !photo.matte) errors.push(`"${name}" has no matte yet; run: npm run images matte ${name}`);
      else if (photo && people && !photo.people) errors.push(`"${name}" has no people matte yet; run: npm run images matte ${name} --people`);
      return errors.map((error) => `${where}: ${error}`);
    }),
  );
  return [...new Set(found.flat())];
}

/** A post's assets live in the studio folder too; a render stops early when one is not there or cannot be set on a ground. */
async function missingAssets(checked: CheckedPost[]): Promise<string[]> {
  const named = checked.flatMap(({ slug, post }) =>
    (post?.slides ?? []).flatMap((slide, index) => (slide.template === "partner" || slide.template === "asset" ? [{ where: `${slug} · slides[${index}].asset`, name: slide.asset }] : [])),
  );
  if (named.length === 0) return [];
  const library = await findPhotoLibrary();
  const found = await Promise.all(named.map(async ({ where, name }) => (await findAsset(library, name)).errors.map((error) => `${where}: ${error}`)));
  return [...new Set(found.flat())];
}

async function matte(name: string | undefined, people: boolean): Promise<void> {
  if (!name) fail("Name the photograph to cut out: npm run images matte IMG_2132");
  const library = await findPhotoLibrary();
  const { photo, errors } = await findPhoto(library, name);
  if (!photo) fail(errors.join("\n"));
  if (people) {
    console.log(`${name}: ${await mattePeople(library, photo, name)}`);
    console.log(`People matte written to ${library.mattes}. Look at the preview before publishing: a limb in shadow can be cut short.`);
    return;
  }
  console.log(`${name}: ${await mattePhoto(library, photo, name)}`);
  console.log(`Matte written to ${library.mattes}. Look at the preview before publishing: a matte can miss a hand or keep a piece of the background.`);
}

function captionFor(post: Post, network: Network): string | undefined {
  return typeof post.caption === "string" ? post.caption : post.caption?.[network];
}

function fileName(format: Format, slide: number, slides: number): string {
  return slides === 1 ? `${format.id}.png` : `${format.id}-${String(slide).padStart(2, "0")}.png`;
}

async function render(only: string | undefined, scale: number): Promise<void> {
  const checked = await loadPosts(only);
  if (printErrors(checked)) fail("\nNothing was rendered. Fix the posts above first.");
  const missing = [...(await missingPhotos(checked)), ...(await missingAssets(checked))];
  if (missing.length > 0) fail(`Nothing was rendered. This material of the studio folder cannot be used:\n${missing.map((line) => `  - ${line}`).join("\n")}`);

  const { chromium } = await import("playwright");
  const { server, url } = await startServer(true);
  const browser = await chromium.launch();
  const problems: string[] = [];
  let written = 0;

  try {
    for (const { slug, post } of checked) {
      if (!post) continue;
      const folder = path.join(outRoot, slug);
      await rm(folder, { recursive: true, force: true });
      await mkdir(folder, { recursive: true });

      for (const target of post.targets) {
        const format = formats[target];
        const context = await browser.newContext({ viewport: { width: format.width, height: format.height }, deviceScaleFactor: scale });
        const page = await context.newPage();

        const open = async (slide: string) => {
          await page.goto(`${url}?post=${slug}&format=${format.id}&slide=${slide}`);
          await page.waitForFunction(() => window.__images?.ready === true, undefined, { timeout: 30_000 });
          const report = await page.evaluate(() => window.__images);
          for (const error of report?.errors ?? []) problems.push(`${slug} · ${format.id}: ${error}`);
          for (const issue of report?.issues ?? []) problems.push(`${slug} · ${format.id} · slide ${issue.slide}: ${issue.message}`);
        };

        if (format.output === "pdf") {
          await open("all");
          await page.pdf({ path: path.join(folder, `${format.id}.pdf`), width: `${format.width}px`, height: `${format.height}px`, printBackground: true, preferCSSPageSize: true });
          written += 1;
        } else {
          for (let slide = 1; slide <= post.slides.length; slide += 1) {
            await open(String(slide));
            await page.screenshot({ path: path.join(folder, fileName(format, slide, post.slides.length)), type: "png" });
            written += 1;
          }
        }
        await context.close();
      }

      const networks = [...new Set(post.targets.map((target) => formats[target].network))];
      for (const network of networks) {
        const caption = captionFor(post, network);
        if (caption) await writeFile(path.join(folder, `caption-${network}.txt`), `${caption}\n`);
      }
      if (post.alt) await writeFile(path.join(folder, "alt.txt"), `${post.alt}\n`);
      console.log(`${slug}: out/${slug}/`);
    }
  } finally {
    await browser.close();
    await server.close();
  }

  if (problems.length > 0) {
    console.error("\nThese slides do not fit and must not be published as they are:");
    for (const problem of problems) console.error(`  - ${problem}`);
    fail("\nShorten the copy, or change the template, and render again.");
  }
  console.log(`${written} file${written === 1 ? "" : "s"} written.`);
}

const [command, ...rest] = process.argv.slice(2);
const flags = rest.filter((value) => value.startsWith("--"));
const [argument] = rest.filter((value) => !value.startsWith("--"));
const scaleFlag = flags.find((flag) => flag.startsWith("--scale="));
const scale = scaleFlag ? Number(scaleFlag.split("=")[1]) : 1;
if (![1, 2, 3].includes(scale)) fail("--scale must be 1, 2 or 3.");

switch (command) {
  case "new":
    await createPost(argument);
    break;
  case "check":
    await check(argument);
    break;
  case "preview":
    await preview();
    break;
  case "render":
    await render(argument, scale);
    break;
  case "matte":
    await matte(argument, flags.includes("--people"));
    break;
  default:
    fail("Usage: npm run images <new <name> | check [slug] | preview | render [slug] [--scale=2] | matte <photo> [--people]>");
}

/**
 * The preview: every post in each of its formats, live while a template or a post is edited.
 * Each slide is the real render page in a scaled frame, so what shows here is what exports.
 */

import { formats } from "../formats.ts";
import type { Format } from "../formats.ts";
import { posts } from "./posts.ts";

const previewHeight = 420;

function Frame({ slug, format, slide }: { slug: string; format: Format; slide: number }) {
  const scale = previewHeight / format.height;
  const url = `?post=${slug}&format=${format.id}&slide=${slide}`;
  return (
    <a
      className="gallery-frame"
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      style={{ width: format.width * scale, height: previewHeight }}
      aria-label={`${format.label}, slide ${slide}. Opens at full size in a new tab.`}
    >
      <iframe src={url} title={`${slug} ${format.id} ${slide}`} width={format.width} height={format.height} style={{ transform: `scale(${scale})` }} tabIndex={-1} />
    </a>
  );
}

export function Gallery() {
  return (
    <main className="gallery">
      <h1 className="gallery-title">Social posts</h1>
      <p className="gallery-hint">
        Every post in <code>posts/</code>, in each format it targets. Edit a post or a template and this page updates. Export the
        files with <code>npm run social render</code>.
      </p>

      {posts.length === 0 && (
        <p className="gallery-hint">
          No posts yet. Create one with <code>npm run social new &lt;name&gt;</code>.
        </p>
      )}

      {posts.map(({ slug, post, errors }) => (
        <section key={slug} className="gallery-post">
          <h2 className="gallery-post-name">{slug}</h2>
          {errors.length > 0 && (
            <ul className="gallery-errors">
              {errors.map((error) => (
                <li key={error}>{error}</li>
              ))}
            </ul>
          )}
          {post?.targets.map((target) => {
            const format = formats[target];
            return (
              <div key={target} className="gallery-format">
                <p className="gallery-format-name">
                  {format.label}, {format.width} × {format.height}
                  {format.output === "pdf" ? ", exported as one PDF" : ""}
                </p>
                <div className="gallery-slides">
                  {post.slides.map((_, index) => (
                    <Frame key={index} slug={slug} format={format} slide={index + 1} />
                  ))}
                </div>
              </div>
            );
          })}
        </section>
      ))}
    </main>
  );
}

/**
 * Hands the page the photographs of the studio folder, which Vite cannot see on its own.
 *
 *   /photos/<name>             the image
 *   /photos/<name>.matte.png   its matte, when it has one
 *   /photos/<name>.json        `{ notes, matte }`, or 404 with the reason as `{ errors }`
 *
 * Only the preview and the renderer's local server use it; nothing is copied or cached.
 */

import { createReadStream } from "node:fs";
import type { Plugin } from "vite";

import { photoName } from "./frame.ts";
import { findPhoto, findPhotoLibrary } from "./library.ts";

const suffixes = [".matte.png", ".json", ""] as const;

export function photoLibrary(): Plugin {
  return {
    name: "allfitone-photo-library",
    configureServer(server) {
      server.middlewares.use("/photos", (request, response, next) => {
        const [, requested = ""] = (request.url ?? "").split("?")[0]?.split("/") ?? [];
        const suffix = suffixes.find((candidate) => requested.endsWith(candidate)) ?? "";
        const name = decodeURIComponent(requested.slice(0, requested.length - suffix.length));
        if (!photoName.test(name)) {
          next();
          return;
        }
        void findPhotoLibrary()
          .then((library) => findPhoto(library, name))
          .then(({ photo, errors }) => {
            response.setHeader("Cache-Control", "no-store");
            const file = suffix === ".matte.png" ? photo?.matte : photo?.file;
            if (!photo || (suffix !== ".json" && !file)) {
              response.statusCode = 404;
              response.setHeader("Content-Type", "application/json");
              response.end(JSON.stringify({ errors: photo ? [`"${name}" has no matte yet; run: npm run images matte ${name}`] : errors }));
            } else if (suffix === ".json") {
              response.setHeader("Content-Type", "application/json");
              response.end(JSON.stringify({ notes: photo.notes, matte: photo.matte !== null }));
            } else if (file) {
              response.setHeader("Content-Type", suffix === ".matte.png" ? "image/png" : photo.type);
              createReadStream(file).pipe(response);
            }
          })
          .catch(next);
      });
    },
  };
}

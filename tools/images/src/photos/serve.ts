/**
 * Hands the page the photographs and the assets of the studio folder, which Vite cannot see on its own.
 *
 *   /photos/<name>             the image
 *   /photos/<name>.matte.png    its matte, when it has one
 *   /photos/<name>.people.png   the people of its matte alone, when that has been made
 *   /photos/<name>.json         `{ notes, matte, people }`, or 404 with the reason as `{ errors }`
 *   /studio/assets/<name>      an asset, or 404 with the reason as `{ errors }`
 *   /studio/assets/<name>.json  `{ notes }`: what its owner asks of whoever shows it
 *
 * Only the preview and the renderer's local server use it; nothing is copied or cached.
 * An asset is only ever shown through `<img>`, where an SVG cannot run a script or fetch anything.
 */

import { createReadStream } from "node:fs";
import type { Plugin } from "vite";

import { photoName } from "./frame.ts";
import { findAsset, findPhoto, findPhotoLibrary } from "./library.ts";

const suffixes = [".matte.png", ".people.png", ".json", ""] as const;

export function photoLibrary(): Plugin {
  return {
    name: "allfitone-photo-library",
    configureServer(server) {
      server.middlewares.use("/studio/assets", (request, response, next) => {
        const [, requested = ""] = (request.url ?? "").split("?")[0]?.split("/") ?? [];
        const noted = requested.endsWith(".json");
        const name = decodeURIComponent(noted ? requested.slice(0, -".json".length) : requested);
        if (!photoName.test(name)) {
          next();
          return;
        }
        void findPhotoLibrary()
          .then((library) => findAsset(library, name))
          .then(({ asset, errors }) => {
            response.setHeader("Cache-Control", "no-store");
            if (!asset) {
              response.statusCode = 404;
              response.setHeader("Content-Type", "application/json");
              response.end(JSON.stringify({ errors }));
              return;
            }
            if (noted) {
              response.setHeader("Content-Type", "application/json");
              response.end(JSON.stringify({ notes: asset.notes }));
              return;
            }
            response.setHeader("Content-Type", asset.type);
            createReadStream(asset.file).pipe(response);
          })
          .catch(next);
      });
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
            const file = suffix === ".matte.png" ? photo?.matte : suffix === ".people.png" ? photo?.people : photo?.file;
            if (!photo || (suffix !== ".json" && !file)) {
              response.statusCode = 404;
              response.setHeader("Content-Type", "application/json");
              const flag = suffix === ".people.png" ? " --people" : "";
              response.end(JSON.stringify({ errors: photo ? [`"${name}" has no${flag ? " people" : ""} matte yet; run: npm run images matte ${name}${flag}`] : errors }));
            } else if (suffix === ".json") {
              response.setHeader("Content-Type", "application/json");
              response.end(JSON.stringify({ notes: photo.notes, matte: photo.matte !== null, people: photo.people !== null }));
            } else if (file) {
              response.setHeader("Content-Type", suffix === "" ? photo.type : "image/png");
              createReadStream(file).pipe(response);
            }
          })
          .catch(next);
      });
    },
  };
}

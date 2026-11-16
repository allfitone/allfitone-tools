/**
 * A picture imported with `?inline` arrives as a data URL. The tools get this from Vite's own
 * types; this package is checked on its own, without them.
 */
declare module "*.webp?inline" {
  const src: string;
  export default src;
}

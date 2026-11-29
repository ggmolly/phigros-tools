import { onResponse } from "nitro/h3";
import { encoding } from "../files";

// Nitro only pre-compresses public assets; this covers SSR HTML and server-function JSON. JSON is read whole for its
// ETag, so a browser asking again for the same answer gets a 304 without it
const TEXT = /^(text\/|application\/(json|javascript|xml|ld\+json))/;
// brotli's own level (11) takes half a second on a page
const FORMATS = {
  br: ["brotli", { level: 5 }],
  zstd: ["zstd", {}],
  gzip: ["gzip", {}],
} as const;
type Format = keyof typeof FORMATS;
// Bun's CompressionStream takes a level, which the DOM's types don't know of
const Compression = CompressionStream as unknown as new (
  format: string,
  options: object,
) => ReadableWritablePair<Uint8Array, Uint8Array>;

export default onResponse(async (response, event) => {
  const type = response.headers.get("content-type") ?? "";
  if (!response.body || response.headers.has("content-encoding") || !TEXT.test(type)) return;
  const headers = new Headers(response.headers);
  let body: ReadableStream<Uint8Array> = response.body;
  if (type.startsWith("application/json") && response.status === 200) {
    const bytes = await response.bytes();
    const etag = `W/"${Bun.hash(bytes).toString(36)}"`;
    headers.set("etag", etag);
    if (event.req.headers.get("if-none-match") === etag) {
      headers.delete("content-length");
      return new Response(null, { status: 304, headers });
    }
    body = new Blob([bytes]).stream();
  }
  const format = encoding(
    event.req.headers.get("accept-encoding") ?? "",
    Object.keys(FORMATS) as Format[],
  );
  headers.append("vary", "Accept-Encoding");
  if (format) {
    const [name, options] = FORMATS[format];
    body = body.pipeThrough(new Compression(name, options));
    headers.set("content-encoding", format);
    headers.delete("content-length");
  }
  return new Response(body, { status: response.status, statusText: response.statusText, headers });
});

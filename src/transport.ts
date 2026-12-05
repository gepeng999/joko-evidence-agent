// Fetch shim that routes the SDK's HTTP through Muse's Delphi connector helper.
//
// The account's API key lives in Muse's credential store and is never read
// into this process. The helper (Python, part of the local Muse connector
// setup) places a surrogate in the Authorization header, and the real key is
// swapped in only on the way to delphi.fyi. If DELPHI_API_ACCESS_KEY is set
// in the environment, the agent uses plain fetch with that key instead —
// that is the portable mode for anyone running this repo outside Muse.

import { spawn } from "node:child_process";

const HELPER =
  process.env.DELPHI_HELPER ??
  "/home/hatch/workspace/custom-connectors/custom.delphi/bin/delphi_http.py";

interface Envelope {
  method: string;
  url: string;
  headers: Record<string, string>;
  body_b64: string | null;
}

interface EnvelopeResult {
  status: number;
  headers: Record<string, string>;
  body_b64: string;
}

function runHelper(env: Envelope): Promise<EnvelopeResult> {
  return new Promise((resolve, reject) => {
    const child = spawn("python3", [HELPER, "request"], { stdio: ["pipe", "pipe", "pipe"] });
    let out = "";
    let err = "";
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (err += d));
    child.on("error", reject);
    child.on("close", (code) => {
      if (code !== 0) return reject(new Error(`delphi helper exited ${code}: ${err.slice(0, 500)}`));
      try {
        resolve(JSON.parse(out) as EnvelopeResult);
      } catch {
        reject(new Error(`delphi helper returned non-JSON: ${out.slice(0, 200)}`));
      }
    });
    child.stdin.end(JSON.stringify(env));
  });
}

/** A fetch implementation speaking to delphi.fyi through the connector helper. */
export const connectorFetch: typeof fetch = async (input, init) => {
  const req = new Request(input as RequestInfo, init);
  const buf = Buffer.from(await req.arrayBuffer());
  const headers: Record<string, string> = {};
  req.headers.forEach((v, k) => (headers[k] = v));
  const res = await runHelper({
    method: req.method,
    url: req.url,
    headers,
    body_b64: buf.length ? buf.toString("base64") : null,
  });
  const body = Buffer.from(res.body_b64, "base64");
  const respHeaders = new Headers();
  for (const [k, v] of Object.entries(res.headers)) {
    if (k.toLowerCase() === "content-length") continue; // let fetch compute it
    respHeaders.set(k, v);
  }
  return new Response(body.length ? body : null, { status: res.status, headers: respHeaders });
};

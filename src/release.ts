// the release key of Phigros++ (mod/phigrospp/release.pub), whose seed never leaves its maintainer's machine
const RELEASE_KEY = "fde302ef42bd7403ffb881d8443a7e162e33768e818c7336fe5405b2266ab45e";

// crypto.subtle has no Ed25519 before Safari 17 and Chrome 137. the import is lazy because pages that check nothing
// use this file too
export async function opened(signed: Uint8Array<ArrayBuffer>) {
  const { verifyAsync } = await import("@noble/ed25519");
  const data = signed.subarray(64);
  const key = Uint8Array.fromHex(RELEASE_KEY);
  if (!(await verifyAsync(signed.subarray(0, 64), data, key, { zip215: false })))
    throw new Error("not signed by the release key of Phigros++");
  return data;
}

// same as mod/phigrospp/bundle.c: a beta comes before its release
export function versionNumber(version: string) {
  const [, major, minor, patch, beta] =
    /^(\d+)\.(\d+)\.(\d+)(?:-beta\.(\d+))?$/.exec(version) ?? [];
  return (
    ((Number(major) * 1000 + Number(minor)) * 1000 + Number(patch)) * 1000 + Number(beta ?? 999)
  );
}

export const releaseTag = (release: { phigrospp?: string }) =>
  release.phigrospp ? `Phigros++ ${release.phigrospp}` : "phigros.tools";

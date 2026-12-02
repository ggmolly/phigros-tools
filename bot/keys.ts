// a new ed25519 pair, in hex: the secret for who signs (site_secret in data/config.toml, BOT_SECRET for the bot) and
// the public key for who checks (SITE_KEY for the bot, bot_key in data/config.toml)
const pair = (await crypto.subtle.generateKey("Ed25519", true, [
  "sign",
  "verify",
])) as CryptoKeyPair;
const hex = async (format: "pkcs8" | "raw", key: CryptoKey) =>
  new Uint8Array(await crypto.subtle.exportKey(format, key)).toHex();
console.log(
  `secret ${await hex("pkcs8", pair.privateKey)}\npublic ${await hex("raw", pair.publicKey)}`,
);

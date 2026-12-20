import {
  createCipheriv, createDecipheriv, createHash, createPublicKey, diffieHellman, generateKeyPairSync, hkdfSync,
  type KeyObject, verify,
} from "node:crypto";

import { z } from "zod";

import { proofText } from "../../shared/sign-in.ts";
import { type Identity, randomText } from "../identity/index.ts";
import { envelope, hello, opening, reply, supported, type versions } from "./wire.ts";

type Hello = z.infer<typeof hello>;
type Reply = z.infer<typeof reply>;
type Envelope = z.infer<typeof envelope>;
const DOMAIN = "upshot machine channel 1";
type Direction = "request" | "response";

/** Domain-separated from browser proofs, with the origin and both parties in the signed transcript. */
function signedText(origin: string, name: string, message: unknown): string {
  return JSON.stringify([DOMAIN, origin, name, message]);
}

function check(key: string, origin: string, name: string, message: unknown, signature: string): boolean {
  try {
    const publicKey = createPublicKey({ key: Buffer.from(key, "base64url"), format: "der", type: "spki" });
    if (publicKey.asymmetricKeyType !== "ec" || publicKey.asymmetricKeyDetails?.namedCurve !== "prime256v1") return false;
    if (publicKey.export({ format: "der", type: "spki" }).toString("base64url") !== key) return false;
    const text = proofText(DOMAIN, name, signedText(origin, name, message));
    return verify("sha256", Buffer.from(text), { key: publicKey, dsaEncoding: "ieee-p1363" }, Buffer.from(signature, "base64url"));
  } catch { return false; }
}

function ephemeral() {
  const { privateKey, publicKey } = generateKeyPairSync("x25519");
  return { privateKey, text: publicKey.export({ format: "der", type: "spki" }).toString("base64url") };
}

export function commonVersion(a: z.infer<typeof versions>, b: z.infer<typeof versions>): number | null {
  const common = a.filter(version => b.includes(version));
  return common.length ? Math.max(...common) : null;
}

export function begin(identity: Identity, origin: string, server: string, scope: Hello["scope"], activity = supported) {
  const key = ephemeral();
  const hello: Hello = { client: identity.publicKey, server, ephemeral: key.text, nonce: randomText(), scope, feeds: { activity } };
  const signature = identity.prove(DOMAIN, "hello", signedText(origin, "hello", hello));
  return {
    opening: { hello, signature },
    finish: (value: unknown) => {
      const { signature, ...answer } = reply.parse(value);
      if (!check(server, origin, "reply", [hello, answer], signature)) throw new Error("The receiver identity changed or could not be verified. Pair again only after checking the receiver.");
      return channel(key.privateKey, answer.ephemeral, origin, hello, answer);
    },
  };
}

export function accept(identity: Identity, origin: string, message: z.infer<typeof opening>, id: string, activity = supported) {
  const { hello, signature } = message;
  if (hello.server !== identity.publicKey || hello.client === identity.publicKey ||
      !check(hello.client, origin, "hello", hello, signature)) throw new Error("Machine proof refused.");
  const key = ephemeral();
  const answer = { id, ephemeral: key.text, feeds: { activity } };
  return {
    answer: { ...answer, signature: identity.prove(DOMAIN, "reply", signedText(origin, "reply", [hello, answer])) },
    channel: channel(key.privateKey, hello.ephemeral, origin, hello, answer),
  };
}

function channel(privateKey: KeyObject, remote: string, origin: string, hello: Hello, answer: Omit<Reply, "signature">) {
  const peer = createPublicKey({ key: Buffer.from(remote, "base64url"), format: "der", type: "spki" });
  if (peer.asymmetricKeyType !== "x25519") throw new Error("Machine key agreement refused.");
  const shared = diffieHellman({ privateKey, publicKey: peer });
  const transcript = createHash("sha256").update(signedText(origin, "reply", [hello, answer])).digest();
  const keys = {
    request: Buffer.from(hkdfSync("sha256", shared, transcript, DOMAIN + " request", 32)),
    response: Buffer.from(hkdfSync("sha256", shared, transcript, DOMAIN + " response", 32)),
  };
  const aad = (direction: Direction, sequence: number) => Buffer.from(JSON.stringify([DOMAIN, answer.id, hello.scope, direction, sequence]));
  function nonce(sequence: number) {
    const bytes = Buffer.alloc(12);
    bytes.writeUInt32BE(sequence, 8);
    return bytes;
  }
  return {
    id: answer.id, peer: hello.client, scope: hello.scope,
    version: commonVersion(hello.feeds.activity, answer.feeds.activity),
    seal(direction: Direction, sequence: number, message: unknown): Envelope {
      const cipher = createCipheriv("aes-256-gcm", keys[direction], nonce(sequence), { authTagLength: 16 });
      cipher.setAAD(aad(direction, sequence));
      const ciphertext = Buffer.concat([cipher.update(JSON.stringify(message), "utf8"), cipher.final()]).toString("base64url");
      return envelope.parse({ id: answer.id, sequence, ciphertext, tag: cipher.getAuthTag().toString("base64url") });
    },
    open(direction: Direction, message: Envelope): unknown {
      if (message.id !== answer.id) throw new Error("Machine session changed.");
      const cipher = createDecipheriv("aes-256-gcm", keys[direction], nonce(message.sequence), { authTagLength: 16 });
      cipher.setAAD(aad(direction, message.sequence));
      cipher.setAuthTag(Buffer.from(message.tag, "base64url"));
      return JSON.parse(Buffer.concat([cipher.update(Buffer.from(message.ciphertext, "base64url")), cipher.final()]).toString("utf8"));
    },
  };
}

export type Channel = ReturnType<typeof channel>;

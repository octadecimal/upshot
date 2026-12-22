import { createPublicKey, verify } from "node:crypto";

import { Aes256Gcm, CipherSuite, DhkemP256HkdfSha256, HkdfSha256 } from "@hpke/core";
import { z } from "zod";

import { proofText } from "../../shared/sign-in.ts";
import { type Identity, randomText } from "../identity/index.ts";
import { envelope, hello, opening, reply, supported, type versions } from "./wire.ts";

const ACTIVITY_VERSIONS = [1, 2, 3];

type Hello = z.infer<typeof hello>;
type Reply = z.infer<typeof reply>;
type Envelope = z.infer<typeof envelope>;
type Direction = "request" | "response";
export interface Channel {
  readonly id: string;
  readonly peer: string;
  readonly scope: Hello["scope"];
  readonly version: number | null;
  readonly summaryVersion: number | null;
  seal: (direction: Direction, sequence: number, message: unknown) => Promise<Envelope>;
  open: (direction: Direction, message: Envelope) => Promise<unknown>;
}
interface Opening {
  opening: z.infer<typeof opening>;
  finish: (value: unknown) => Channel;
}
const DOMAIN = "upshot machine HPKE auth 1";
const suite = new CipherSuite({ kem: new DhkemP256HkdfSha256(), kdf: new HkdfSha256(), aead: new Aes256Gcm() });

export class PeerProofRefused extends Error {
  constructor() { super("The receiver could not prove its pinned identity. Check the installation and pair again if its identity changed."); }
}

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

async function ephemeral() {
  const keys = await suite.kem.generateKeyPair();
  const text = Buffer.from(await suite.kem.serializePublicKey(keys.publicKey)).toString("base64url");
  return { keys, text };
}

export function commonVersion(a: z.infer<typeof versions>, b: z.infer<typeof versions>): number | null {
  const common = a.filter(version => b.includes(version));
  return common.length ? Math.max(...common) : null;
}

export async function begin(identity: Identity, origin: string, server: string, scope: Hello["scope"], activity = ACTIVITY_VERSIONS, summary?: number[]): Promise<Opening> {
  const key = await ephemeral();
  const feeds = summary === undefined ? { activity } : { activity, summary };
  const hello: Hello = { client: identity.publicKey, server, ephemeral: key.text, nonce: randomText(), scope, feeds };
  const signature = identity.prove(DOMAIN, "hello", signedText(origin, "hello", hello));
  return {
    opening: { hello, signature },
    finish: (value: unknown) => {
      const { key: reported, signature, ...answer } = reply.parse(value);
      if (reported !== server || !check(server, origin, "reply", [hello, answer], signature)) throw new PeerProofRefused();
      return channel(key.keys, answer.ephemeral, origin, hello, answer);
    },
  };
}

export function authentic(origin: string, { hello, signature }: z.infer<typeof opening>): boolean {
  return hello.client !== hello.server && check(hello.client, origin, "hello", hello, signature);
}

/** A process at the pinned HTTPS origin can identify its current installation without accepting a request. */
export function refusal(identity: Identity, origin: string, { hello }: z.infer<typeof opening>) {
  const key = identity.publicKey;
  return { key, signature: identity.prove(DOMAIN, "different-installation", signedText(origin, "different-installation", [hello, key])) };
}

export function changedIdentity(origin: string, hello: Hello, key: string, signature: string): boolean {
  return key !== hello.server && check(key, origin, "different-installation", [hello, key], signature);
}

export async function accept(identity: Identity, origin: string, { hello }: z.infer<typeof opening>, id: string, activity = ACTIVITY_VERSIONS,
  summary = supported): Promise<{ answer: Reply; channel: Channel }> {
  const key = await ephemeral();
  const answer = { id, ephemeral: key.text, feeds: hello.feeds.summary === undefined ? { activity } : { activity, summary } };
  return {
    answer: { ...answer, key: identity.publicKey, signature: identity.prove(DOMAIN, "reply", signedText(origin, "reply", [hello, answer])) },
    channel: channel(key.keys, hello.ephemeral, origin, hello, answer),
  };
}

/** RFC 9180 Auth mode in both directions. Installation signatures pin the ephemeral public keys. */
function channel(keys: Awaited<ReturnType<typeof ephemeral>>["keys"], remote: string, origin: string, hello: Hello, answer: Omit<Reply, "key" | "signature">): Channel {
  const info = (direction: Direction) => Buffer.from(signedText(origin, direction, [hello, answer]));
  const aad = (sequence: number) => Buffer.from(JSON.stringify([answer.id, sequence]));
  return {
    id: answer.id, peer: hello.client, scope: hello.scope,
    version: commonVersion(hello.feeds.activity, answer.feeds.activity),
    summaryVersion: commonVersion(hello.feeds.summary ?? [], answer.feeds.summary ?? []),
    async seal(direction: Direction, sequence: number, message: unknown): Promise<Envelope> {
      const recipientPublicKey = await suite.kem.deserializePublicKey(Buffer.from(remote, "base64url"));
      const { ct, enc } = await suite.seal({ recipientPublicKey, senderKey: keys, info: info(direction) },
        Buffer.from(JSON.stringify(message)), aad(sequence));
      return envelope.parse({ id: answer.id, sequence, ciphertext: Buffer.from(ct).toString("base64url"), enc: Buffer.from(enc).toString("base64url") });
    },
    async open(direction: Direction, message: Envelope): Promise<unknown> {
      if (message.id !== answer.id) throw new Error("Machine session changed.");
      const senderPublicKey = await suite.kem.deserializePublicKey(Buffer.from(remote, "base64url"));
      const plain = await suite.open({ recipientKey: keys, senderPublicKey, enc: Buffer.from(message.enc, "base64url"), info: info(direction) },
        Buffer.from(message.ciphertext, "base64url"), aad(message.sequence));
      return JSON.parse(Buffer.from(plain).toString("utf8"));
    },
  };
}

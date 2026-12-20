import { lstatSync, readFileSync, readlinkSync } from "node:fs";
import { userInfo } from "node:os";
import { posix } from "node:path";

import { z } from "zod";

export const ports = z.strictObject({
  adminPort: z.int().min(1024).max(65535).refine(port => port !== 8443),
  devicePort: z.int().min(1).max(1023),
});

interface Activation {
  platform: string;
  pid: number;
  uid: number;
  accountHome: string;
  env: NodeJS.ProcessEnv;
  read: (path: string) => string;
  link: (path: string) => string;
  privateHome: (path: string, uid: number) => boolean;
}

/** Linux describes the bound, listening TCP socket by inode. Validate before Fastify attaches to the fd. */
export function deviceSocket(home: string, port: number, host: Activation = activation()): number {
  if (host.platform !== "linux" || host.uid <= 0 || !home.startsWith("/") ||
      home !== posix.resolve(home) || home !== host.accountHome || home !== host.env["HOME"] || !host.privateHome(home, host.uid)) {
    throw new Error("Run the private receiver on Linux as its unprivileged account with its own account home.");
  }
  if (host.env["LISTEN_PID"] !== String(host.pid) || host.env["LISTEN_FDS"] !== "1") {
    throw new Error("The private receiver requires one systemd device socket at fd 3.");
  }
  let verified = false;
  try {
    const firstUnprivileged = Number(host.read("/proc/sys/net/ipv4/ip_unprivileged_port_start").trim());
    const inode = /^socket:\[(\d+)\]$/.exec(host.link("/proc/self/fd/3"))?.[1];
    const local = "0100007F:" + port.toString(16).padStart(4, "0").toUpperCase();
    const capabilities = host.read("/proc/self/status");
    verified = Boolean(inode) && Number.isInteger(firstUnprivileged) && port < firstUnprivileged &&
      /^CapPrm:\s+0+$/m.test(capabilities) && /^CapEff:\s+0+$/m.test(capabilities) &&
      /^CapAmb:\s+0+$/m.test(capabilities) &&
      host.read("/proc/self/net/tcp").split("\n").some(row => {
        const fields = row.trim().split(/\s+/);
        return fields[1] === local && fields[3] === "0A" && fields[9] === inode;
      });
  } catch { /* A missing or unreadable kernel check cannot establish socket ownership. */ }
  if (!verified) throw new Error("The inherited socket must listen on the configured privileged IPv4 loopback device port.");
  return 3;
}

function activation(): Activation {
  const { uid, homedir } = userInfo();
  return { platform: process.platform, pid: process.pid, uid, accountHome: homedir, env: process.env,
    read: path => readFileSync(path, "utf8"), link: path => readlinkSync(path),
    privateHome: (path, owner) => {
      const info = lstatSync(path);
      return info.isDirectory() && info.uid === owner && (info.mode & 0o077) === 0;
    },
  };
}

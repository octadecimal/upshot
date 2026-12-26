const LONGEST_ADDRESS = 2000;
/** The schemes of an address that Git takes as a URL. */
const SCHEMES = new Set(["https:", "http:", "ssh:", "git:", "git+ssh:", "ssh+git:", "ftp:", "ftps:", "file:"]);

/**
 * An address in one of three forms that are known to hold no secret afterwards: a URL with one of Git's schemes, without its name,
 * password, query and fragment; `host:path`, without a name before it; or a path on this PC. Null for anything else, such as a
 * remote helper's `name::address`, because nobody knows where such a form keeps a secret.
 */
export function withoutCredentials(address: string): string | null {
  if (address === "" || address.length > LONGEST_ADDRESS || /[\p{Cc}\s]/u.test(address)) return null;
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(address)) {
    const parsed = URL.parse(address);
    if (parsed === null || !SCHEMES.has(parsed.protocol)) return null;
    parsed.username = "";
    parsed.password = "";
    parsed.search = "";
    parsed.hash = "";
    return parsed.href;
  }
  // A path on this PC: from the root, from a drive, or beside the folder.
  if (/^(?:[/\\]|[A-Za-z]:[/\\]|\.\.?[/\\])/.test(address)) return address;
  // The short form of an SSH address, such as `git@host:owner/name`. Whatever stands before the host can hold a password.
  const slash = address.search(/[/\\]/);
  const at = (slash === -1 ? address : address.slice(0, slash)).lastIndexOf("@");
  const short = address.slice(at + 1);
  return /^[A-Za-z0-9][A-Za-z0-9.-]+:[^:@?#]+$/.test(short) ? short : null;
}

/** The host and original path of a standard Git origin. Keep case for sharing fingerprints. */
export function originParts(value: string) {
  const scp = /^(?:[^@/:\\\s]+@)?([a-z0-9.-]+):([^/\\\s][^\\\s]*)$/i.exec(value);
  let host: string;
  let path: string;
  if (scp?.[1] && scp[2] && !value.includes("://")) {
    host = scp[1];
    path = scp[2];
  } else {
    const match = /^(https|ssh):\/\/([^/\\\s]+)\/([^\\\s]+)$/i.exec(value);
    if (!match?.[1] || !match[2] || !match[3]) return undefined;
    const url = new URL(value);
    if ((url.port && !(url.protocol === "ssh:" && url.port === "22")) || url.search || url.hash) return undefined;
    host = url.hostname;
    // Use the original path, since URL would normalize dot segments.
    path = match[3];
  }
  const repo = path.replace(/\.git$/, "");
  if (!/^(?:[a-z0-9-]+\.)+[a-z0-9-]+$/i.test(host) ||
      !/^[\w.-]+(?:\/[\w.-]+)+$/.test(repo) || repo.split("/").some(part => part === "." || part === "..")) return undefined;
  return { host: host.toLowerCase(), repository: repo };
}

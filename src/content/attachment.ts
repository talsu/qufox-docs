import { realpath, stat } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import picomatch from "picomatch";
import type { ResolvedConfig } from "../config/schema.js";
import { hasHiddenSegment } from "./publish.js";

const DEVICE_NAME = /^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/i;

/** Validate decoded slash-separated components before the host OS normalizes them. */
export function isSafeRelativePath(path: string): boolean {
  if (path.includes("\0") || /[\\:]/.test(path)) return false;
  return path.split("/").every(
    // Empty components include absolute paths; trailing dots include . and ..
    (part) => part !== "" && !/[. ]$/.test(part) && !DEVICE_NAME.test(part),
  );
}

/** Both the live route and static export use this gate on decoded vault paths. */
export async function resolvePublishedAttachment(
  config: ResolvedConfig,
  decodedRelPath: string,
): Promise<string | null> {
  const { exclude } = config.publish;
  const isExcluded = exclude.length ? picomatch(exclude, { dot: true }) : () => false;
  const allowed = (path: string) =>
    isSafeRelativePath(path) &&
    !hasHiddenSegment(path) &&
    !/\.md$/i.test(path) &&
    !isExcluded(path);

  const relPath = decodedRelPath.normalize("NFC");
  if (!allowed(relPath)) return null;
  try {
    const root = await realpath(config.contentDirAbs);
    const source = await realpath(join(root, relPath));
    // A symlink must not confer publication rights on its target.
    const target = relative(root, source).split(sep).join("/").normalize("NFC");
    if (!allowed(target)) return null;
    return (await stat(source)).isFile() ? source : null;
  } catch {
    return null;
  }
}

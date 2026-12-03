export const MAX_BYTES = 5 * 1024 * 1024;

export const UUID =
  /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;

export function imageType(b: Buffer): string | null {
  if (!Buffer.isBuffer(b) || b.length > MAX_BYTES) {
    return null;
  }

  // PNG
  if (
    b.length >= 24 &&
    b.subarray(0, 8).equals(
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
    ) &&
    b.toString("ascii", 12, 16) === "IHDR"
  ) {
    return "image/png";
  }

  // JPEG: allow trailing bytes after the EOI marker.
  if (
    b.length >= 4 &&
    b[0] === 0xff &&
    b[1] === 0xd8 &&
    b[2] === 0xff &&
    b.lastIndexOf(Buffer.from([0xff, 0xd9])) > 2
  ) {
    return "image/jpeg";
  }

  // WebP
  if (
    b.length >= 16 &&
    b.toString("ascii", 0, 4) === "RIFF" &&
    b.toString("ascii", 8, 12) === "WEBP" &&
    b.readUInt32LE(4) + 8 === b.length
  ) {
    return "image/webp";
  }

  return null;
}

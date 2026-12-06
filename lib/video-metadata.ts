export interface VideoMetadataResult {
  duration: number;
  width?: number;
  height?: number;
  playableInBrowser: boolean;
  source: 'video-element' | 'mp4-container';
}

interface BoxHeader {
  size: number;
  headerSize: number;
  type: string;
}

const MAX_TOP_LEVEL_BOXES = 1024;
const MAX_MOOV_BYTES = 16 * 1024 * 1024; // 16 MB safety cap for metadata atom
const MAX_SIDX_BYTES = 1024 * 1024; // 1 MB safety cap for segment index
const MAX_SUB_BOXES = 4096;
const VIDEO_PROBE_TIMEOUT_MS = 3500;

function readFourCc(view: DataView, offset: number): string {
  return String.fromCharCode(
    view.getUint8(offset),
    view.getUint8(offset + 1),
    view.getUint8(offset + 2),
    view.getUint8(offset + 3)
  );
}

function parseBoxHeaderFromView(
  view: DataView,
  offset: number,
  end: number
): BoxHeader | null {
  if (offset + 8 > end) return null;
  const size32 = view.getUint32(offset);
  const type = readFourCc(view, offset + 4);

  if (size32 === 0) {
    return { size: end - offset, headerSize: 8, type };
  }
  if (size32 === 1) {
    if (offset + 16 > end) return null;
    const hi = view.getUint32(offset + 8);
    const lo = view.getUint32(offset + 12);
    const size64 = hi * 4294967296 + lo;
    if (!Number.isSafeInteger(size64) || size64 < 16) return null;
    return { size: size64, headerSize: 16, type };
  }
  if (size32 < 8) return null;
  return { size: size32, headerSize: 8, type };
}

async function readBlobSliceBuffer(blob: Blob, start: number, end: number): Promise<ArrayBuffer> {
  const slice = blob.slice(start, end);
  if (typeof slice.arrayBuffer === 'function') {
    return slice.arrayBuffer();
  }
  return new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error ?? new Error('Failed reading file slice'));
    reader.readAsArrayBuffer(slice);
  });
}

function parseMvhdPayload(
  view: DataView,
  start: number,
  end: number
): { timescale: number; durationSeconds: number | null } | null {
  if (start + 4 > end) return null;
  const version = view.getUint8(start);

  if (version === 0) {
    if (start + 20 > end) return null;
    const timescale = view.getUint32(start + 12);
    const rawDuration = view.getUint32(start + 16);
    if (timescale === 0) return null;
    if (rawDuration === 0 || rawDuration === 0xffffffff) {
      return { timescale, durationSeconds: null };
    }
    return { timescale, durationSeconds: rawDuration / timescale };
  }

  if (version === 1) {
    if (start + 32 > end) return null;
    const timescale = view.getUint32(start + 20);
    const hi = view.getUint32(start + 24);
    const lo = view.getUint32(start + 28);
    if (timescale === 0) return null;
    if ((hi === 0 && lo === 0) || (hi === 0xffffffff && lo === 0xffffffff)) {
      return { timescale, durationSeconds: null };
    }
    const rawDuration = hi * 4294967296 + lo;
    return Number.isFinite(rawDuration)
      ? { timescale, durationSeconds: rawDuration / timescale }
      : null;
  }

  return null;
}

function parseMehdPayload(
  view: DataView,
  start: number,
  end: number,
  timescale: number
): number | null {
  if (timescale <= 0 || start + 8 > end) return null;
  const version = view.getUint8(start);
  if (version === 0) {
    const fragDuration = view.getUint32(start + 4);
    return fragDuration > 0 && fragDuration !== 0xffffffff ? fragDuration / timescale : null;
  }
  if (version === 1) {
    if (start + 12 > end) return null;
    const hi = view.getUint32(start + 4);
    const lo = view.getUint32(start + 8);
    const fragDuration = hi * 4294967296 + lo;
    return fragDuration > 0 && !(hi === 0xffffffff && lo === 0xffffffff)
      ? fragDuration / timescale
      : null;
  }
  return null;
}

function parseTkhdDimensions(
  view: DataView,
  start: number,
  end: number
): { width: number; height: number } | null {
  if (start + 4 > end) return null;
  const version = view.getUint8(start);
  const offset = version === 0 ? start + 76 : version === 1 ? start + 88 : -1;
  if (offset < 0 || offset + 8 > end) return null;
  const width = Math.round(view.getUint32(offset) / 65536);
  const height = Math.round(view.getUint32(offset + 4) / 65536);
  if (width > 0 && height > 0) {
    return { width, height };
  }
  return null;
}

function parseSidxDuration(view: DataView, start: number, end: number): number {
  if (start + 16 > end) return 0;
  const version = view.getUint8(start);
  const timescale = view.getUint32(start + 8);
  if (timescale === 0) return 0;
  const afterPts = version === 0 ? start + 20 : start + 28;
  if (afterPts + 4 > end) return 0;
  const refCount = view.getUint16(afterPts + 2);
  let cursor = afterPts + 4;
  let totalTicks = 0;
  for (let i = 0; i < refCount && cursor + 12 <= end; i += 1) {
    totalTicks += view.getUint32(cursor + 4);
    cursor += 12;
  }
  return totalTicks > 0 ? totalTicks / timescale : 0;
}

function extractMoovInfo(buffer: ArrayBuffer): {
  duration: number | null;
  width?: number;
  height?: number;
} {
  const view = new DataView(buffer);
  let timescale = 0;
  let mvhdDuration: number | null = null;
  let mehdDuration: number | null = null;
  let width: number | undefined;
  let height: number | undefined;

  const walk = (start: number, end: number, depth: number) => {
    if (depth > 4) return;
    let cursor = start;
    let count = 0;
    while (cursor + 8 <= end && count < MAX_SUB_BOXES) {
      count += 1;
      const box = parseBoxHeaderFromView(view, cursor, end);
      if (!box) break;
      const boxEnd = Math.min(end, cursor + box.size);
      const payloadStart = cursor + box.headerSize;

      if (box.type === 'mvhd') {
        const parsed = parseMvhdPayload(view, payloadStart, boxEnd);
        if (parsed) {
          timescale = parsed.timescale;
          mvhdDuration = parsed.durationSeconds;
        }
      } else if (box.type === 'mehd' && timescale > 0) {
        mehdDuration = parseMehdPayload(view, payloadStart, boxEnd, timescale);
      } else if (box.type === 'tkhd' && width === undefined) {
        const dims = parseTkhdDimensions(view, payloadStart, boxEnd);
        if (dims) {
          width = dims.width;
          height = dims.height;
        }
      } else if (box.type === 'moov' || box.type === 'mvex' || box.type === 'trak') {
        walk(payloadStart, boxEnd, depth + 1);
      }

      if (boxEnd <= cursor) break;
      cursor = boxEnd;
    }
  };

  walk(0, buffer.byteLength, 0);

  return {
    duration: mvhdDuration ?? mehdDuration,
    width,
    height,
  };
}

/**
 * Reads duration (and dimensions when present) directly from ISO-BMFF MP4 container
 * atoms (`moov -> mvhd`, `mvex -> mehd`, or `sidx`) without requiring browser codec decoding.
 */
export async function parseMp4ContainerMetadata(
  file: Blob
): Promise<{ duration: number; width?: number; height?: number } | null> {
  if (!file || file.size < 16) return null;

  let offset = 0;
  let moovRange: { start: number; end: number } | null = null;
  const sidxRanges: Array<{ start: number; end: number }> = [];

  for (let i = 0; i < MAX_TOP_LEVEL_BOXES && offset + 8 <= file.size; i += 1) {
    const headerBuf = await readBlobSliceBuffer(file, offset, Math.min(file.size, offset + 16));
    const headerView = new DataView(headerBuf);
    const box = parseBoxHeaderFromView(headerView, 0, headerBuf.byteLength);
    if (!box) break;

    const fullSize =
      headerView.getUint32(0) === 0 ? file.size - offset : box.size;
    if (fullSize < box.headerSize) break;
    const boxEnd = Math.min(file.size, offset + fullSize);

    if (box.type === 'moov' && !moovRange && fullSize <= MAX_MOOV_BYTES) {
      moovRange = { start: offset, end: boxEnd };
    } else if (box.type === 'sidx' && fullSize <= MAX_SIDX_BYTES) {
      sidxRanges.push({ start: offset + box.headerSize, end: boxEnd });
    }

    if (boxEnd <= offset) break;
    offset = boxEnd;
  }

  if (moovRange) {
    const moovBuf = await readBlobSliceBuffer(file, moovRange.start, moovRange.end);
    const moovInfo = extractMoovInfo(moovBuf);
    if (moovInfo.duration !== null && Number.isFinite(moovInfo.duration) && moovInfo.duration > 0) {
      return {
        duration: moovInfo.duration,
        width: moovInfo.width,
        height: moovInfo.height,
      };
    }

    if (sidxRanges.length > 0) {
      let sidxDuration = 0;
      for (const range of sidxRanges) {
        const buf = await readBlobSliceBuffer(file, range.start, range.end);
        sidxDuration += parseSidxDuration(new DataView(buf), 0, buf.byteLength);
      }
      if (Number.isFinite(sidxDuration) && sidxDuration > 0) {
        return {
          duration: sidxDuration,
          width: moovInfo.width,
          height: moovInfo.height,
        };
      }
    }
  }

  return null;
}

async function probeVideoElementMetadata(
  file: Blob
): Promise<{ duration: number; width?: number; height?: number } | null> {
  if (typeof document === 'undefined' || typeof URL?.createObjectURL !== 'function') {
    return null;
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    return await new Promise<{ duration: number; width?: number; height?: number } | null>(
      (resolve) => {
        const video = document.createElement('video');
        video.preload = 'metadata';
        video.muted = true;
        video.playsInline = true;

        let settled = false;
        let infinityWaitTimer: ReturnType<typeof setTimeout> | null = null;

        const finish = (result: { duration: number; width?: number; height?: number } | null) => {
          if (settled) return;
          settled = true;
          clearTimeout(overallTimer);
          if (infinityWaitTimer) clearTimeout(infinityWaitTimer);
          video.removeEventListener('loadedmetadata', checkDuration);
          video.removeEventListener('durationchange', checkDuration);
          video.removeEventListener('error', onError);
          try {
            video.removeAttribute('src');
            video.load();
          } catch {
            // Non-blocking cleanup
          }
          resolve(result);
        };

        const checkDuration = () => {
          if (Number.isFinite(video.duration) && video.duration > 0) {
            finish({
              duration: video.duration,
              width: video.videoWidth || undefined,
              height: video.videoHeight || undefined,
            });
            return;
          }
          if (video.duration === Infinity && !infinityWaitTimer) {
            infinityWaitTimer = setTimeout(() => finish(null), 400);
          }
        };

        const onError = () => finish(null);

        const overallTimer = setTimeout(() => finish(null), VIDEO_PROBE_TIMEOUT_MS);

        video.addEventListener('loadedmetadata', checkDuration);
        video.addEventListener('durationchange', checkDuration);
        video.addEventListener('error', onError);
        video.src = objectUrl;
        try {
          video.load();
        } catch {
          // Some jsdom environments do not implement HTMLMediaElement.load()
        }
      }
    );
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Reads video metadata via HTML5 `<video>` first and falls back to ISO-BMFF MP4
 * binary container parsing when the browser cannot decode the video codec locally.
 */
export async function readVideoMetadata(file: Blob): Promise<VideoMetadataResult | null> {
  const mp4FallbackPromise = parseMp4ContainerMetadata(file).catch(() => null);
  const domResult = await probeVideoElementMetadata(file);
  if (domResult) {
    return {
      ...domResult,
      playableInBrowser: true,
      source: 'video-element',
    };
  }

  const mp4Result = await mp4FallbackPromise;
  if (mp4Result) {
    return {
      ...mp4Result,
      playableInBrowser: false,
      source: 'mp4-container',
    };
  }

  return null;
}

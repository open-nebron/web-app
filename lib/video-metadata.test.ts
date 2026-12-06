import { describe, it, expect, vi, afterEach } from 'vitest';
import { parseMp4ContainerMetadata, readVideoMetadata } from './video-metadata';

function asciiBytes(str: string): Uint8Array {
  return new Uint8Array(Array.from(str).map((ch) => ch.charCodeAt(0)));
}

function makeBox(type: string, payload: Uint8Array): Uint8Array {
  const out = new Uint8Array(8 + payload.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, out.length);
  out.set(asciiBytes(type), 4);
  out.set(payload, 8);
  return out;
}

function concatBytes(...chunks: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const total = chunks.reduce((sum, c) => sum + c.length, 0);
  const out = new Uint8Array(new ArrayBuffer(total));
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

function makeMvhdV0(timescale: number, duration: number): Uint8Array {
  const payload = new Uint8Array(100);
  const view = new DataView(payload.buffer);
  view.setUint8(0, 0); // version 0
  view.setUint32(12, timescale);
  view.setUint32(16, duration);
  return makeBox('mvhd', payload);
}

function makeMvhdV1(timescale: number, duration: number): Uint8Array {
  const payload = new Uint8Array(112);
  const view = new DataView(payload.buffer);
  view.setUint8(0, 1); // version 1
  view.setUint32(20, timescale);
  const hi = Math.floor(duration / 4294967296);
  const lo = duration >>> 0;
  view.setUint32(24, hi);
  view.setUint32(28, lo);
  return makeBox('mvhd', payload);
}

function makeTkhdV0(width: number, height: number): Uint8Array {
  const payload = new Uint8Array(84);
  const view = new DataView(payload.buffer);
  view.setUint8(0, 0); // version 0
  view.setUint32(76, width << 16);
  view.setUint32(80, height << 16);
  return makeBox('tkhd', payload);
}

function makeMehdV0(duration: number): Uint8Array {
  const payload = new Uint8Array(8);
  const view = new DataView(payload.buffer);
  view.setUint8(0, 0);
  view.setUint32(4, duration);
  return makeBox('mehd', payload);
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('MP4 metadata container parser & fallback', () => {
  it('parses duration and dimensions from mvhd v0 + tkhd', async () => {
    const ftyp = makeBox('ftyp', asciiBytes('isom\x00\x00\x02\x00isommp41'));
    const trak = makeBox('trak', makeTkhdV0(1080, 1920));
    const moov = makeBox('moov', concatBytes(makeMvhdV0(1000, 14500), trak));
    const mdat = makeBox('mdat', new Uint8Array(64));

    const blob = new Blob([concatBytes(ftyp, moov, mdat)], { type: 'video/mp4' });
    const meta = await parseMp4ContainerMetadata(blob);

    expect(meta).toEqual({ duration: 14.5, width: 1080, height: 1920 });
  });

  it('finds moov placed after mdat', async () => {
    const ftyp = makeBox('ftyp', asciiBytes('mp42\x00\x00\x00\x00mp42isom'));
    const mdat = makeBox('mdat', new Uint8Array(4096));
    const moov = makeBox('moov', makeMvhdV1(600, 5400));

    const blob = new Blob([concatBytes(ftyp, mdat, moov)], { type: 'video/mp4' });
    const meta = await parseMp4ContainerMetadata(blob);

    expect(meta).toEqual({ duration: 9, width: undefined, height: undefined });
  });

  it('parses fragmented MP4 duration from mvex -> mehd when mvhd duration is 0', async () => {
    const ftyp = makeBox('ftyp', asciiBytes('iso5\x00\x00\x02\x00iso5mp41'));
    const mvex = makeBox('mvex', makeMehdV0(12000));
    const moov = makeBox('moov', concatBytes(makeMvhdV0(1000, 0), mvex));

    const blob = new Blob([concatBytes(ftyp, moov)], { type: 'video/mp4' });
    const meta = await parseMp4ContainerMetadata(blob);

    expect(meta).toEqual({ duration: 12, width: undefined, height: undefined });
  });

  it('returns null for corrupt or non-MP4 data', async () => {
    const junk = new Uint8Array(new ArrayBuffer(16));
    junk.set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]);
    const blob = new Blob([junk], {
      type: 'video/mp4',
    });
    const meta = await parseMp4ContainerMetadata(blob);
    expect(meta).toBeNull();
  });

  it('falls back to MP4 container metadata when HTML5 video element emits error', async () => {
    const ftyp = makeBox('ftyp', asciiBytes('isom\x00\x00\x02\x00hvc1isom'));
    const moov = makeBox('moov', makeMvhdV0(1000, 11000));
    const blob = new Blob([concatBytes(ftyp, moov)], { type: 'video/mp4' });

    const listeners = new Map<string, Set<() => void>>();
    const mockVideo = {
      preload: '',
      muted: false,
      playsInline: false,
      duration: Number.NaN,
      videoWidth: 0,
      videoHeight: 0,
      addEventListener: (event: string, cb: () => void) => {
        if (!listeners.has(event)) listeners.set(event, new Set());
        listeners.get(event)!.add(cb);
      },
      removeEventListener: (event: string, cb: () => void) => {
        listeners.get(event)?.delete(cb);
      },
      removeAttribute: vi.fn(),
      set src(_val: string) {},
      load: () => {
        queueMicrotask(() => {
          listeners.get('error')?.forEach((cb) => cb());
        });
      },
    };

    vi.stubGlobal('document', {
      createElement: () => mockVideo,
    });
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-video');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});

    const result = await readVideoMetadata(blob);
    expect(result).toEqual({
      duration: 11,
      width: undefined,
      height: undefined,
      playableInBrowser: false,
      source: 'mp4-container',
    });
  });
});

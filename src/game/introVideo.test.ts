import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  OFFICIAL_INTRO_VIDEO_PATH,
  PLAY_INTRO_STORAGE_KEY,
  checkIntroVideoAvailable,
  loadPlayIntroPreference,
  savePlayIntroPreference,
  shouldPlayIntroOnLaunch,
  type StorageLike,
} from './introVideo';

function createMemoryStorage(initial: Record<string, string> = {}): StorageLike {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  };
}

describe('Official Uploaded Intro Video Asset', () => {
  it('exists on disk at public/assets/aistudio/lv__20261211105939_3df3cf98.mp4 with valid MP4 header', () => {
    const diskPath = path.resolve(process.cwd(), 'public', OFFICIAL_INTRO_VIDEO_PATH.replace(/^\//, ''));
    assert.equal(fs.existsSync(diskPath), true, `Expected intro video at ${diskPath}`);
    const stat = fs.statSync(diskPath);
    assert.ok(stat.size > 1_000_000, `Expected full-quality MP4 (>1MB), got ${stat.size} bytes`);

    const header = Buffer.alloc(16);
    const fd = fs.openSync(diskPath, 'r');
    try {
      fs.readSync(fd, header, 0, 16, 0);
    } finally {
      fs.closeSync(fd);
    }
    assert.equal(header.subarray(4, 8).toString('ascii'), 'ftyp', 'Expected ISO MP4 ftyp box');
  });
});

describe('Intro Video Preferences & Launch Gate', () => {
  it('defaults Play Intro to ON on first launch when no saved preference exists', () => {
    const storage = createMemoryStorage();
    assert.equal(loadPlayIntroPreference(storage), true);
    assert.equal(
      shouldPlayIntroOnLaunch({
        enabled: loadPlayIntroPreference(storage),
        isAutostart: false,
        alreadyPlayedInSession: false,
      }),
      true
    );
  });

  it('persists disabling Play Intro (OFF) and skips intro on future launches', () => {
    const storage = createMemoryStorage();
    savePlayIntroPreference(false, storage);
    assert.equal(storage.getItem(PLAY_INTRO_STORAGE_KEY), '0');
    assert.equal(loadPlayIntroPreference(storage), false);
    assert.equal(
      shouldPlayIntroOnLaunch({
        enabled: loadPlayIntroPreference(storage),
        isAutostart: false,
        alreadyPlayedInSession: false,
      }),
      false
    );
  });

  it('supports re-enabling Play Intro (ON) after disabling it', () => {
    const storage = createMemoryStorage({ [PLAY_INTRO_STORAGE_KEY]: '0' });
    assert.equal(loadPlayIntroPreference(storage), false);
    savePlayIntroPreference(true, storage);
    assert.equal(storage.getItem(PLAY_INTRO_STORAGE_KEY), '1');
    assert.equal(loadPlayIntroPreference(storage), true);
    assert.equal(
      shouldPlayIntroOnLaunch({
        enabled: loadPlayIntroPreference(storage),
        isAutostart: false,
        alreadyPlayedInSession: false,
      }),
      true
    );
  });

  it('never replays the intro during the same launch session or when autostart is enabled', () => {
    assert.equal(
      shouldPlayIntroOnLaunch({
        enabled: true,
        isAutostart: false,
        alreadyPlayedInSession: true,
      }),
      false
    );
    assert.equal(
      shouldPlayIntroOnLaunch({
        enabled: true,
        isAutostart: true,
        alreadyPlayedInSession: false,
      }),
      false
    );
  });
});

describe('Intro Video Asset Availability & Graceful Fallback', () => {
  it('rejects SPA HTML fallback responses and 404s cleanly', async () => {
    const htmlFallbackFetch = (async () =>
      new Response('<!doctype html><html></html>', {
        status: 200,
        headers: { 'content-type': 'text/html; charset=utf-8' },
      })) as typeof fetch;

    const missingCheck = await checkIntroVideoAvailable(
      OFFICIAL_INTRO_VIDEO_PATH,
      htmlFallbackFetch
    );
    assert.equal(missingCheck.available, false);

    const notFoundFetch = (async () => new Response(null, { status: 404 })) as typeof fetch;
    const notFoundCheck = await checkIntroVideoAvailable(
      OFFICIAL_INTRO_VIDEO_PATH,
      notFoundFetch
    );
    assert.equal(notFoundCheck.available, false);
  });

  it('accepts a valid MP4 HEAD response for streaming playback', async () => {
    const validVideoFetch = (async () =>
      new Response(null, {
        status: 200,
        headers: {
          'content-type': 'video/mp4',
          'content-length': '15728640',
        },
      })) as typeof fetch;

    const result = await checkIntroVideoAvailable(OFFICIAL_INTRO_VIDEO_PATH, validVideoFetch);
    assert.equal(result.available, true);
    assert.equal(result.mimeType, 'video/mp4');
  });
});

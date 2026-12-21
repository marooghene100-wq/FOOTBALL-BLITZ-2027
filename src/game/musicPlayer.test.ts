import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { soundEngine } from './audio';
import {
  DEFAULT_MUSIC_SETTINGS,
  DEFAULT_SOUNDTRACK_ID,
  OFFICIAL_SOUNDTRACKS,
  SharedMusicPlayer,
  extractId3MetadataFromBlob,
  formatMusicTime,
  isSupportedAudioFile,
  isSupportedMediaFile,
  isSupportedVideoFile,
  loadMusicSettings,
  normalizeOfficialTrackId,
  parseAudioFilenameMetadata,
  saveMusicSettings,
} from './musicPlayer';
import { PHONE_MUSIC_TRACKS } from './playerCareerPhoneCatalog';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  };
}

const EXPECTED_TITLES = [
  'NO LIMITS',
  'THIS IS OUR TIME',
  'FROM THE BOTTOM',
  "CAN'T SLOW DOWN",
  'WE OWN THE NIGHT',
];

const EXPECTED_ASSET_BY_TITLE: Record<string, string> = {
  'NO LIMITS': '/assets/aistudio/Stand_Our_Ground_ac1d91d0.mp3',
  'THIS IS OUR TIME': '/assets/aistudio/Under_The_Floodlights_d157e1f5.mp3',
  'FROM THE BOTTOM': '/assets/aistudio/Born_For_The_Moment_a037afba.mp3',
  "CAN'T SLOW DOWN": '/assets/aistudio/Gold_on_the_Floor_3bf06623.mp3',
  'WE OWN THE NIGHT': '/assets/aistudio/The_Final_Whistle_1cbae6bc.mp3',
};

const OLD_TRACK_TITLES = ['The Champions', 'Matchday', 'After Dark', 'The Dream'];
const OLD_TRACK_FILES = [
  'under_the_floodlights__2__7e6e0d57.mp3',
  'patterns_in_the_grain__1__fa927136.mp3',
  'empty_stands_at_midnight__1__8a6afb68.mp3',
  'midnight_observatory__1__9ec5422e.mp3',
];

test('all 5 official Football Blitz 2027 soundtracks exist on disk with exact title-to-file mapping and zero old tracks', () => {
  assert.equal(OFFICIAL_SOUNDTRACKS.length, 5);
  assert.deepEqual(
    OFFICIAL_SOUNDTRACKS.map((t) => t.title),
    EXPECTED_TITLES
  );
  assert.equal(OFFICIAL_SOUNDTRACKS[0].id, DEFAULT_SOUNDTRACK_ID);
  assert.equal(new Set(OFFICIAL_SOUNDTRACKS.map((t) => t.id)).size, 5);
  assert.equal(new Set(OFFICIAL_SOUNDTRACKS.map((t) => t.assetUrl)).size, 5);

  assert.equal(PHONE_MUSIC_TRACKS.length, 5);
  assert.deepEqual(
    PHONE_MUSIC_TRACKS.map((t) => t.title),
    EXPECTED_TITLES
  );

  // Ensure none of the old soundtrack titles or files remain active
  for (const oldTitle of OLD_TRACK_TITLES) {
    assert.ok(!OFFICIAL_SOUNDTRACKS.some((t) => t.title === oldTitle));
    assert.ok(!PHONE_MUSIC_TRACKS.some((t) => t.title === oldTitle));
  }
  for (const oldFile of OLD_TRACK_FILES) {
    const oldDiskPath = path.join(process.cwd(), 'public', 'assets', 'aistudio', oldFile);
    assert.equal(fs.existsSync(oldDiskPath), false, `Old soundtrack file should be removed: ${oldFile}`);
  }

  for (const track of OFFICIAL_SOUNDTRACKS) {
    assert.equal(track.assetUrl, EXPECTED_ASSET_BY_TITLE[track.title]);
    const phoneMatch = PHONE_MUSIC_TRACKS.find((p) => p.id === track.id);
    assert.ok(phoneMatch, `Missing matching phone catalog track for ${track.title}`);
    assert.equal(phoneMatch.assetUrl, track.assetUrl);

    const diskPath = path.join(process.cwd(), 'public', track.assetUrl!.replace(/^\//, ''));
    assert.ok(fs.existsSync(diskPath), `Missing official MP3 file at ${diskPath}`);
    const stat = fs.statSync(diskPath);
    assert.ok(stat.size > 1_000_000, `Expected full-quality MP3 for ${track.title}`);

    // Verify valid ID3 or MPEG sync header
    const fd = fs.openSync(diskPath, 'r');
    const header = Buffer.alloc(4);
    fs.readSync(fd, header, 0, 4, 0);
    fs.closeSync(fd);
    const isId3 = header[0] === 0x49 && header[1] === 0x44 && header[2] === 0x33;
    const isMpegSync = header[0] === 0xff && (header[1] & 0xe0) === 0xe0;
    assert.ok(isId3 || isMpegSync, `${track.title} must have valid MP3/ID3 header`);
  }
});

test('legacy soundtrack track IDs migrate cleanly to the 5 new official tracks', () => {
  assert.equal(normalizeOfficialTrackId('the-champions'), 'no-limits');
  assert.equal(normalizeOfficialTrackId('trk_champions'), 'no-limits');
  assert.equal(normalizeOfficialTrackId('matchday'), 'cant-slow-down');
  assert.equal(normalizeOfficialTrackId('trk_tunnel'), 'cant-slow-down');
  assert.equal(normalizeOfficialTrackId('after-dark'), 'we-own-the-night');
  assert.equal(normalizeOfficialTrackId('the-dream'), 'from-the-bottom');
  assert.equal(normalizeOfficialTrackId('trk_recovery'), 'from-the-bottom');
  assert.equal(normalizeOfficialTrackId('unknown_old_id'), DEFAULT_SOUNDTRACK_ID);
  assert.equal(normalizeOfficialTrackId('this-is-our-time'), 'this-is-our-time');
  assert.equal(normalizeOfficialTrackId('custom_123'), 'custom_123');
});

test('audio settings persist musicEnabled, musicVolume, SFX volume, playbackMode, selectedTrackId, and favourites', () => {
  const storage = createMemoryStorage();
  const initial = loadMusicSettings(storage);
  assert.deepEqual(initial, DEFAULT_MUSIC_SETTINGS);
  assert.equal(initial.musicEnabled, true);
  assert.equal(initial.playbackMode, 'shuffle');
  assert.equal(initial.playMusicInMatches, false);

  const custom = {
    ...initial,
    selectedTrackId: 'we-own-the-night',
    musicEnabled: false,
    musicVolume: 0.42,
    sfxVolume: 0.91,
    playMusicInMatches: true, // must be forced false to keep active matches dedicated to stadium audio
    continueMusicWhenPaused: true,
    showInMatchMusicButton: true,
    favouriteTrackIds: ['no-limits', 'from-the-bottom'],
    playbackMode: 'loop-playlist' as const,
  };
  saveMusicSettings(custom, storage);

  const reloaded = loadMusicSettings(storage);
  assert.equal(reloaded.selectedTrackId, 'we-own-the-night');
  assert.equal(reloaded.musicEnabled, false);
  assert.equal(reloaded.musicVolume, 0.42);
  assert.equal(reloaded.sfxVolume, 0.91);
  assert.equal(reloaded.playMusicInMatches, false);
  assert.equal(reloaded.continueMusicWhenPaused, false);
  assert.equal(reloaded.showInMatchMusicButton, false);
  assert.deepEqual(reloaded.favouriteTrackIds, ['no-limits', 'from-the-bottom']);
  assert.equal(reloaded.playbackMode, 'loop-playlist');
});

test('random rotation plays all 5 songs naturally without ever repeating the same song consecutively', async () => {
  const storage = createMemoryStorage();
  const player = new SharedMusicPlayer(storage);
  player.syncSceneContext('title');
  await new Promise((r) => setTimeout(r, 10));

  assert.equal(player.getSnapshot().settings.playbackMode, 'shuffle');
  const seenIds = new Set<string>([player.getCurrentTrack().id]);
  let prevId = player.getCurrentTrack().id;

  // Simulate 50 natural song endings in shuffle mode
  for (let i = 0; i < 50; i += 1) {
    await player.handleTrackEnded();
    const currentId = player.getCurrentTrack().id;
    assert.notEqual(
      currentId,
      prevId,
      `Shuffle rotation repeated track "${currentId}" consecutively on transition #${i + 1}`
    );
    assert.equal(player.getSnapshot().isPlaying, true);
    seenIds.add(currentId);
    prevId = currentId;
  }

  // Every single one of the 5 official tracks must have played
  assert.equal(seenIds.size, 5);
  for (const track of OFFICIAL_SOUNDTRACKS) {
    assert.ok(seenIds.has(track.id), `Track ${track.title} was never visited in rotation`);
  }
});

test('each of the 5 official songs can be selected individually and menu/match/suspension lifecycle works cleanly', async () => {
  const storage = createMemoryStorage();
  const player = new SharedMusicPlayer(storage);

  // Default track must be NO LIMITS
  assert.equal(player.getCurrentTrack().id, 'no-limits');
  assert.equal(player.getCurrentTrack().title, 'NO LIMITS');

  // Must NEVER play during opening intro video
  player.syncSceneContext('intro');
  assert.equal(player.getSnapshot().isPlaying, false);
  assert.equal(player.getSnapshot().pausedByScenePolicy, true);

  // Entering main menu starts soundtrack cleanly
  player.syncSceneContext('title');
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(player.getSnapshot().isPlaying, true);

  // Select and verify each of the 5 songs individually
  for (const track of OFFICIAL_SOUNDTRACKS) {
    await player.selectTrack(track.id, true);
    assert.equal(player.getCurrentTrack().id, track.id);
    assert.equal(player.getCurrentTrack().title, track.title);
    assert.equal(player.getSnapshot().isPlaying, true);
  }

  // Navigating across menu scenes (Team Selection, Career menus) keeps music playing
  player.syncSceneContext('exhibition_setup');
  assert.equal(player.getSnapshot().isPlaying, true);
  player.syncSceneContext('player_career_dashboard');
  assert.equal(player.getSnapshot().isPlaying, true);
  player.syncSceneContext('player_career_prematch');
  assert.equal(player.getSnapshot().isPlaying, true);

  // Entering an active football match MUST stop soundtrack immediately (even if legacy API called)
  player.setPlayMusicInMatches(true);
  assert.equal(player.getSnapshot().settings.playMusicInMatches, false);
  player.syncSceneContext('playing');
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(player.getSnapshot().isPlaying, false);
  assert.equal(player.getSnapshot().pausedByScenePolicy, true);

  // Match pause and full-time screen must also stay silent for soundtrack
  player.syncSceneContext('paused');
  assert.equal(player.getSnapshot().isPlaying, false);
  player.syncSceneContext('gameover');
  assert.equal(player.getSnapshot().isPlaying, false);

  // Returning to menu after match resumes soundtrack cleanly
  player.syncSceneContext('title');
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(player.getSnapshot().isPlaying, true);

  // Mobile / Android app suspension pauses music and resume restores it cleanly
  player.handleVisibilityChange(true);
  assert.equal(player.getSnapshot().isPlaying, false);
  player.handleVisibilityChange(false);
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(player.getSnapshot().isPlaying, true);

  // Music ON/OFF toggle persists across restart
  player.setMusicEnabled(false);
  assert.equal(player.getSnapshot().settings.musicEnabled, false);
  assert.equal(player.getSnapshot().isPlaying, false);

  // Restarting a fresh SharedMusicPlayer from same storage preserves OFF state & volume
  player.setMusicVolume(0.55);
  player.setSfxVolume(0.35);
  assert.equal(soundEngine.getSfxVolume(), 0.35);

  const restarted = new SharedMusicPlayer(storage);
  assert.equal(restarted.getSnapshot().settings.musicEnabled, false);
  assert.equal(restarted.getSnapshot().settings.musicVolume, 0.55);
  assert.equal(restarted.getSnapshot().settings.sfxVolume, 0.35);
  restarted.syncSceneContext('title');
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(restarted.getSnapshot().isPlaying, false);

  // Turning Music back ON resumes menu playback
  restarted.setMusicEnabled(true);
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(restarted.getSnapshot().isPlaying, true);
});

test('filename metadata parser, format validator, and ID3v2 parser work offline', async () => {
  assert.deepEqual(parseAudioFilenameMetadata('Daft_Punk - Harder_Better.mp3'), {
    artist: 'Daft Punk',
    title: 'Harder Better',
  });
  assert.deepEqual(parseAudioFilenameMetadata('stadium_hype_mix_2027.m4a'), {
    artist: 'My Music',
    title: 'stadium hype mix 2027',
  });
  assert.equal(formatMusicTime(185), '3:05');
  assert.equal(formatMusicTime(-1), '0:00');

  assert.equal(isSupportedAudioFile({ name: 'song.mp3', type: 'audio/mpeg', size: 12000 }), true);
  assert.equal(isSupportedAudioFile({ name: 'beat.wav', type: '', size: 4000 }), true);
  assert.equal(isSupportedAudioFile({ name: 'track.m4a', type: '', size: 4000 }), true);
  assert.equal(isSupportedAudioFile({ name: 'empty.mp3', type: 'audio/mpeg', size: 0 }), false);
  assert.equal(isSupportedAudioFile({ name: 'notes.txt', type: 'text/plain', size: 512 }), false);

  // Build synthetic ID3v2.3 header with TIT2 and TPE1 frames
  const titleBytes = Buffer.from('\x03Night Kickoff', 'utf8');
  const artistBytes = Buffer.from('\x03Pitch Crew', 'utf8');
  const frame1 = Buffer.concat([
    Buffer.from('TIT2', 'ascii'),
    Buffer.from([0, 0, 0, titleBytes.length, 0, 0]),
    titleBytes,
  ]);
  const frame2 = Buffer.concat([
    Buffer.from('TPE1', 'ascii'),
    Buffer.from([0, 0, 0, artistBytes.length, 0, 0]),
    artistBytes,
  ]);
  const body = Buffer.concat([frame1, frame2]);
  const id3Header = Buffer.from([
    0x49,
    0x44,
    0x33,
    3,
    0,
    0,
    (body.length >> 21) & 0x7f,
    (body.length >> 14) & 0x7f,
    (body.length >> 7) & 0x7f,
    body.length & 0x7f,
  ]);
  const blob = new Blob([Buffer.concat([id3Header, body])], { type: 'audio/mpeg' });
  const parsed = await extractId3MetadataFromBlob(blob);
  assert.deepEqual(parsed, { title: 'Night Kickoff', artist: 'Pitch Crew' });
});

test('custom imported audio and video audio offline playback still works alongside the 5 official tracks', async () => {
  assert.equal(isSupportedVideoFile({ name: 'anthem_clip.mp4', type: 'video/mp4', size: 24000 }), true);
  assert.equal(isSupportedVideoFile({ name: 'concert.mov', type: '', size: 12000 }), true);
  assert.equal(isSupportedVideoFile({ name: 'song.mp3', type: 'audio/mpeg', size: 12000 }), false);
  assert.equal(isSupportedMediaFile({ name: 'anthem_clip.mp4', type: 'video/mp4', size: 24000 }), true);
  assert.equal(isSupportedMediaFile({ name: 'notes.txt', type: 'text/plain', size: 100 }), false);

  const storage = createMemoryStorage();
  const player = new SharedMusicPlayer(storage);
  player.syncSceneContext('title');

  const validFile = new File([new Uint8Array([0xff, 0xfb, 0x90, 0x00, 1, 2, 3])], 'Club DJ - Tunnel Mix.mp3', {
    type: 'audio/mpeg',
  });
  const invalidFile = new File([new Uint8Array([1, 2, 3])], 'readme.pdf', {
    type: 'application/pdf',
  });
  const importRes = await player.importAudioFiles([validFile, invalidFile]);
  assert.equal(importRes.imported.length, 1);
  assert.equal(importRes.skipped.length, 1);

  const videoFile = new File(
    [new Uint8Array([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70])],
    'Matchday_Chants_Live.mp4',
    { type: 'video/mp4' }
  );

  const res = await player.importAudioFiles([videoFile], { autoPlayFirst: true });
  assert.equal(res.imported.length, 1);
  assert.equal(res.skipped.length, 0);

  const videoTrack = res.imported[0];
  assert.equal(videoTrack.mediaKind, 'video');
  assert.equal(videoTrack.artworkTheme, 'video-audio');
  assert.equal(player.getCurrentTrack().id, videoTrack.id);
  assert.equal(player.getSnapshot().isPlaying, true);

  await player.selectTrack('we-own-the-night', true);
  assert.equal(player.getCurrentTrack().id, 'we-own-the-night');
  await player.removeImportedTrack(videoTrack.id);
  await player.removeImportedTrack(importRes.imported[0].id);
  assert.equal(player.getTracksForSection('my-music').length, 0);
});

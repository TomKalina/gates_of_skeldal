import type { MacroSound } from '../game/macros';
import { SND_GFX, type SoundDevice } from './sound-device';
import { decodeWav, type WaveFormat } from './wav';

export const PL_RANDOM = 1;
export const PL_FORWARD = 2;
export const PL_FIRST = 3;

export const CHANNELS = 20;
export const TRACKS = 512;

export const SND_EFF_MAXVOL = 32000;
export const SND_EFF_DESCENT = 8000;

const SD_TRANSPARENT = 0x80;

export interface SoundSample {
  format: WaveFormat;
  data: Uint8Array;
}

export interface SoundMapView {
  sectorCount(): number;
  stepNext(sector: number, dir: number): number;
  sideFlags(sector: number, dir: number): number;
  coord(sector: number): { x: number; y: number; layer: number };
}

interface SndInfo {
  data: MacroSound | null;
  xpos: number;
  ypos: number;
  side: number;
  volume: number;
  sampleBlock: string;
  sector: number;
}

interface SideMapDir {
  distance: number;
  visitCounter: number;
}

const s16 = (v: number): number => (v << 16) >> 16;
const u16 = (v: number): number => v & 0xffff;

const emptyInfo = (): SndInfo => ({ data: null, xpos: 0, ypos: 0, side: 0, volume: 0, sampleBlock: '', sector: 0 });

export function haveLoop(p: MacroSound): boolean {
  return p.startLoop !== p.endLoop;
}

export function calcVolume(x: number, y: number, side: number): number {
  side &= 3;
  x = -x;
  y = -y;
  x += (side === 1 ? 1 : 0) * (x >= 0 ? 1 : 0) - (side === 3 ? 1 : 0) * (x <= 0 ? 1 : 0);
  y += (side === 2 ? 1 : 0) * (y >= 0 ? 1 : 0) - (side === 0 ? 1 : 0) * (y <= 0 ? 1 : 0);
  const ds = Math.abs(x) + Math.abs(y);
  return SND_EFF_MAXVOL - Math.trunc((SND_EFF_DESCENT * 8 * ds) / (8 + ds));
}

export function decodeSample(raw: Uint8Array): SoundSample | null {
  try {
    const wav = decodeWav(raw);
    return { format: wav.format, data: wav.data };
  } catch {
    return null;
  }
}

export class SoundSystem {
  readonly chanState = new Int16Array(CHANNELS).fill(-1);
  readonly trackState = new Int16Array(TRACKS).fill(-1);
  readonly tracks: SndInfo[] = Array.from({ length: TRACKS }, emptyInfo);
  readonly playings: SndInfo[] = Array.from({ length: CHANNELS }, emptyInfo);
  private readonly locks = new Array<string>(32).fill('');
  private soundMap: SideMapDir[][] = [];
  private soundMapCounter = 0;
  private soundEnabled = true;
  private readonly samples = new Map<string, SoundSample | null>();
  curPlaylist: string[] | null = null;
  playlistSize = 0;
  playingTrack = 0;
  remainPlay = 0;
  playListMode = PL_RANDOM;
  map: SoundMapView | null = null;
  view: () => { sector: number; dir: number } = () => ({ sector: 0, dir: 0 });
  rnd: (max: number) => number = (max) => (max <= 0 ? 0 : Math.floor(Math.random() * max));
  musicExists: (name: string) => boolean = () => true;
  private fluteChannelOffset = 0;

  constructor(
    readonly device: SoundDevice,
    private readonly loadRaw: (name: string) => Uint8Array | null,
  ) {
    device.setEndOfSongCallback(() => this.getNextMusicFromPlaylist());
  }

  sample(name: string): SoundSample | null {
    const key = name.toUpperCase();
    let s = this.samples.get(key);
    if (s === undefined) {
      const raw = this.loadRaw(key);
      s = raw ? decodeSample(raw) : null;
      this.samples.set(key, s);
    }
    return s;
  }

  private mapsize(): number {
    return this.map?.sectorCount() ?? 0;
  }

  initTracks(): void {
    for (let i = 0; i < TRACKS; i++) this.tracks[i] = emptyInfo();
    for (let i = 0; i < CHANNELS; i++) this.playings[i] = emptyInfo();
    this.chanState.fill(-1);
    this.trackState.fill(-1);
    this.locks.fill('');
  }

  findFreeChannel(stamp: number): number {
    let j = 0;
    if (stamp) for (let i = 0; i < CHANNELS; i++) if (this.chanState[i] === stamp) return i;
    let minvol = 0xffff;
    for (let i = 0; i < CHANNELS; i++) {
      if (!this.device.getChannelState(i)) return i;
      const [left, right] = this.device.getChannelVolume(i);
      let mid = Math.trunc((left + right) / 2);
      if (this.playings[i]!.side < 0) mid *= 2;
      if (mid < minvol) {
        minvol = mid;
        j = i;
      }
    }
    return j;
  }

  releaseChannel(channel: number): void {
    const i = this.chanState[channel]!;
    if (i === -1) return;
    this.device.muteChannel(channel);
    this.chanState[channel] = -1;
    this.trackState[i] = -1;
  }

  setChannelVolumeFromSector(channel: number, soundSourceSector: number, soundSourceSide: number, listenerSector: number, listenerDirection: number, volume: number): boolean {
    const maxvolume = 32768;
    volume = Math.trunc((255 * volume) / 100);
    let left = maxvolume;
    let right = maxvolume;
    if (soundSourceSector > this.mapsize()) return false;
    if (soundSourceSector < 0 || soundSourceSector === listenerSector) {
      if (soundSourceSide >= 0) {
        const ddf = (soundSourceSide + 4 - listenerDirection) & 3;
        if (ddf === 1) {
          left = maxvolume / 4;
          right = maxvolume;
        } else if (ddf === 3) {
          left = maxvolume;
          right = maxvolume / 4;
        }
      }
    } else {
      const p = this.soundMap[soundSourceSector];
      left = 0;
      right = 0;
      for (let i = 0; i < 4; i++) {
        const part = p?.[i];
        if (part && part.visitCounter === this.soundMapCounter) {
          const dist = part.distance;
          if (!dist) return true;
          const inc = Math.trunc(maxvolume / (dist * dist));
          if (i === 1) right += inc;
          else if (i === 3) left += inc;
          else {
            left += inc;
            right += inc;
          }
        }
      }
    }
    left = (left * volume) >> 8;
    right = (right * volume) >> 8;
    if (left > maxvolume) left = maxvolume;
    if (right > maxvolume) right = maxvolume;
    if (left === 0 && right === 0) return false;
    this.device.setChannelVolume(channel, left, right);
    return true;
  }

  playEffekt(_x: number, _y: number, xd: number, yd: number, sector: number, side: number, p: MacroSound): void {
    if (!this.soundEnabled) return;
    const chan = this.findFreeChannel(p.soundid);
    this.releaseChannel(chan);
    const track = this.tracks[p.soundid]!;
    track.data = p;
    track.xpos = s16(xd);
    track.ypos = s16(yd);
    track.side = s16(side);
    track.sector = u16(sector);
    this.trackState[p.soundid] = -1;
    if (p.bit16 & 0x8) {
      const vol = Math.trunc((SND_EFF_MAXVOL * p.volume) / 100);
      if (this.rnd(100) > 50) this.device.setChannelVolume(chan, this.rnd(vol), vol);
      else this.device.setChannelVolume(chan, vol, this.rnd(vol));
    } else if (!this.setChannelVolumeFromSector(chan, sector, side, this.view().sector, this.view().dir, p.volume)) return;
    const block = this.sample(p.filename);
    const data = block ? block.data.subarray(Math.min(Math.max(p.offset, 0), block.data.length)) : new Uint8Array(0);
    this.device.playSample(chan, data, p.endLoop - p.offset, p.startLoop - p.offset, p.freq, 1 + (p.bit16 & 1));
    const pl = this.playings[chan]!;
    pl.data = p;
    pl.xpos = s16(xd);
    pl.ypos = s16(yd);
    pl.sector = u16(sector);
    pl.side = s16(side);
    pl.volume = u16(p.volume);
    pl.sampleBlock = p.filename.toUpperCase();
    this.chanState[chan] = p.soundid;
    this.trackState[p.soundid] = chan;
  }

  private buildDungeonSoundMapInDir(sector: number, side: number, position: number, counter: number): void {
    const map = this.map!;
    const mapsize = this.mapsize();
    if (map.stepNext(sector, side) === 0 || !(map.sideFlags(sector, side) & SD_TRANSPARENT)) return;
    const queue: { from: number; to: number }[] = new Array<{ from: number; to: number }>(128);
    let qbeg = 0;
    let qend = 0;
    queue[qend] = { from: sector, to: map.stepNext(sector, side) };
    qend++;
    while (qbeg !== qend) {
      const item = queue[qbeg % 128]!;
      const cursect = item.to;
      const fromsect = item.from;
      qbeg++;
      const cur = this.soundMap[cursect]?.[position];
      if (cur && cur.visitCounter !== counter) {
        cur.visitCounter = counter;
        const d = (cur.distance = (this.soundMap[fromsect]![position]!.distance + 1) >>> 0);
        if (d < 32) {
          for (let i = 0; i < 4; i++) {
            const nx = map.stepNext(cursect, i);
            if (nx && nx < mapsize && map.sideFlags(cursect, i) & SD_TRANSPARENT) {
              if (this.soundMap[nx]![position]!.visitCounter !== counter) {
                queue[qend % 128] = { from: cursect, to: nx };
                qend++;
              }
            }
          }
        }
      }
    }
  }

  buildDungeonSoundMap(sector: number, side: number): void {
    const mapsize = this.mapsize();
    if (mapsize !== this.soundMap.length) {
      this.soundMap = Array.from({ length: mapsize }, () => Array.from({ length: 4 }, () => ({ distance: 0, visitCounter: 0 })));
    }
    const counter = ++this.soundMapCounter;
    if (sector > mapsize) return;
    const here = this.soundMap[sector];
    if (here) for (let i = 0; i < 4; i++) {
      here[i]!.distance = 0;
      here[i]!.visitCounter = counter;
    }
    this.buildDungeonSoundMapInDir(sector, side, 0, counter);
    this.buildDungeonSoundMapInDir(sector, (side + 1) & 3, 1, counter);
    this.buildDungeonSoundMapInDir(sector, (side + 2) & 3, 2, counter);
    this.buildDungeonSoundMapInDir(sector, (side + 3) & 3, 3, counter);
  }

  soundMapDistance(sector: number, position: number): number | null {
    const part = this.soundMap[sector]?.[position];
    return part && part.visitCounter === this.soundMapCounter ? part.distance : null;
  }

  recalcVolumes(sector: number, side: number): void {
    if (!this.map || sector >= this.mapsize()) return;
    this.buildDungeonSoundMap(sector, side);
    const { x: newx, y: newy } = this.map.coord(sector);
    for (let i = 0; i < CHANNELS; i++) {
      const pl = this.playings[i]!;
      const volume = pl.volume;
      if (this.chanState[i]! >= 0 && pl.side >= 0) {
        this.setChannelVolumeFromSector(i, pl.sector, pl.side, sector, side, volume);
        if (!this.device.getChannelState(i)) this.releaseChannel(i);
      } else {
        const v = Math.trunc((SND_EFF_MAXVOL * volume) / 100);
        this.device.setChannelVolume(i, v, v);
      }
    }
    for (let i = 1; i < TRACKS; i++) {
      const t = this.tracks[i]!;
      if (this.trackState[i]! < 0 && t.data !== null) {
        if (t.side < 0) {
          if (haveLoop(t.data)) this.playEffekt(0, 0, 0, 0, -1, -1, t.data);
        } else if (calcVolume(newx - t.xpos, newy - t.ypos, t.side) > 0) {
          if (haveLoop(t.data)) this.playEffekt(newx, newy, t.xpos, t.ypos, t.sector, t.side, t.data);
        }
      }
    }
  }

  prefetchMusic(group: string, playlists: readonly (string | null | undefined)[]): Promise<void> {
    const loader = this.device.musicLoader;
    if (!loader?.prefetch) return Promise.resolve();
    return loader.prefetch(group, [...new Set(playlists.flatMap(playlistTracks))]);
  }

  createPlaylist(playlist: string | null | undefined): void {
    this.curPlaylist = null;
    if (playlist == null || !playlist.length) return;
    let c = 0;
    while (c < playlist.length && playlist[c] === ' ') c++;
    const mode = (/^\S*/.exec(playlist.slice(c).replace(/^\s+/, ''))?.[0] ?? '').toUpperCase();
    let shift = true;
    if (mode === 'RANDOM') this.playListMode = PL_RANDOM;
    else if (mode === 'FORWARD') this.playListMode = PL_FORWARD;
    else if (mode === 'FIRST') this.playListMode = PL_FIRST;
    else shift = false;
    if (shift) c += mode.length;
    else this.playListMode = PL_RANDOM;
    while (c < playlist.length && playlist[c] === ' ') c++;
    const rest = playlist.slice(c);
    if (!rest.length) return;
    const names = rest.split(' ');
    this.playlistSize = names.length;
    this.curPlaylist = names.map((n) => `!${n}`);
    if (this.playListMode === PL_FIRST) {
      this.curPlaylist[0] = ` ${this.curPlaylist[0]!.slice(1)}`;
      this.remainPlay = 1;
      this.playListMode = PL_RANDOM;
    } else this.remainPlay = 0;
    this.playingTrack = -1;
  }

  getNextMusicFromPlaylist(): string | null {
    const list = this.curPlaylist;
    if (list === null) return null;
    const mark = (i: number, ch: string): void => {
      list[i] = ch + list[i]!.slice(1);
    };
    if (!this.remainPlay) for (let i = 0; i < list.length; i++, this.remainPlay++) mark(i, ' ');
    let step = this.playListMode === PL_RANDOM ? this.rnd(this.playlistSize) + 1 : 1;
    if (!list.some((n) => n[0] === ' ')) return null;
    let i = this.playingTrack;
    do {
      i++;
      if (i >= list.length) i = 0;
      if (list[i]![0] === ' ') step--;
    } while (step);
    this.playingTrack = i;
    const name = list[i]!.slice(1);
    if (!this.musicExists(name)) return null;
    mark(i, '!');
    this.remainPlay--;
    return name;
  }

  purgePlaylist(): void {
    this.curPlaylist = null;
  }

  changeMusic(name: string | null): void {
    this.device.changeMusic(name);
  }

  playSampleAtSector(sample: string, listener: number, source: number, track: number, loop: boolean): void {
    if (!this.soundEnabled || !this.map) return;
    const mapsize = this.mapsize();
    if (listener < 0 || listener >= mapsize || this.map.coord(listener).layer !== this.map.coord(source).layer) return;
    if (source < 0 || source >= mapsize) return;
    const { x: xd, y: yd } = this.map.coord(source);
    const chan = this.findFreeChannel(track);
    const oldtrack = this.trackState[track]!;
    if (!track || oldtrack === -1) this.releaseChannel(chan);
    if (!this.setChannelVolumeFromSector(chan, source, -1, listener, -1, 100)) return;
    const pl = this.playings[chan]!;
    if (!track || oldtrack === -1) {
      const s = this.sample(sample);
      if (!s) return;
      const siz = s.data.length;
      this.device.playSample(chan, s.data, siz, loop ? 0 : siz, s.format.freq, s.format.freq !== s.format.bps ? 2 : 1);
      pl.data = null;
    }
    pl.xpos = s16(xd);
    pl.ypos = s16(yd);
    pl.side = s16(this.view().dir);
    pl.volume = 100;
    pl.sampleBlock = sample.toUpperCase();
    pl.sector = u16(source);
    this.chanState[chan] = track;
    this.trackState[track] = chan;
  }

  playSampleAtChannel(sample: string, channel: number, vol: number): void {
    if (!this.soundEnabled) return;
    channel += CHANNELS;
    vol *= Math.trunc(SND_EFF_MAXVOL / 100);
    this.device.setChannelVolume(channel, vol, vol);
    const s = this.sample(sample);
    this.locks[channel] = sample.toUpperCase();
    if (!s) return;
    const siz = s.data.length;
    this.device.playSample(channel, s.data, siz, siz, s.format.freq, s.format.freq !== s.format.bps ? 2 : 1);
  }

  stopTrack(track: number): void {
    const chan = this.trackState[track]!;
    if (chan === -1) return;
    this.device.chanBreakLoop(chan);
  }

  stopTrackFree(track: number): void {
    const chan = this.trackState[track]!;
    if (chan === -1) return;
    this.device.chanBreakLoop(chan);
    this.trackState[track] = -1;
    this.chanState[chan] = 0;
  }

  muteAllTracks(all: boolean): void {
    for (let i = 0; i < CHANNELS; i++) if (this.playings[i]!.side !== -1 || all) this.releaseChannel(i);
  }

  killAllSounds(): void {
    for (let i = 0; i < CHANNELS; i++) this.releaseChannel(i);
    this.locks.fill('');
  }

  testPlaying(track: number): boolean {
    return this.trackState[track] !== -1;
  }

  startPlayFlute(note: number): void {
    const realfrq = 16000 * Math.pow(2, note / 12);
    if (!this.device.checkSndEffect(SND_GFX)) return;
    const s = this.sample('FLETNA.WAV');
    if (!s) return;
    const vol = 50 * Math.trunc(SND_EFF_MAXVOL / 100);
    const ch = 30 + this.fluteChannelOffset;
    this.device.setChannelVolume(ch, vol, vol);
    this.device.playSample(ch, s.data, 0x1665, 0xade, Math.trunc(realfrq + 0.5), 1);
  }

  stopPlayFlute(): void {
    if (!this.device.checkSndEffect(SND_GFX)) return;
    const s = this.sample('FLETNA.WAV');
    const ch = 30 + this.fluteChannelOffset;
    this.device.chanBreakExt(ch, s?.data.length ?? 0);
    this.fluteChannelOffset = (this.fluteChannelOffset + 1) & 7;
  }

  enableSound(enbl: boolean): boolean {
    const save = this.soundEnabled;
    this.soundEnabled = enbl;
    return save;
  }
}

export function playlistTracks(playlist: string | null | undefined): string[] {
  if (playlist == null || !playlist.length) return [];
  let c = 0;
  while (c < playlist.length && playlist[c] === ' ') c++;
  const mode = (/^\S*/.exec(playlist.slice(c).replace(/^\s+/, ''))?.[0] ?? '').toUpperCase();
  if (mode === 'RANDOM' || mode === 'FORWARD' || mode === 'FIRST') c += mode.length;
  while (c < playlist.length && playlist[c] === ' ') c++;
  const rest = playlist.slice(c);
  if (!rest.length) return [];
  return rest.split(' ').filter((n) => n.length > 0);
}

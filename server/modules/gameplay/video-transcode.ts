import { execFile } from 'node:child_process';
import { open } from 'node:fs/promises';
import { promisify } from 'node:util';
import { invalid } from '@server/shared/http';
import { mediaPath } from '@server/shared/media';
import { ffmpeg, ffprobe } from './video-tools';

const run = promisify(execFile);
const limits = { killSignal: 'SIGKILL', maxBuffer: 128 * 1024 } as const;
const tooLong = 'Видео должно длиться не больше минуты.';

// Select the demuxer explicitly. Never let FFmpeg interpret uploads as playlists.
async function container(path: string) {
  const file = await open(path, 'r');
  try {
    const header = Buffer.alloc(1024);
    await file.read(header);
    const brand = header.toString('latin1', 8, 12);
    if (header.toString('latin1', 4, 8) === 'ftyp' && /^(qt  |iso.|mp4.|M4V.|avc1|MSNV|dash)$/i.test(brand)) return 'mov';
    const webmDocType = Buffer.from('4282847765626d', 'hex');
    if (header.readUInt32BE(0) === 0x1a45dfa3 && header.includes(webmDocType)) return 'matroska';
    invalid('Выберите видео MP4, MOV или WebM.');
  } finally {
    await file.close();
  }
}

function input(path: string, format: 'mov' | 'matroska') {
  return ['-v', 'error', '-protocol_whitelist', 'file', '-f', format,
    ...(format === 'mov' ? ['-enable_drefs', '0'] : []), '-max_pixels', '35389440', '-i', path];
}

async function probe(args: string[]) {
  const { stdout } = await run(ffprobe, [...args, '-show_entries',
    'format=duration:stream=codec_type,duration:stream_disposition=attached_pic', '-of', 'json'],
  { ...limits, timeout: 30000 });
  const data: { format: { duration?: string }, streams: {
    codec_type: string, duration?: string, disposition?: { attached_pic?: number }
  }[] } = JSON.parse(stdout);
  const video = data.streams.find(s => s.codec_type === 'video' && !s.disposition?.attached_pic);
  if (!video) invalid('В файле нет видеодорожки.');
  const duration = Math.max(Number(data.format.duration || 0), ...data.streams.map(s => Number(s.duration || 0)));
  return { duration, video: Number(video.duration || 0) };
}

export async function transcodeVideo(sourceKey: string, fileKey: string) {
  const source = mediaPath(sourceKey);
  const args = input(source, await container(source));
  const original = await probe(args);
  if (original.duration > 60) invalid(tooLong);

  const output = mediaPath(fileKey);
  await (await open(output, 'wx', 0o600)).close();
  // Keep the long edge <= 1280 after automatic rotation. A 61s ceiling bounds
  // decoding of WebM streams without metadata and still lets us reject excess.
  const scale = "scale='min(iw,if(gte(iw,ih),1280,720))':'min(ih,if(gte(iw,ih),720,1280))'" +
    ':force_original_aspect_ratio=decrease:force_divisible_by=2';
  await run(ffmpeg, ['-nostdin', '-xerror', '-threads', '2', ...args,
    '-t', '61', '-map', '0:V:0', '-map', '0:a:0?', '-map_metadata', '-1', '-map_chapters', '-1',
    '-vf', 'fps=30,' + scale, '-c:v', 'libx264', '-threads', '2', '-pix_fmt', 'yuv420p',
    '-preset', 'veryfast', '-crf', '23', '-c:a', 'aac', '-b:a', '128k', '-ac', '2',
    '-movflags', '+faststart', '-y', output], { ...limits, timeout: 300000 });
  const encoded = await probe(input(output, 'mov'));
  if (!(encoded.video > 0)) invalid('Не удалось прочитать видео.');
  // Some MP4 muxers round the container up by a millisecond for AAC.
  if (encoded.video > 60 || encoded.duration > 60.001) invalid(tooLong);
  return Math.round(encoded.video * 1000);
}

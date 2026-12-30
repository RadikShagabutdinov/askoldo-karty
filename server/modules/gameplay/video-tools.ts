import { accessSync, constants } from 'node:fs';
import { createRequire } from 'node:module';
import { delimiter, join } from 'node:path';

const require = createRequire(import.meta.url);

function executable(name: 'ffmpeg' | 'ffprobe') {
  for (const directory of (process.env.PATH ?? '').split(delimiter)) {
    if (!directory) continue;
    const path = join(directory, name);
    try {
      accessSync(path, constants.X_OK);
      return path;
    } catch {
      continue;
    }
  }
  if (process.platform === 'darwin' && process.arch === 'arm64') {
    try {
      return require.resolve('@' + name + '-installer/darwin-arm64/' + name);
    } catch {
      // Optional dependencies can be omitted during installation.
    }
  }
  return name;
}

export const ffmpeg = executable('ffmpeg');
export const ffprobe = executable('ffprobe');

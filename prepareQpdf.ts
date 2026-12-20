import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import extract from 'extract-zip';

const version = '12.4.3';
// Official release assets at https://github.com/qpdf/qpdf/releases/tag/v12.4.3
const archives: Record<string, [string, string]> = {
  'win32-x64': ['msvc64', 'ca71e0cf021ba87613d791ac4c5ce735c10b6e21aee3ed1dae40a87f48cb7e30'],
  'win32-arm64': ['msvc-arm64', 'b3dbb3a1e478b3cecdb9d0b35fefc5477e06eb3aeeede91443998c6885dc39b6'],
  'linux-x64': ['bin-linux-x86_64', '03de273657212297dd27d1c7d827e30b181a96dac7f0ce8466f20b38455c1781'],
  'linux-arm64': ['bin-linux-aarch64', '6141a6ab3e94f48de878748981c3a14601f56d504fca972fea642dc17595d67d'],
  'darwin-x64': ['bin-macos-x86_64', '0cb25c87144b084f4b964c032490c89d4af174cd6fde58204194250726f29778'],
  'darwin-arm64': ['bin-macos-arm64', '037bd95c5ebce1fea87ee4da7e4c03a0fa1dd3aba048965e0fd666280154f7bb'],
};

export async function prepareQpdf(platform: string, arch: string): Promise<string> {
  const target = `${platform}-${arch}`;
  if (!archives[target]) throw new Error(`No bundled qpdf for ${target}`);
  const [suffix, digest] = archives[target];
  const name = `qpdf-${version}-${suffix}.zip`;
  const cache = path.resolve('node_modules/.cache/pdfscribbler', target);
  await fs.mkdir(cache, { recursive: true });
  const zip = path.join(cache, name);
  let bytes: Buffer;
  try {
    bytes = await fs.readFile(zip);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    const response = await fetch(`https://github.com/qpdf/qpdf/releases/download/v${version}/${name}`);
    if (!response.ok) throw new Error(`qpdf download failed (HTTP ${response.status})`);
    bytes = Buffer.from(await response.arrayBuffer());
  }
  if (createHash('sha256').update(bytes).digest('hex') !== digest) {
    throw new Error(`Unexpected qpdf checksum. Remove ${zip} and retry.`);
  }
  await fs.writeFile(zip, bytes);

  const stage = await fs.mkdtemp(path.join(cache, 'stage-'));
  const bundle = path.join(cache, 'qpdf');
  try {
    await extract(zip, { dir: stage });
    const runtime = path.join(stage, 'runtime');
    await fs.cp('assets/qpdf', runtime, { recursive: true });
    if (platform === 'win32') {
      const bin = path.join(stage, path.basename(name, '.zip'), 'bin');
      for (const file of await fs.readdir(bin)) {
        if (file === 'qpdf.exe' || file.endsWith('.dll')) {
          await fs.copyFile(path.join(bin, file), path.join(runtime, file));
        }
      }
      await fs.access(path.join(runtime, 'qpdf.exe'));
    } else {
      await fs.mkdir(path.join(runtime, 'bin'));
      await fs.copyFile(path.join(stage, 'bin/qpdf'), path.join(runtime, 'bin/qpdf'));
      await fs.chmod(path.join(runtime, 'bin/qpdf'), 0o755);
      await fs.cp(path.join(stage, 'lib'), path.join(runtime, 'lib'), {
        recursive: true, verbatimSymlinks: true,
      });
    }
    await fs.rm(bundle, { recursive: true, force: true });
    await fs.rename(runtime, bundle);
    return bundle;
  } finally {
    await fs.rm(stage, { recursive: true, force: true });
  }
}

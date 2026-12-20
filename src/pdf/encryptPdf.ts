import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

export async function encryptPdf(bytes: Uint8Array, password: string, executable: string): Promise<Buffer> {
  // qpdf reads one argument per line. Reject control characters and prevent
  // PDF readers silently truncating passwords beyond 127 UTF-8 bytes.
  if (typeof password !== 'string' || !password.trim() ||
      /[\r\n\0]/.test(password) || Buffer.byteLength(password) > 127) {
    throw new Error('Invalid PDF password.');
  }

  // qpdf requires seekable input. Only encrypted output goes to the caller.
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'pdfscribbler-'));
  const input = path.join(dir, 'input.pdf');
  try {
    await fs.writeFile(input, bytes, { mode: 0o600, flag: 'wx' });
    return await new Promise<Buffer>((resolve, reject) => {
      const child = spawn(executable, [input, '--encrypt', '@-', '--bits=256', '--', '-'], {
        windowsHide: true,
        stdio: ['pipe', 'pipe', 'ignore'],
      });
      const chunks: Buffer[] = [];
      child.stdout.on('data', chunk => chunks.push(chunk));
      child.on('error', () => reject(new Error('Could not start bundled qpdf. Reinstall PDF Scribbler.')));
      child.on('close', code => {
        if (code !== 0 || !chunks.length) {
          reject(new Error('Encryption failed. Check the source PDF.'));
          return;
        }
        resolve(Buffer.concat(chunks));
      });
      // Send passwords through stdin so neither is visible in the process list.
      child.stdin.on('error', () => child.kill());
      child.stdin.end([
        `--user-password=${password}`,
        `--owner-password=${randomBytes(32).toString('hex')}`,
        '',
      ].join('\n'));
    });
  } finally {
    await fs.unlink(input).catch(error => {
      if (error.code !== 'ENOENT') throw error;
    });
    await fs.rmdir(dir);
  }
}

import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { spawn, execSync } from 'child_process';
import { chromium } from 'playwright-core';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const BUILD_DIR = path.join(__dirname, 'build');
const OUTPUT_DIR = path.join(__dirname, 'output');
fs.mkdirSync(OUTPUT_DIR, { recursive: true });

const TIMELINE_PATH = path.join(BUILD_DIR, 'timeline.json');
const VOICE_WAV = path.join(BUILD_DIR, 'voiceover.wav');
const BGM_WAV = path.join(BUILD_DIR, 'bgm.wav');
const SCENE_HTML = path.join(__dirname, 'scene.html');
const FINAL_MP4 = path.join(OUTPUT_DIR, 'tiktok_vietlott_dev_demo.mp4');

function getFfmpegExe() {
  return execSync(
    'python -c "import imageio_ffmpeg; print(imageio_ffmpeg.get_ffmpeg_exe())"',
    { encoding: 'utf8' }
  ).trim();
}

function getChromeExe() {
  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error('Could not find Chrome or Edge executable.');
}

async function main() {
  const timeline = JSON.parse(fs.readFileSync(TIMELINE_PATH, 'utf8'));
  const fps = timeline.fps || 30;
  const width = timeline.width || 1080;
  const height = timeline.height || 1920;
  const totalFrames = Math.ceil(timeline.totalDuration * fps);

  const ffmpegExe = getFfmpegExe();
  const chromeExe = getChromeExe();

  console.log(`Starting render: ${width}x${height} @ ${fps}fps, ${totalFrames} frames (${timeline.totalDuration}s)`);

  // Start FFmpeg receiving raw JPEG frames on stdin and mixing voiceover + BGM
  const ffmpegArgs = [
    '-y',
    '-f', 'image2pipe',
    '-vcodec', 'mjpeg',
    '-framerate', String(fps),
    '-i', 'pipe:0',
    '-i', VOICE_WAV,
    '-i', BGM_WAV,
    '-filter_complex',
    // Boost/compress voice cleanly, duck BGM nicely (-16dB), mix & limit
    '[1:a]highpass=f=85,acompressor=threshold=-16dB:ratio=3:attack=5:release=60,volume=1.35[v];' +
    '[2:a]volume=0.22[m];' +
    '[v][m]amix=inputs=2:duration=longest:normalize=0,alimiter=limit=0.95[aout]',
    '-map', '0:v:0',
    '-map', '[aout]',
    '-c:v', 'libx264',
    '-preset', 'medium',
    '-crf', '19',
    '-pix_fmt', 'yuv420p',
    '-c:a', 'aac',
    '-b:a', '192k',
    '-movflags', '+faststart',
    '-shortest',
    FINAL_MP4,
  ];

  const ff = spawn(ffmpegExe, ffmpegArgs, { stdio: ['pipe', 'ignore', 'pipe'] });
  let ffStderr = '';
  ff.stderr.on('data', (d) => { ffStderr += d.toString(); });

  const browser = await chromium.launch({
    executablePath: chromeExe,
    headless: true,
    args: ['--no-sandbox', '--disable-gpu-sandbox', '--font-render-hinting=none'],
  });

  try {
    const context = await browser.newContext({
      viewport: { width, height },
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();
    await page.goto(pathToFileURL(SCENE_HTML).href, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate((tl) => window.initVideo(tl), timeline);

    const cdp = await context.newCDPSession(page);
    const t0 = Date.now();

    // Save 3 preview thumbnails along the way for quick visual inspection
    const previewFrames = new Set([
      Math.floor(fps * 1.5),
      Math.floor(fps * (timeline.scenes[2]?.start + 2.5 || 15)),
      Math.floor(fps * (timeline.scenes[4]?.start + 1.5 || 30)),
    ]);

    for (let f = 0; f < totalFrames; f++) {
      const t = f / fps;
      await page.evaluate((sec) => window.setTime(sec), t);
      const { data } = await cdp.send('Page.captureScreenshot', {
        format: 'jpeg',
        quality: 92,
      });
      const buf = Buffer.from(data, 'base64');

      if (previewFrames.has(f)) {
        fs.writeFileSync(path.join(BUILD_DIR, `preview_f${f}.jpg`), buf);
      }

      if (!ff.stdin.write(buf)) {
        await new Promise((res) => ff.stdin.once('drain', res));
      }

      if ((f + 1) % 150 === 0 || f === totalFrames - 1) {
        const elapsed = ((Date.now() - t0) / 1000).toFixed(1);
        console.log(`Rendered ${f + 1}/${totalFrames} frames (${elapsed}s)`);
      }
    }

    ff.stdin.end();
    await new Promise((resolve, reject) => {
      ff.on('close', (code) => {
        if (code === 0) resolve();
        else reject(new Error(`FFmpeg exited ${code}:\n${ffStderr.slice(-1500)}`));
      });
    });

    const stat = fs.statSync(FINAL_MP4);
    console.log(`VIDEO_DONE path=${FINAL_MP4} sizeMB=${(stat.size / (1024 * 1024)).toFixed(2)}`);
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

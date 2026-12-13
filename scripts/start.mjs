// A stable origin keeps drafts accessible when the user restarts Hugo.
import { exec, spawn } from 'node:child_process';
import { setTimeout as wait } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const base = 'http://127.0.0.1:1313/';
const url = process.argv.includes('--write') ? base + 'studio/' : base;
const cwd = fileURLToPath(new URL('../', import.meta.url));

async function probe() {
  let page;
  try {
    page = await fetch(base + 'studio/', { redirect: 'manual', signal: AbortSignal.timeout(2200) });
  } catch (e) {
    if (e.cause?.code === 'ECONNREFUSED') return false;
    throw e;
  }
  const html = await page.text();
  if (!page.ok || !html.includes('id="published-titles"') || !html.includes('id="pick-post"')) {
    throw new Error('Port 1313 is in use by another site or an older preview. Please stop it first.');
  }
  return true;
}

function open() {
  console.log(url);
  if (process.argv.includes('--no-open')) return;
  // Only the two fixed local URLs above may be passed to the default browser.
  exec('start "" "' + url + '"', { windowsHide: true }, (error) => {
    if (error) console.warn('Open the link above in your browser.');
  });
}

async function launch() {
  if (await probe()) {
    console.log('Using the running blog preview.');
    return open();
  }
  console.log('Starting the blog. Keep this window open while editing. Press Ctrl+C to stop.');
  const server = spawn(
    'hugo',
    [
      'server',
      '--bind',
      '127.0.0.1',
      '--port',
      '1313',
      '--baseURL',
      base,
      '--disableLiveReload',
      '--disableFastRender',
      '--renderToMemory',
    ],
    { cwd, stdio: 'inherit' }
  );
  let failure;
  server.on('error', (error) => {
    failure = error;
  });
  server.on('exit', (code) => {
    if (code) process.exitCode = code;
  });
  try {
    for (let attempt = 0; attempt < 200; attempt++) {
      await wait(150);
      if (failure) throw failure;
      if (server.exitCode !== null) throw new Error('Hugo stopped before the preview was ready.');
      if (await probe()) return open();
    }
    throw new Error('The blog did not start within 30 seconds.');
  } catch (error) {
    server.kill();
    throw error;
  }
}

launch().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});

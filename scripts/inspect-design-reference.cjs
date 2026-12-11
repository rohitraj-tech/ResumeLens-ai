// Optional manual design-reference inspection. This script never runs in automated tests.
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_BROWSER_PATH,
    headless: true
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 900 },
      reducedMotion: 'reduce'
    });
    await page.goto('https://sheryians.com/courses/69aaf85ed2c69a507ba793ad', {
      waitUntil: 'domcontentloaded',
      timeout: 30000
    });
    await page.waitForTimeout(6000);
    await page.screenshot({ path: 'tests/load/results/reference-ui.png', fullPage: false });
    process.stdout.write(
      JSON.stringify({
        title: await page.title(),
        body: (await page.locator('body').innerText()).slice(0, 1200)
      })
    );
  } finally {
    await browser.close();
  }
})().catch((error) => {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
});

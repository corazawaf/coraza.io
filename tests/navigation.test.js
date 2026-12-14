/**
 * Headless browser navigation tests for coraza.io
 *
 * These tests verify that core site functionality works correctly:
 * - Page navigation
 * - Desktop and mobile menus
 * - Language switching
 * - Theme toggling
 * - Dropdown components
 *
 * Prerequisites: Hugo dev server must be running on localhost:1313
 *   $ hugo server --port 1313 --disableLiveReload
 *
 * Run: npm test
 */

const puppeteer = require('puppeteer');

const BASE_URL = process.env.TEST_BASE_URL || 'http://localhost:1313';
let browser;

beforeAll(async () => {
  browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });
}, 30000);

afterAll(async () => {
  if (browser) await browser.close();
});

async function newPage(viewport = { width: 1280, height: 800 }) {
  const page = await browser.newPage();
  await page.setViewport(viewport);
  return page;
}

describe('Page Navigation', () => {
  test('homepage loads successfully', async () => {
    const page = await newPage();
    const response = await page.goto(BASE_URL, { waitUntil: 'networkidle0' });
    expect(response.status()).toBe(200);

    const title = await page.title();
    expect(title).toContain('Coraza');
    await page.close();
  });

  test('docs page loads successfully', async () => {
    const page = await newPage();
    const response = await page.goto(`${BASE_URL}/docs/tutorials/quick-start/`, { waitUntil: 'networkidle0' });
    expect([200, 304]).toContain(response.status());
    await page.close();
  });

  test('navigation links work', async () => {
    const page = await newPage();
    await page.goto(BASE_URL, { waitUntil: 'networkidle0' });

    await Promise.all([
      page.waitForNavigation({ waitUntil: 'networkidle0' }),
      page.click('a[href="/docs/tutorials/quick-start/"]'),
    ]);

    expect(page.url()).toContain('/docs/tutorials/quick-start/');
    await page.close();
  });

  test('no JavaScript errors on homepage', async () => {
    const page = await newPage();
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));
    await page.goto(BASE_URL, { waitUntil: 'networkidle0' });

    expect(errors).toHaveLength(0);
    await page.close();
  });

  test('all scripts load successfully', async () => {
    const page = await newPage();
    const failedScripts = [];
    page.on('requestfailed', (req) => {
      if (req.resourceType() === 'script' && !req.url().includes('livereload')) {
        failedScripts.push(req.url());
      }
    });
    await page.goto(BASE_URL, { waitUntil: 'networkidle0' });

    expect(failedScripts).toHaveLength(0);
    await page.close();
  });
});

describe('Desktop Menu', () => {
  test('language dropdown opens on click', async () => {
    const page = await newPage();
    await page.goto(BASE_URL, { waitUntil: 'networkidle0' });

    const btn = await page.$('#doks-languages');
    expect(btn).not.toBeNull();

    await page.click('#doks-languages');
    await new Promise((r) => setTimeout(r, 300));

    const hasShow = await page.evaluate(() => {
      const menu = document.querySelector('.dropdown-menu[aria-labelledby=doks-languages]');
      return menu?.classList.contains('show');
    });
    expect(hasShow).toBe(true);
    await page.close();
  });

  test('language dropdown closes on second click', async () => {
    const page = await newPage();
    await page.goto(BASE_URL, { waitUntil: 'networkidle0' });

    await page.click('#doks-languages');
    await new Promise((r) => setTimeout(r, 300));
    await page.click('#doks-languages');
    await new Promise((r) => setTimeout(r, 300));

    const hasShow = await page.evaluate(() => {
      const menu = document.querySelector('.dropdown-menu[aria-labelledby=doks-languages]');
      return menu?.classList.contains('show');
    });
    expect(hasShow).toBe(false);
    await page.close();
  });
});

describe('Mobile Menu', () => {
  test('hamburger menu opens offcanvas on mobile', async () => {
    const page = await newPage({ width: 375, height: 812 });
    await page.goto(BASE_URL, { waitUntil: 'networkidle0' });

    const toggler = await page.$('[data-bs-target="#offcanvasNavMain"]');
    expect(toggler).not.toBeNull();

    await toggler.click();
    await new Promise((r) => setTimeout(r, 500));

    const offcanvasVisible = await page.evaluate(() => {
      const offcanvas = document.getElementById('offcanvasNavMain');
      return offcanvas?.classList.contains('show') || offcanvas?.classList.contains('showing');
    });
    expect(offcanvasVisible).toBe(true);
    await page.close();
  });
});

describe('Language Switching', () => {
  test('can switch to Spanish', async () => {
    const page = await newPage();
    await page.goto(BASE_URL, { waitUntil: 'networkidle0' });

    // Open language dropdown
    await page.click('#doks-languages');
    await new Promise((r) => setTimeout(r, 300));

    // Click Spanish link
    const esLink = await page.$('.dropdown-menu[aria-labelledby=doks-languages] a[hreflang="es"]');
    expect(esLink).not.toBeNull();

    await esLink.click();
    await page.waitForNavigation({ waitUntil: 'networkidle0' });

    expect(page.url()).toContain('/es/');
    await page.close();
  });

  test('Spanish homepage loads', async () => {
    const page = await newPage();
    const response = await page.goto(`${BASE_URL}/es/`, { waitUntil: 'networkidle0' });
    expect([200, 304]).toContain(response.status());
    await page.close();
  });
});

describe('Theme Toggle', () => {
  test('theme toggle button exists and switches theme', async () => {
    const page = await newPage();
    await page.goto(BASE_URL, { waitUntil: 'networkidle0' });

    const toggleBtn = await page.$('#buttonColorMode');
    expect(toggleBtn).not.toBeNull();

    const initialTheme = await page.evaluate(() => {
      return document.documentElement.getAttribute('data-bs-theme');
    });

    await toggleBtn.click();
    await new Promise((r) => setTimeout(r, 300));

    const newTheme = await page.evaluate(() => {
      return document.documentElement.getAttribute('data-bs-theme');
    });

    expect(newTheme).not.toBe(initialTheme);
    await page.close();
  });
});

describe('Deploy Anywhere Section', () => {
  test('connector tabs switch code panel content', async () => {
    const page = await newPage();
    await page.goto(BASE_URL, { waitUntil: 'networkidle0' });

    const defaultFilename = await page.evaluate(() => {
      return document.getElementById('cp-filename')?.textContent;
    });
    expect(defaultFilename).toBe('envoy.yaml');

    const caddyTab = await page.evaluateHandle(() => {
      return Array.from(document.querySelectorAll('.connector-tab')).find(
        (el) => el.textContent.includes('Caddy')
      );
    });
    await caddyTab.click();
    await new Promise((r) => setTimeout(r, 200));

    const newFilename = await page.evaluate(() => {
      return document.getElementById('cp-filename')?.textContent;
    });
    expect(newFilename).toBe('Caddyfile');
    await page.close();
  });
});


describe('Documentation navigation and flow', ()=>{
  const CHAIN = [
    '/docs/tutorials/introduction/',
    '/docs/tutorials/quick-start/',
    '/docs/tutorials/coreruleset/',
    '/docs/tutorials/using-plugins/',
    '/docs/seclang/directives/',
    '/docs/seclang/syntax/',
    '/docs/seclang/actions/',
    '/docs/seclang/execution-flow/',
    '/docs/seclang/operators/',
    '/docs/seclang/transformations/',
    '/docs/seclang/variables/',
    '/docs/reference/internals/',
    '/docs/reference/benchmarks/',
    '/docs/reference/body-processing/',
    '/docs/reference/extending/',
  ];

  async function pagerOf(page, path) {
    await page.goto(`${BASE_URL}${path}`, { waitUntil: 'domcontentloaded' });
    return page.evaluate(() => {
      // .page-nav is the pager; .card-nav is the link-card shortcode's wrapper.
      const href = (sel) => document.querySelector(sel)?.getAttribute('href') ?? null;
      return {
        prev: href('.page-nav .card:not(.text-end) a'),
        next: href('.page-nav .card.text-end a'),
      };
    });
  }

  async function expectChain(prefix) {
    const page = await newPage();
    for (let i = 0; i < CHAIN.length; i++) {
      const path = `${prefix}${CHAIN[i]}`;
      const { prev, next } = await pagerOf(page, path);
      // Include the path so a failure names the offending page.
      expect({ path, prev, next }).toEqual({
        path,
        prev: i === 0 ? null : `${prefix}${CHAIN[i - 1]}`,
        next: i === CHAIN.length - 1 ? null : `${prefix}${CHAIN[i + 1]}`,
      });
    }
    await page.close();
  }

  test('navigation flow - Prev and Next navigation', async () => {
    await expectChain('');
  }, 120000);

  test('navigation flow - Prev and Next navigation in Spanish', async () => {
    await expectChain('/es');
  }, 120000);

  test('sidebar lists every docs page in reading order', async () => {
    const page = await newPage();
    await page.goto(`${BASE_URL}${CHAIN[0]}`, { waitUntil: 'networkidle0' });

    const { sections, links } = await page.evaluate(() => ({
      sections: [...new Set(Array.from(
        document.querySelectorAll('nav.section-nav.docs-links details > summary')
      ).map((s) => s.textContent.trim()))],
      links: [...new Set(Array.from(
        document.querySelectorAll('nav.section-nav.docs-links a[href^="/docs/"]')
      ).map((a) => a.getAttribute('href')))],
    }));

    expect(sections).toEqual(['Tutorials', 'Seclang', 'Reference']);
    expect(links).toEqual(CHAIN);
    await page.close();
  }, 30000);
})

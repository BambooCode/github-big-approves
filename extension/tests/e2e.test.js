const puppeteer = require('puppeteer')

const EXTENSION_PATH = './extension'
const PR_URL = 'https://github.com/facebook/react/pulls'
const MAX_PER_PAGE = 25

let browser
beforeEach(async () => {
    browser = await puppeteer.launch({
        // headless: false, // Uncomment this to see test in browser
        args: [
            `--disable-extensions-except=${EXTENSION_PATH}`,
            `--load-extension=${EXTENSION_PATH}`,
            '--no-sandbox',
            '--disable-setuid-sandbox',
        ],
    })
})

afterEach(async () => {
    if (browser?.close) {
        await browser.close()
    }
    browser = undefined
})

test.only('displays status labels for all pull requests', async () => {
    const page = await browser.newPage()

    await page.goto(`${PR_URL}?q=is%3Aopen`)

    await page.waitForSelector('[data-testid="pr-status-label"]', { timeout: 30000 })

    const labels = await page.$$('[data-testid="pr-status-label"]')

    expect(labels.length).toBeGreaterThan(0)
    expect(labels.length).toBeLessThanOrEqual(MAX_PER_PAGE)
})

test('status labels have correct styling', async () => {
    const page = await browser.newPage()

    await page.goto(`${PR_URL}?q=is%3Aopen`)

    await page.waitForSelector('[data-testid="pr-status-label"]', { timeout: 30000 })

    const labelStatuses = await page.$$eval('[data-testid="pr-status-label"]', (labels) =>
        labels.map((label) => ({
            status: label.dataset.status,
            text: label.textContent,
        }))
    )

    for (const { status, text } of labelStatuses) {
        expect(['approved', 'rejected']).toContain(status)
        expect(['Approved', 'Changes requested']).toContain(text)
    }
})

;(async function () {
    'use strict'

    const PROCESSED_FLAG = 'bigApprovesProcessed'
    const LOG_PREFIX = '[BigApproves]'

    async function init() {
        const { repoOwner, repo, section, itemId } = getInfoFromUrl()

        console.log(LOG_PREFIX, 'init', { repoOwner, repo, section, itemId })

        if (itemId || section !== 'pulls') {
            console.log(LOG_PREFIX, 'skipping — not a PR list page')
            return
        }

        await waitAndProcess(repoOwner, repo)
    }

    async function waitAndProcess(owner, repo, maxAttempts = 10) {
        for (let i = 0; i < maxAttempts; i++) {
            const prEntries = findPRsOnPage(owner, repo)
            console.log(LOG_PREFIX, `attempt ${i + 1}/${maxAttempts}: found ${prEntries.length} PRs on page`)

            if (prEntries.length > 0) {
                await processPage(owner, repo, prEntries)
                observePageChanges(owner, repo)
                return
            }

            await sleep(500)
        }

        console.warn(LOG_PREFIX, 'no PRs found after all attempts')
    }

    async function processPage(owner, repo, prEntries) {
        if (!prEntries) prEntries = findPRsOnPage(owner, repo)
        if (prEntries.length === 0) return

        const unprocessed = prEntries.filter(e => !e.row.dataset[PROCESSED_FLAG])
        if (unprocessed.length === 0) return

        const prNumbers = unprocessed.map(e => e.number)
        console.log(LOG_PREFIX, 'fetching review statuses for PRs:', prNumbers)

        let reviewData = null
        try {
            const response = await sendMessage({
                type: 'fetchReviewStatuses',
                owner,
                repo,
                prNumbers,
            })

            console.log(LOG_PREFIX, 'API response:', response)

            if (response && !response.error) {
                reviewData = response.data
            } else if (response && response.error) {
                console.warn(LOG_PREFIX, 'API error:', response.error)
            }
        } catch (err) {
            console.error(LOG_PREFIX, 'sendMessage failed:', err)
        }

        if (!reviewData) {
            console.log(LOG_PREFIX, 'no API data, falling back to DOM scraping')
            fallbackDomScraping()
            return
        }

        for (const { number, row, titleLink } of unprocessed) {
            const decision = reviewData[number]
            let status = null

            if (decision === 'APPROVED') status = 'approved'
            else if (decision === 'CHANGES_REQUESTED') status = 'rejected'

            if (status) {
                row.dataset[PROCESSED_FLAG] = 'true'
                const label = createStatusLabel(status)
                titleLink.after(label)
                console.log(LOG_PREFIX, `PR #${number}: ${status}`)
            }
        }
    }

    function findPRsOnPage(owner, repo) {
        const results = []
        const seen = new Set()
        const allLinks = document.querySelectorAll('a[href*="/pull/"]')

        for (const link of allLinks) {
            const fullUrl = link.href
            const match = fullUrl.match(/\/([^/]+)\/([^/]+)\/pull\/(\d+)\/?$/)
            if (!match) continue

            const [, linkOwner, linkRepo, numStr] = match
            if (linkOwner.toLowerCase() !== owner.toLowerCase()) continue
            if (linkRepo.toLowerCase() !== repo.toLowerCase()) continue

            const number = parseInt(numStr)
            if (seen.has(number)) continue

            const text = link.textContent.trim()
            if (!text || text === `#${number}` || /^\d+$/.test(text)) continue

            seen.add(number)

            const row = link.closest('[id^="issue_"]')
                || link.closest('.Box-row')
                || link.closest('[data-id]')
                || link.parentElement

            results.push({ number, row, titleLink: link })
        }

        return results
    }

    function observePageChanges(owner, repo) {
        let debounceTimer = null
        const observer = new MutationObserver(() => {
            clearTimeout(debounceTimer)
            debounceTimer = setTimeout(() => processPage(owner, repo), 500)
        })

        observer.observe(document.body, {
            childList: true,
            subtree: true,
        })
    }

    function sendMessage(message) {
        return new Promise((resolve, reject) => {
            if (!chrome.runtime || !chrome.runtime.sendMessage) {
                reject(new Error('chrome.runtime.sendMessage not available'))
                return
            }
            chrome.runtime.sendMessage(message, (response) => {
                if (chrome.runtime.lastError) {
                    reject(new Error(chrome.runtime.lastError.message))
                    return
                }
                resolve(response)
            })
        })
    }

    function sleep(ms) {
        return new Promise(r => setTimeout(r, ms))
    }

    // --- Fallback: DOM scraping when no PAT is configured ---

    function fallbackDomScraping() {
        const reviewLinks = document.querySelectorAll('a[href*="#partial-pull-merging"]')
        console.log(LOG_PREFIX, `fallback: found ${reviewLinks.length} review links in DOM`)
        reviewLinks.forEach(link => processReviewLink(link))
    }

    function processReviewLink(link) {
        const container = link.closest('.d-inline-block') || link.parentElement
        if (!container || container.dataset[PROCESSED_FLAG]) return

        const text = link.textContent.trim().toLowerCase()
        const ariaLabel = (link.getAttribute('aria-label') || '').toLowerCase()

        let status = null

        if (text.includes('approved') || ariaLabel.includes('approved')) {
            status = 'approved'
        } else if (text.includes('changes requested') || ariaLabel.includes('requesting changes')) {
            status = 'rejected'
        }

        if (status) {
            container.dataset[PROCESSED_FLAG] = 'true'
            const label = createStatusLabel(status)
            container.innerHTML = ''
            container.appendChild(document.createTextNode(' '))
            container.appendChild(label)
        }
    }

    // --- Shared ---

    function createStatusLabel(status) {
        const label = document.createElement('span')
        label.className = 'pr-status-label'
        label.dataset.status = status
        label.dataset.testid = 'pr-status-label'

        const textMap = {
            approved: 'Approved',
            rejected: 'Changes requested',
        }
        label.textContent = textMap[status] || ''
        return label
    }

    function getInfoFromUrl() {
        const [repoOwner, repo, section, itemId] = window.location.pathname.substr(1).split('/')
        return { repoOwner, repo, section, itemId }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init)
    } else {
        init()
    }
})()

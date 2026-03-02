const LOG_PREFIX = '[BigApproves BG]'

chrome.tabs.onUpdated.addListener(async function (tabId, changeInfo, tab) {
    if (
        changeInfo.status !== 'complete' ||
        !tab ||
        !tab.url ||
        !tab.url.startsWith('https://github.com')
    ) {
        return
    }

    if (tab.url.includes('/pulls')) {
        console.log(LOG_PREFIX, 'injecting into', tab.url)

        chrome.scripting.insertCSS({
            target: { tabId },
            files: ['stylesheet.css'],
        })

        chrome.scripting.executeScript({
            target: { tabId },
            files: ['content.js'],
        })
    }
})

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === 'fetchReviewStatuses') {
        console.log(LOG_PREFIX, 'received fetchReviewStatuses', message)

        handleFetchReviewStatuses(message)
            .then((result) => {
                console.log(LOG_PREFIX, 'sending response', result)
                sendResponse(result)
            })
            .catch((err) => {
                console.error(LOG_PREFIX, 'error:', err)
                sendResponse({ error: err.message })
            })

        return true
    }
})

async function handleFetchReviewStatuses({ owner, repo, prNumbers }) {
    const { githubPat } = await chrome.storage.local.get('githubPat')

    if (!githubPat) {
        console.warn(LOG_PREFIX, 'no PAT configured')
        return { error: 'no_pat' }
    }

    const headers = {
        'Authorization': `bearer ${githubPat}`,
        'Accept': 'application/vnd.github+json',
    }

    const results = await Promise.all(
        prNumbers.map(prNumber => fetchPRReviewStatus(owner, repo, prNumber, headers))
    )

    const data = {}
    for (const { number, status } of results) {
        data[number] = status
    }

    console.log(LOG_PREFIX, 'review data:', data)
    return { data }
}

async function fetchPRReviewStatus(owner, repo, prNumber, headers) {
    const url = `https://api.github.com/repos/${owner}/${repo}/pulls/${prNumber}/reviews`
    console.log(LOG_PREFIX, `fetching reviews for PR #${prNumber}`)

    const response = await fetch(url, { headers })

    if (!response.ok) {
        console.warn(LOG_PREFIX, `PR #${prNumber}: API ${response.status}`)
        return { number: prNumber, status: null }
    }

    const reviews = await response.json()

    const latestByUser = {}
    for (const review of reviews) {
        if (!review.user || !review.state) continue
        if (review.state === 'COMMENTED' || review.state === 'PENDING') continue

        const userId = review.user.id
        const existing = latestByUser[userId]
        if (!existing || new Date(review.submitted_at) > new Date(existing.submitted_at)) {
            latestByUser[userId] = review
        }
    }

    const latestStates = Object.values(latestByUser).map(r => r.state)

    let status = null
    if (latestStates.includes('CHANGES_REQUESTED')) {
        status = 'CHANGES_REQUESTED'
    } else if (latestStates.includes('APPROVED')) {
        status = 'APPROVED'
    }

    console.log(LOG_PREFIX, `PR #${prNumber}: ${latestStates.join(', ')} → ${status}`)
    return { number: prNumber, status }
}

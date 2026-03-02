const patInput = document.getElementById('pat-input')
const saveBtn = document.getElementById('save-btn')
const removeBtn = document.getElementById('remove-btn')
const statusMsg = document.getElementById('status-msg')

function showStatus(message, type) {
    statusMsg.textContent = message
    statusMsg.className = `status-msg ${type}`
    if (type !== 'info') {
        setTimeout(() => { statusMsg.textContent = '' }, 3000)
    }
}

chrome.storage.local.get('githubPat', ({ githubPat }) => {
    if (githubPat) {
        patInput.value = '•'.repeat(20)
        patInput.dataset.saved = 'true'
        showStatus('Token configured', 'info')
    }
})

patInput.addEventListener('focus', () => {
    if (patInput.dataset.saved === 'true') {
        patInput.value = ''
        delete patInput.dataset.saved
    }
})

saveBtn.addEventListener('click', async () => {
    const pat = patInput.value.trim()
    if (!pat || pat === '•'.repeat(20)) {
        showStatus('Please enter a valid token', 'error')
        return
    }

    try {
        const response = await fetch('https://api.github.com/user', {
            headers: { 'Authorization': `bearer ${pat}` }
        })

        if (!response.ok) {
            showStatus('Invalid token — could not authenticate', 'error')
            return
        }

        chrome.storage.local.set({ githubPat: pat }, () => {
            patInput.value = '•'.repeat(20)
            patInput.dataset.saved = 'true'
            showStatus('Token saved successfully', 'success')
        })
    } catch {
        showStatus('Could not verify token — check your connection', 'error')
    }
})

removeBtn.addEventListener('click', () => {
    chrome.storage.local.remove('githubPat', () => {
        patInput.value = ''
        delete patInput.dataset.saved
        showStatus('Token removed', 'success')
    })
})

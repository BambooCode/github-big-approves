# Github Big Approves

> Quickly see which PRs are approved or need changes — right from the list.

Chrome extension that displays **Approved** and **Changes requested** labels next to pull request titles in GitHub PR lists.

<img src="images/processed-PR-list.png" width="800">

## Getting Started

### Chrome extension

1. Install the extension from the Chrome Web Store (or load it manually as an unpacked extension).

2. Go to the extension options (right click the icon → **Options**) and add your **GitHub Personal Access Token**.

   The token is needed to fetch review statuses via the GitHub API. Generate one at [github.com/settings/tokens](https://github.com/settings/tokens) with the **repo** scope.

3. Go to any GitHub repo's Pull Requests page.
   For example, [github.com/facebook/react/pulls](https://github.com/facebook/react/pulls).
   You should see status labels next to each PR title:

   - **Approved** (green) — at least one reviewer approved and no one requested changes
   - **Changes requested** (red) — at least one reviewer requested changes

### How it works

For each PR visible on the page, the extension calls the GitHub REST API (`/repos/{owner}/{repo}/pulls/{number}/reviews`) to get the review statuses. It groups reviews by reviewer, takes the latest from each, and determines the overall status.

If no PAT is configured, it falls back to scraping the review status from the DOM (less reliable).

## Configuration

Right click the extension icon and select **Options** to:

- Add or update your GitHub Personal Access Token
- Remove a previously saved token

The token is stored locally in your browser and never shared.

## Author

-   **jfrutos**

import { execSync, execFileSync } from 'child_process';

// GitHub owner (user/org) + repo slug: `owner/name`. Owner allows
// alphanumerics and interior hyphens; repo names also allow . _ -.
const GITHUB_SLUG_RE = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?\/[A-Za-z0-9._-]{1,100}$/;

export function isValidGitHubRepoSlug(slug) {
    return typeof slug === 'string' && GITHUB_SLUG_RE.test(slug.trim());
}

// Extracts `owner/name` from https (with or without userinfo, as CI
// checkouts embed tokens, and optional ports), ssh:// (optional port),
// and scp-like remote URLs. Anything else (non-GitHub hosts, malformed
// input) yields null.
const REMOTE_URL_RE = /^(?:https?:\/\/(?:[^@/\s]+@)?github\.com(?::\d+)?\/|ssh:\/\/git@github\.com(?::\d+)?\/|git@github\.com:)([^/\s]+)\/([^/\s]+?)(?:\.git)?\/?$/i;

export function parseGitHubRepoFromUrl(url) {
    if (typeof url !== 'string') return null;
    const match = url.trim().match(REMOTE_URL_RE);
    if (!match) return null;
    const slug = `${match[1]}/${match[2]}`;
    return isValidGitHubRepoSlug(slug) ? slug : null;
}

// Reads the GitHub `owner/name` from the origin remote. Never throws:
// missing git, non-repos, missing remotes, and non-GitHub hosts all
// yield null (the caller falls back to prompting or the open trust).
export function readGitHubRepoFromRemote(cwd = process.cwd(), execImpl = execSync) {
    let url;
    try {
        url = execImpl('git remote get-url origin', { cwd, stdio: 'pipe' }).toString().trim();
    } catch {
        return null;
    }
    return parseGitHubRepoFromUrl(url);
}

// Runs one git query, mapping exit codes to answers. Never throws:
// exit 0 is true, exit 1 is a clean false (no match), anything else
// (missing git, non-repos) is null (unknown — the caller picks the
// conservative branch).
// Security: paths arriving here come from directory listings (attacker
// plantable via any repo file), so git ALWAYS runs via argv, never a
// shell string — JSON quoting does not neutralize $()/backticks.
function gitQuery(args, cwd, execImpl) {
    const run = execImpl ?? execFileSync;
    try {
        run('git', args, { cwd, stdio: 'pipe' });
        return true;
    } catch (error) {
        if (error && error.status === 1) return false;
        return null;
    }
}

// Whether a repo-relative path is tracked by git (shared via clones
// regardless of ignore rules). Tri-state, never throws. Pass an
// execImpl to stub git in tests; null uses the real binary.
export function isTrackedByGit(relPath, cwd = process.cwd(), execImpl = null) {
    return gitQuery(['ls-files', '--error-unmatch', '--', relPath], cwd, execImpl);
}

// Whether a repo-relative path is gitignored. Tri-state, never
// throws. Note ejected trees negate the grada rules, so ignored
// and tracked are checked independently, never assumed.
export function isIgnoredByGit(relPath, cwd = process.cwd(), execImpl = null) {
    return gitQuery(['check-ignore', '-q', '--', relPath], cwd, execImpl);
}

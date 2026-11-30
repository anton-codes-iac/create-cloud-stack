import { describe, it, expect } from 'vitest';
import {
    parseGitHubRepoFromUrl,
    isValidGitHubRepoSlug,
    readGitHubRepoFromRemote,
    isTrackedByGit,
    isIgnoredByGit,
} from '../src/utils/git.js';

describe('parseGitHubRepoFromUrl', () => {
    it.each([
        ['https://github.com/acme/widgets', 'acme/widgets'],
        ['https://github.com/acme/widgets.git', 'acme/widgets'],
        ['https://github.com/acme/widgets/', 'acme/widgets'],
        ['git@github.com:acme/widgets.git', 'acme/widgets'],
        ['git@github.com:acme/widgets', 'acme/widgets'],
        ['ssh://git@github.com/acme/widgets.git', 'acme/widgets'],
        ['https://x-access-token:sekret@github.com/acme/widgets.git', 'acme/widgets'],
        ['https://github.com/My-Org/my.repo_name-2', 'My-Org/my.repo_name-2'],
        ['ssh://git@github.com:22/acme/widgets.git', 'acme/widgets'],
        ['https://github.com:8443/acme/widgets.git', 'acme/widgets'],
        ['https://x-access-token:sekret@github.com:443/acme/widgets', 'acme/widgets'],
    ])('parses %s', (url, expected) => {
        expect(parseGitHubRepoFromUrl(url)).toBe(expected);
    });

    it.each([
        ['https://gitlab.com/acme/widgets.git'],
        ['https://github.com/acme-only'],
        ['https://github.com/acme/widgets/extra'],
        ['not-a-url'],
        [''],
        [null],
        [undefined],
        [42],
    ])('returns null for %s', (url) => {
        expect(parseGitHubRepoFromUrl(url)).toBeNull();
    });
});

describe('isValidGitHubRepoSlug', () => {
    it.each([
        ['acme/widgets'],
        ['a/b'],
        ['My-Org/my.repo_name-2'],
    ])('accepts %s', (slug) => {
        expect(isValidGitHubRepoSlug(slug)).toBe(true);
    });

    it.each([
        ['acme'],
        ['acme/'],
        ['/widgets'],
        ['acme/widgets/extra'],
        ['-acme/widgets'],
        ['acme with space/widgets'],
        [''],
        [null],
        [undefined],
    ])('rejects %s', (slug) => {
        expect(isValidGitHubRepoSlug(slug)).toBe(false);
    });
});

describe('readGitHubRepoFromRemote', () => {
    it('parses the origin remote URL', () => {
        const execImpl = () => Buffer.from('git@github.com:acme/widgets.git\n');
        expect(readGitHubRepoFromRemote('/tmp/whatever', execImpl)).toBe('acme/widgets');
    });

    it('returns null when git fails (no repo, no remote)', () => {
        const execImpl = () => { throw new Error('git failed'); };
        expect(readGitHubRepoFromRemote('/tmp/whatever', execImpl)).toBeNull();
    });

    it('returns null for non-GitHub remotes', () => {
        const execImpl = () => Buffer.from('https://gitlab.com/acme/widgets.git\n');
        expect(readGitHubRepoFromRemote('/tmp/whatever', execImpl)).toBeNull();
    });
});

describe('isTrackedByGit', () => {
    const statusError = (status) => () => { const error = new Error('git failed'); error.status = status; throw error; };

    it('returns true when ls-files matches', () => {
        expect(isTrackedByGit('a.tf', '/tmp/whatever', () => '')).toBe(true);
    });

    it('returns false on clean exit 1 (untracked)', () => {
        expect(isTrackedByGit('a.tf', '/tmp/whatever', statusError(1))).toBe(false);
    });

    it('returns null when git itself fails (non-repo, missing binary)', () => {
        expect(isTrackedByGit('a.tf', '/tmp/whatever', statusError(128))).toBeNull();
        expect(isTrackedByGit('a.tf', '/tmp/whatever', () => { throw new Error('spawn ENOENT'); })).toBeNull();
    });
});

describe('git helpers never invoke a shell', () => {
    it.each([
        ['isTrackedByGit', 'x$(touch MARKER).auto.tfvars'],
        ['isIgnoredByGit', 'x`touch MARKER`.auto.tfvars'],
    ])('%s passes the path as argv, never interpolated', async (name, evil) => {
        const git = await import('../src/utils/git.js');
        const calls = [];
        const execImpl = (...args) => { calls.push(args); return ''; };
        git[name](`terraform/${evil}`, '/tmp/whatever', execImpl);
        expect(calls).toHaveLength(1);
        // [file, args, opts]: the crafted name travels verbatim as one
        // argv element, so no shell ever interprets it.
        expect(calls[0][0]).toBe('git');
        expect(calls[0][1]).toContain(`terraform/${evil}`);
    });
});

describe('isIgnoredByGit', () => {
    const statusError = (status) => () => { const error = new Error('git failed'); error.status = status; throw error; };

    it('returns true when check-ignore matches', () => {
        expect(isIgnoredByGit('a.tf', '/tmp/whatever', () => '')).toBe(true);
    });

    it('returns false on clean exit 1 (not ignored)', () => {
        expect(isIgnoredByGit('a.tf', '/tmp/whatever', statusError(1))).toBe(false);
    });

    it('returns null when git itself fails', () => {
        expect(isIgnoredByGit('a.tf', '/tmp/whatever', statusError(128))).toBeNull();
    });
});

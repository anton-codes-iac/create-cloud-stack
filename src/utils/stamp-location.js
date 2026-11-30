import fs from 'fs';
import path from 'path';
import { isTrackedByGit, isIgnoredByGit } from './git.js';

export const AURORA_STAMP_KEY = 'aurora_param_group_stamp';
export const TRACKED_STAMP_FILE = 'terraform.tfvars';
export const STAMP_RUNBOOK_URL = 'https://github.com/grada-run/grada/blob/main/apps/docs/src/content/docs/guides/database-connections.md#aurora-major-version-rollovers';

const STAMP_LINE_RE = new RegExp(`^\\s*${AURORA_STAMP_KEY}\\s*=`);

function fileSetsStamp(tfDir, name) {
    let content;
    try {
        content = fs.readFileSync(path.join(tfDir, name), 'utf8');
    } catch {
        return false;
    }
    return content.split('\n').some((line) => STAMP_LINE_RE.test(line));
}

// Scans every stamp carrier in a tree: all *.auto.tfvars files (each
// classified by git sharing) plus whether tracked terraform.tfvars
// sets it. Shared by the doctor flag (warn) and the apply gate
// (refuse) so the two can never disagree about what counts — the
// gate sees exactly what the detector sees. Environment carriers
// stay caller-side: doctor flags them, the gate deliberately
// ignores them (TF_VAR_ is consistent on the applier; firing
// would break legit CI var passing).
// Returns { carriers: [{ rel, sharing }], trackedSetsStamp } where
// sharing is 'tracked' | 'ignored' | 'uncommitted' | 'unknown'.
// Never throws: unreadable trees scan empty.
export function findStampCarriers({ cwd, gitExec = null } = {}) {
    const tfDir = path.join(cwd, 'terraform');
    let names;
    try {
        names = fs.readdirSync(tfDir).filter((name) => name.endsWith('.auto.tfvars'));
    } catch {
        return { carriers: [], trackedSetsStamp: false, inspected: false };
    }
    const carriers = [];
    for (const name of names) {
        if (!fileSetsStamp(tfDir, name)) continue;
        const rel = `terraform/${name}`;
        let sharing = 'unknown';
        if (isTrackedByGit(rel, cwd, gitExec) === true) {
            sharing = 'tracked';
        } else {
            const ignored = isIgnoredByGit(rel, cwd, gitExec);
            if (ignored === false) sharing = 'uncommitted';
            else if (ignored === true) sharing = 'ignored';
        }
        carriers.push({ rel, sharing });
    }
    let trackedExists = false;
    try {
        fs.accessSync(path.join(tfDir, TRACKED_STAMP_FILE));
        trackedExists = true;
    } catch {
        trackedExists = false;
    }
    return { carriers, trackedSetsStamp: trackedExists && fileSetsStamp(tfDir, TRACKED_STAMP_FILE), inspected: names.length > 0 || trackedExists };
}

import express from 'express';
import cors from 'cors';
import { execFileSync } from 'child_process';
import path from 'path';
import fs from 'fs';

const app = express();
app.use(cors());
app.use(express.json());

// ─── Git helpers ─────────────────────────────────────────────────────────────

function git(repoPath: string, args: string[]): string {
  try {
    return execFileSync('git', ['-C', repoPath, ...args], {
      encoding: 'utf-8',
      maxBuffer: 20 * 1024 * 1024,
      timeout: 30_000,
    }).trim();
  } catch {
    return '';
  }
}

interface Commit {
  hash: string;
  shortHash: string;
  message: string;
  author: string;
  date: string;
  timestamp: number;
  parents: string[];
  isMerge: boolean;
}

interface Episode {
  id: string;
  name: string;
  displayName: string;
  status: 'merged' | 'unmerged' | 'orphan';
  parentTrunk: string;
  forkPoint: string;
  forkCommitIndex: number;
  mergePoint?: string;
  mergeCommitIndex?: number;
  commits: Commit[];
  author: string;
  startDate: string;
  endDate: string;
  daysSinceActivity: number;
  filesChanged: number;
  insertions: number;
  deletions: number;
  lane: number;
  side: 'left' | 'right';
}

interface TrunkBranch {
  name: string;
  commits: Commit[];
}

interface TrunkMerge {
  fromTrunk: string;
  toTrunk: string;
  fromCommitIndex: number;
  toCommitIndex: number;
}

// ─── Parse commits ──────────────────────────────────────────────────────────

const SEP = '§§';

function parseCommits(raw: string): Commit[] {
  if (!raw) return [];
  return raw
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      const [hash, shortHash, author, dateISO, parents, ...msgParts] = line.split(SEP);
      const parentList = parents ? parents.split(' ').filter(Boolean) : [];
      return {
        hash,
        shortHash,
        author,
        date: dateISO,
        timestamp: new Date(dateISO).getTime(),
        parents: parentList,
        message: msgParts.join(SEP),
        isMerge: parentList.length > 1,
      };
    });
}

// ─── Detect main branch ──────────────────────────────────────────────────────

function getMainBranch(repoPath: string): string {
  const branches = git(repoPath, ['branch', '--format=%(refname:short)']);
  const list = branches.split('\n').filter(Boolean);
  if (list.includes('main')) return 'main';
  if (list.includes('master')) return 'master';
  return git(repoPath, ['rev-parse', '--abbrev-ref', 'HEAD']) || 'main';
}

// ─── Detect trunks (main + develop + staging if they exist) ──────────────────

function detectTrunks(repoPath: string, mainBranch: string): string[] {
  const branches = git(repoPath, ['branch', '--format=%(refname:short)'])
    .split('\n')
    .filter(Boolean);

  const trunkCandidates = ['develop', 'development', 'dev', 'staging', 'stage', 'release'];
  const trunks = [mainBranch];

  for (const candidate of trunkCandidates) {
    if (branches.includes(candidate) && candidate !== mainBranch) {
      trunks.push(candidate);
    }
  }

  return trunks;
}

// ─── Lane assignment ─────────────────────────────────────────────────────────

function assignLanes(episodes: Episode[]) {
  episodes.sort((a, b) => a.forkCommitIndex - b.forkCommitIndex);

  const laneEnds: number[] = [];

  for (const ep of episodes) {
    const start = ep.forkCommitIndex;
    const end = ep.mergeCommitIndex ?? start + ep.commits.length + 5;

    let laneIdx = laneEnds.findIndex((e) => e <= start);
    if (laneIdx === -1) {
      laneIdx = laneEnds.length;
      laneEnds.push(end);
    } else {
      laneEnds[laneIdx] = end;
    }

    ep.lane = Math.floor(laneIdx / 2);
    ep.side = laneIdx % 2 === 0 ? 'left' : 'right';
  }
}

// ─── Main analysis ───────────────────────────────────────────────────────────

function analyzeRepo(repoPath: string) {
  const gitDir = git(repoPath, ['rev-parse', '--git-dir']);
  if (!gitDir) throw new Error(`Not a git repo: ${repoPath}`);

  const mainBranch = getMainBranch(repoPath);
  const fmt = `%H${SEP}%h${SEP}%an${SEP}%aI${SEP}%P${SEP}%s`;

  // ── Detect trunks ──
  const trunkNames = detectTrunks(repoPath, mainBranch);

  // ── Get commits for each trunk ──
  const trunks: TrunkBranch[] = [];
  const trunkCommitSets = new Map<string, Set<string>>();
  const trunkIndexMaps = new Map<string, Map<string, number>>();

  for (const trunkName of trunkNames) {
    const raw = git(repoPath, [
      'log', trunkName, '--first-parent', `--format=${fmt}`, '--reverse', '-n', '300',
    ]);
    const commits = parseCommits(raw);
    trunks.push({ name: trunkName, commits });

    const hashSet = new Set(commits.map((c) => c.hash));
    trunkCommitSets.set(trunkName, hashSet);

    const idxMap = new Map<string, number>();
    commits.forEach((c, i) => idxMap.set(c.hash, i));
    trunkIndexMaps.set(trunkName, idxMap);
  }

  // The "primary" trunk is the one with the most commits (usually develop)
  const primaryTrunk = trunks.reduce((best, t) =>
    t.commits.length > best.commits.length ? t : best,
  );

  // ── Detect inter-trunk merges ──
  const trunkMerges: TrunkMerge[] = [];

  // Check if develop merges into main (or vice versa)
  if (trunkNames.length > 1) {
    const mainIdxMap = trunkIndexMaps.get(mainBranch)!;
    const mainCommitsArr = trunks.find((t) => t.name === mainBranch)!.commits;

    for (const mc of mainCommitsArr) {
      if (!mc.isMerge) continue;
      for (const otherTrunk of trunkNames) {
        if (otherTrunk === mainBranch) continue;
        const otherSet = trunkCommitSets.get(otherTrunk)!;
        const otherIdx = trunkIndexMaps.get(otherTrunk)!;
        if (mc.parents.length >= 2 && otherSet.has(mc.parents[1])) {
          const toIdx = mainIdxMap.get(mc.hash);
          const fromIdx = otherIdx.get(mc.parents[1]);
          if (toIdx != null && fromIdx != null) {
            trunkMerges.push({
              fromTrunk: otherTrunk,
              toTrunk: mainBranch,
              fromCommitIndex: fromIdx,
              toCommitIndex: toIdx,
            });
          }
        }
      }
    }
  }

  // ── Collect all feature branches ──
  const localRaw = git(repoPath, ['branch', '--format=%(refname:short)']);
  const remoteRaw = git(repoPath, ['branch', '-r', '--format=%(refname:short)']);

  const localBranches = new Set(localRaw.split('\n').filter(Boolean));
  const remoteBranches = remoteRaw
    .split('\n')
    .filter((b) => b && !b.includes('HEAD'))
    .map((b) => b.trim());

  const trunkSet = new Set(trunkNames);

  const allBranches: { name: string; display: string; isRemote: boolean }[] = [];
  for (const b of localBranches) {
    if (!trunkSet.has(b)) {
      allBranches.push({ name: b, display: b, isRemote: false });
    }
  }
  for (const rb of remoteBranches) {
    const localName = rb.replace(/^origin\//, '');
    if (!trunkSet.has(localName) && !localBranches.has(localName)) {
      allBranches.push({ name: rb, display: localName, isRemote: true });
    }
  }

  // Merged branches (against primary trunk, not just main)
  const mergedRaw = git(repoPath, [
    'branch', '-a', '--merged', primaryTrunk.name, '--format=%(refname:short)',
  ]);
  const mergedSet = new Set(mergedRaw.split('\n').filter(Boolean));

  // ── Build episodes ──
  const episodes: Episode[] = [];
  const authorsSet = new Set<string>();

  for (const branch of allBranches) {
    // Determine parent trunk: find closest merge-base
    let bestTrunk = primaryTrunk.name;
    let bestForkHash = '';
    let bestForkIdx = -1;

    for (const trunkName of trunkNames) {
      const forkHash = git(repoPath, ['merge-base', trunkName, branch.name]);
      if (!forkHash) continue;

      const idxMap = trunkIndexMaps.get(trunkName)!;
      const idx = idxMap.get(forkHash);
      if (idx != null && idx > bestForkIdx) {
        bestForkIdx = idx;
        bestForkHash = forkHash;
        bestTrunk = trunkName;
      }
    }

    if (!bestForkHash || bestForkIdx < 0) continue;

    const branchRaw = git(repoPath, [
      'log', `${bestForkHash}..${branch.name}`, `--format=${fmt}`, '--reverse',
    ]);
    const branchCommits = parseCommits(branchRaw);
    if (branchCommits.length === 0) continue;

    // Status
    const isMerged = mergedSet.has(branch.name) || mergedSet.has(`origin/${branch.display}`);
    const lastDate = branchCommits[branchCommits.length - 1]?.date || '';
    const daysSince = lastDate
      ? Math.floor((Date.now() - new Date(lastDate).getTime()) / 86400000)
      : 999;
    const status = isMerged ? 'merged' : daysSince > 30 ? 'orphan' : 'unmerged';

    // Find merge point on parent trunk
    let mergePoint: string | undefined;
    let mergeCommitIndex: number | undefined;

    if (isMerged) {
      const trunkIdxMap = trunkIndexMaps.get(bestTrunk)!;
      const trunkCommitsArr = trunks.find((t) => t.name === bestTrunk)!.commits;
      const branchTip = git(repoPath, ['rev-parse', branch.name]);

      for (const tc of trunkCommitsArr) {
        if (tc.isMerge && tc.parents.length >= 2 && tc.parents.includes(branchTip)) {
          mergePoint = tc.hash;
          mergeCommitIndex = trunkIdxMap.get(tc.hash);
          break;
        }
      }

      // Fallback: find first merge commit after fork
      if (!mergePoint) {
        for (let i = bestForkIdx + 1; i < trunkCommitsArr.length; i++) {
          if (trunkCommitsArr[i].isMerge) {
            mergePoint = trunkCommitsArr[i].hash;
            mergeCommitIndex = i;
            break;
          }
        }
      }
    }

    // Diff stats
    let filesChanged = 0, insertions = 0, deletions = 0;
    const diffStat = git(repoPath, ['diff', '--shortstat', `${bestForkHash}...${branch.name}`]);
    const fm = diffStat.match(/(\d+) files? changed/);
    const im = diffStat.match(/(\d+) insertions?/);
    const dm = diffStat.match(/(\d+) deletions?/);
    if (fm) filesChanged = parseInt(fm[1]);
    if (im) insertions = parseInt(im[1]);
    if (dm) deletions = parseInt(dm[1]);

    const author = branchCommits[0]?.author || 'Unknown';
    authorsSet.add(author);
    branchCommits.forEach((c) => authorsSet.add(c.author));

    episodes.push({
      id: branch.name,
      name: branch.name,
      displayName: branch.display.replace(/^feature\//, '').replace(/^feat\//, '').replace(/^fix\//, '').replace(/^bugfix\//, ''),
      status,
      parentTrunk: bestTrunk,
      forkPoint: bestForkHash,
      forkCommitIndex: bestForkIdx,
      mergePoint,
      mergeCommitIndex,
      commits: branchCommits,
      author,
      startDate: branchCommits[0]?.date || '',
      endDate: lastDate,
      daysSinceActivity: daysSince,
      filesChanged,
      insertions,
      deletions,
      lane: 0,
      side: 'left',
    });
  }

  // ── Infer episodes from merge commits (for deleted branches) ──
  const episodeIds = new Set(episodes.map((e) => e.id));

  for (const trunk of trunks) {
    const trunkIdxMap = trunkIndexMaps.get(trunk.name)!;

    for (const mc of trunk.commits) {
      if (!mc.isMerge || mc.parents.length < 2) continue;
      const secondParent = mc.parents[1];

      // Skip if already covered or if it's an inter-trunk merge
      if (episodes.some((e) => e.commits.some((c) => c.hash === secondParent))) continue;
      let isInterTrunk = false;
      for (const otherTrunk of trunkNames) {
        if (otherTrunk !== trunk.name && trunkCommitSets.get(otherTrunk)?.has(secondParent)) {
          isInterTrunk = true;
          break;
        }
      }
      if (isInterTrunk) continue;

      let branchName = 'unknown';
      const msgMatch = mc.message.match(/Merge (?:remote-tracking )?branch '(?:origin\/)?([^']+)'/);
      if (msgMatch) branchName = msgMatch[1];
      else {
        const prMatch = mc.message.match(/Merge pull request #\d+ from (?:\w+\/)?(.+)/);
        if (prMatch) branchName = prMatch[1];
      }

      if (episodeIds.has(branchName)) continue;

      const forkPoint = git(repoPath, ['merge-base', mc.parents[0], secondParent]);
      if (!forkPoint) continue;

      const forkIdx = trunkIdxMap.get(forkPoint);
      if (forkIdx == null) continue;

      const branchRaw = git(repoPath, [
        'log', `${forkPoint}..${secondParent}`, `--format=${fmt}`, '--reverse',
      ]);
      const branchCommits = parseCommits(branchRaw);
      if (branchCommits.length === 0) continue;

      const lastDate = branchCommits[branchCommits.length - 1]?.date || '';
      const daysSince = lastDate
        ? Math.floor((Date.now() - new Date(lastDate).getTime()) / 86400000)
        : 999;

      const displayName = branchName
        .replace(/^cursor\//, '')
        .replace(/-[a-f0-9]{4,}$/, '')
        .replace(/^feature\//, '')
        .replace(/^feat\//, '')
        .replace(/^fix\//, '')
        .replace(/^bugfix\//, '');

      const author = branchCommits[0]?.author || 'Unknown';
      authorsSet.add(author);
      branchCommits.forEach((c) => authorsSet.add(c.author));

      let filesChanged = 0, insertions = 0, deletions = 0;
      const diffStat = git(repoPath, ['diff', '--shortstat', `${forkPoint}...${secondParent}`]);
      const fm2 = diffStat.match(/(\d+) files? changed/);
      const im2 = diffStat.match(/(\d+) insertions?/);
      const dm2 = diffStat.match(/(\d+) deletions?/);
      if (fm2) filesChanged = parseInt(fm2[1]);
      if (im2) insertions = parseInt(im2[1]);
      if (dm2) deletions = parseInt(dm2[1]);

      episodeIds.add(branchName);
      episodes.push({
        id: branchName,
        name: branchName,
        displayName,
        status: 'merged',
        parentTrunk: trunk.name,
        forkPoint,
        forkCommitIndex: forkIdx,
        mergePoint: mc.hash,
        mergeCommitIndex: trunkIdxMap.get(mc.hash),
        commits: branchCommits,
        author,
        startDate: branchCommits[0]?.date || '',
        endDate: lastDate,
        daysSinceActivity: daysSince,
        filesChanged,
        insertions,
        deletions,
        lane: 0,
        side: 'left',
      });
    }
  }

  // Collect all authors
  trunks.forEach((t) => t.commits.forEach((c) => authorsSet.add(c.author)));

  // Limit and assign lanes (per parent trunk)
  episodes.sort((a, b) => {
    const aEnd = a.mergeCommitIndex ?? a.forkCommitIndex;
    const bEnd = b.mergeCommitIndex ?? b.forkCommitIndex;
    return bEnd - aEnd;
  });
  const limitedEpisodes = episodes.slice(0, 40);
  assignLanes(limitedEpisodes);

  return {
    repoPath,
    repoName: path.basename(repoPath),
    mainBranch,
    mainCommits: trunks.find((t) => t.name === mainBranch)?.commits || [],
    trunks,
    trunkMerges,
    episodes: limitedEpisodes,
    stats: {
      totalCommits: trunks.reduce((s, t) => s + t.commits.length, 0)
        + limitedEpisodes.reduce((s, e) => s + e.commits.length, 0),
      totalBranches: limitedEpisodes.length,
      mergedCount: limitedEpisodes.filter((e) => e.status === 'merged').length,
      unmergedCount: limitedEpisodes.filter((e) => e.status === 'unmerged').length,
      orphanCount: limitedEpisodes.filter((e) => e.status === 'orphan').length,
      authors: [...authorsSet],
    },
  };
}

// ─── Scan ~/dev for repos ────────────────────────────────────────────────────

function scanDevRepos(): { name: string; path: string }[] {
  const devDir = path.join(process.env.HOME || '~', 'dev');
  if (!fs.existsSync(devDir)) return [];
  const entries = fs.readdirSync(devDir, { withFileTypes: true });
  return entries
    .filter((e) => e.isDirectory() && fs.existsSync(path.join(devDir, e.name, '.git')))
    .map((e) => ({ name: e.name, path: path.join(devDir, e.name) }));
}

// ─── Routes ──────────────────────────────────────────────────────────────────

app.get('/api/health', (_req, res) => res.json({ ok: true }));

app.get('/api/repos', (_req, res) => {
  res.json(scanDevRepos());
});

app.post('/api/analyze', (req, res) => {
  const { repoPath } = req.body;
  if (!repoPath) return res.status(400).json({ error: 'repoPath required' });

  try {
    const data = analyzeRepo(repoPath);
    res.json(data);
  } catch (e: any) {
    res.status(500).json({ error: e.message || String(e) });
  }
});

const PORT = 3333;
app.listen(PORT, () => {
  console.log(`\n  Git Story API on http://localhost:${PORT}`);
  console.log(`  Repos found: ${scanDevRepos().length}\n`);
});

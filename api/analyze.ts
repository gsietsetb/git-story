import type { VercelRequest, VercelResponse } from '@vercel/node';

const GH = 'https://api.github.com';

async function ghFetch(path: string, token?: string) {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'GitStory/1.0',
  };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(`${GH}${path}`, { headers });
  if (!res.ok) {
    const text = await res.text();
    if (res.status === 403 && text.includes('rate limit')) {
      throw new Error('RATE_LIMIT: GitHub API rate limit exceeded. Try again later or sign in with GitHub.');
    }
    if (res.status === 404) {
      throw new Error('NOT_FOUND: Repository not found. If it\'s private, sign in with GitHub first.');
    }
    if (res.status === 401) {
      throw new Error('AUTH_EXPIRED: Your GitHub token is invalid or expired. Please sign in again.');
    }
    throw new Error(`GitHub API error ${res.status}: ${text.slice(0, 200)}`);
  }
  return res.json();
}

async function ghFetchSafe(path: string, token?: string) {
  try {
    return await ghFetch(path, token);
  } catch {
    return null;
  }
}

function parseGitHubInput(input: string): { owner: string; repo: string } | null {
  const clean = input.trim().replace(/\.git$/, '').replace(/\/$/, '');
  const urlMatch = clean.match(/(?:https?:\/\/)?github\.com\/([^/]+)\/([^/]+)/);
  if (urlMatch) return { owner: urlMatch[1], repo: urlMatch[2] };
  const slashMatch = clean.match(/^([a-zA-Z0-9_.-]+)\/([a-zA-Z0-9_.-]+)$/);
  if (slashMatch) return { owner: slashMatch[1], repo: slashMatch[2] };
  return null;
}

function assignLanes(episodes: any[]) {
  episodes.sort((a: any, b: any) => a.forkCommitIndex - b.forkCommitIndex);
  const laneEnds: number[] = [];
  for (const ep of episodes) {
    const start = ep.forkCommitIndex;
    const end = ep.mergeCommitIndex ?? start + 5;
    let idx = laneEnds.findIndex((e) => e <= start);
    if (idx === -1) {
      idx = laneEnds.length;
      laneEnds.push(end);
    } else {
      laneEnds[idx] = end;
    }
    ep.lane = Math.floor(idx / 2);
    ep.side = idx % 2 === 0 ? 'left' : 'right';
  }
}

async function analyzeGitHub(owner: string, repo: string, token?: string) {
  // 1. Repo info
  const repoInfo = await ghFetch(`/repos/${owner}/${repo}`, token);
  const defaultBranch: string = repoInfo.default_branch || 'main';

  // 2. Branches
  const branchesRaw: any[] = await ghFetch(
    `/repos/${owner}/${repo}/branches?per_page=100`,
    token,
  );
  const branchNames = branchesRaw.map((b: any) => b.name as string);

  // 3. Detect trunks — ALWAYS include main/master + common dev branches
  const trunkCandidates = ['main', 'master', 'develop', 'development', 'dev', 'staging', 'stage'];
  const trunkNames = [defaultBranch];
  for (const c of trunkCandidates) {
    if (branchNames.includes(c) && !trunkNames.includes(c)) trunkNames.push(c);
  }

  // Root trunk = main/master preferred, else default branch
  const rootTrunkName =
    ['main', 'master'].find((n) => trunkNames.includes(n)) || defaultBranch;

  // Ensure root is first
  const orderedTrunkNames = [
    rootTrunkName,
    ...trunkNames.filter((n) => n !== rootTrunkName),
  ];

  // 4. Commits per trunk (parallel)
  const trunks = await Promise.all(
    orderedTrunkNames.map(async (name) => {
      const raw: any[] = await ghFetch(
        `/repos/${owner}/${repo}/commits?sha=${encodeURIComponent(name)}&per_page=200`,
        token,
      );
      const commits = raw.reverse().map((c: any) => ({
        hash: c.sha,
        shortHash: c.sha.slice(0, 7),
        message: (c.commit?.message || '').split('\n')[0],
        author: c.author?.login || c.commit?.author?.name || 'Unknown',
        authorAvatar: c.author?.avatar_url || '',
        date: c.commit?.author?.date || '',
        timestamp: new Date(c.commit?.author?.date || 0).getTime(),
        parents: (c.parents || []).map((p: any) => p.sha),
        isMerge: (c.parents?.length || 0) > 1,
      }));
      return {
        name,
        commits,
        parentTrunk: undefined as string | undefined,
        forkFromRootIndex: undefined as number | undefined,
        level: 0,
      };
    }),
  );

  // Build index maps
  const trunkIdxMaps = new Map<string, Map<string, number>>();
  for (const trunk of trunks) {
    const m = new Map<string, number>();
    trunk.commits.forEach((c: any, i: number) => m.set(c.hash, i));
    trunkIdxMaps.set(trunk.name, m);
  }

  // 5. For secondary trunks, find fork point from root via compare API
  const rootTrunk = trunks.find((t) => t.name === rootTrunkName)!;
  const rootIdxMap = trunkIdxMaps.get(rootTrunkName)!;

  for (const trunk of trunks) {
    if (trunk.name === rootTrunkName) {
      trunk.level = 0;
      continue;
    }

    trunk.parentTrunk = rootTrunkName;
    trunk.level = 1;

    const compare = await ghFetchSafe(
      `/repos/${owner}/${repo}/compare/${encodeURIComponent(rootTrunkName)}...${encodeURIComponent(trunk.name)}`,
      token,
    );

    if (compare?.merge_base_commit?.sha) {
      const mergeBaseSha = compare.merge_base_commit.sha;
      if (rootIdxMap.has(mergeBaseSha)) {
        trunk.forkFromRootIndex = rootIdxMap.get(mergeBaseSha)!;
      } else {
        // merge base is not in our 200-commit window; approximate by timestamp
        const baseTs = new Date(compare.merge_base_commit.commit?.author?.date || 0).getTime();
        let closest = 0;
        for (let i = rootTrunk.commits.length - 1; i >= 0; i--) {
          if (rootTrunk.commits[i].timestamp <= baseTs) {
            closest = i;
            break;
          }
        }
        trunk.forkFromRootIndex = closest;
      }
    } else {
      trunk.forkFromRootIndex = 0;
    }
  }

  // 6. Detect trunk-to-trunk merges (secondary → root)
  const trunkMerges: any[] = [];
  for (let i = 0; i < rootTrunk.commits.length; i++) {
    const commit = rootTrunk.commits[i];
    if (!commit.isMerge) continue;

    for (const secondaryTrunk of trunks.filter((t) => t.name !== rootTrunkName)) {
      const secIdxMap = trunkIdxMaps.get(secondaryTrunk.name);
      if (!secIdxMap) continue;

      for (const parentSha of commit.parents) {
        if (secIdxMap.has(parentSha)) {
          trunkMerges.push({
            fromTrunk: secondaryTrunk.name,
            toTrunk: rootTrunkName,
            fromCommitIndex: secIdxMap.get(parentSha)!,
            toCommitIndex: i,
          });
          break;
        }
      }
    }
  }

  // Also detect root → secondary merges (less common but possible)
  for (const secondaryTrunk of trunks.filter((t) => t.name !== rootTrunkName)) {
    const secIdxMap = trunkIdxMaps.get(secondaryTrunk.name)!;
    for (let i = 0; i < secondaryTrunk.commits.length; i++) {
      const commit = secondaryTrunk.commits[i];
      if (!commit.isMerge) continue;
      for (const parentSha of commit.parents) {
        if (rootIdxMap.has(parentSha)) {
          trunkMerges.push({
            fromTrunk: rootTrunkName,
            toTrunk: secondaryTrunk.name,
            fromCommitIndex: rootIdxMap.get(parentSha)!,
            toCommitIndex: i,
          });
          break;
        }
      }
    }
  }

  // 7. PRs = episodes
  const prsRaw: any[] = await ghFetch(
    `/repos/${owner}/${repo}/pulls?state=all&per_page=80&sort=updated&direction=desc`,
    token,
  );

  const authorsSet = new Set<string>();
  trunks.forEach((t) => t.commits.forEach((c: any) => authorsSet.add(c.author)));

  const episodes = prsRaw
    .filter((pr: any) => !orderedTrunkNames.includes(pr.head?.ref))
    .map((pr: any) => {
      const baseBranch: string = pr.base?.ref || defaultBranch;
      const parentTrunk = orderedTrunkNames.includes(baseBranch) ? baseBranch : defaultBranch;
      const trunk = trunks.find((t) => t.name === parentTrunk) || trunks[0];

      const isMerged = !!pr.merged_at;
      const isOpen = pr.state === 'open';
      const daysSince = Math.floor(
        (Date.now() - new Date(pr.updated_at).getTime()) / 86400000,
      );
      const status: 'merged' | 'unmerged' | 'orphan' = isMerged
        ? 'merged'
        : isOpen
          ? 'unmerged'
          : daysSince > 30
            ? 'orphan'
            : 'unmerged';

      // Find approximate fork position by PR creation date
      const createdTs = new Date(pr.created_at).getTime();
      let forkIdx = 0;
      for (let i = trunk.commits.length - 1; i >= 0; i--) {
        if (trunk.commits[i].timestamp <= createdTs) {
          forkIdx = i;
          break;
        }
      }

      // Find merge position
      let mergeIdx: number | undefined;
      if (isMerged && pr.merge_commit_sha) {
        const idxMap = trunkIdxMaps.get(parentTrunk);
        if (idxMap?.has(pr.merge_commit_sha)) {
          mergeIdx = idxMap.get(pr.merge_commit_sha);
        } else if (pr.merged_at) {
          const mergedTs = new Date(pr.merged_at).getTime();
          for (let i = trunk.commits.length - 1; i >= 0; i--) {
            if (trunk.commits[i].timestamp <= mergedTs) {
              mergeIdx = i;
              break;
            }
          }
        }
      }

      const displayName = pr.title
        .replace(/^feat[:(]?\s*/i, '')
        .replace(/^fix[:(]?\s*/i, '')
        .replace(/^chore[:(]?\s*/i, '')
        .slice(0, 38);

      authorsSet.add(pr.user?.login || 'Unknown');

      return {
        id: `pr-${pr.number}`,
        name: pr.head?.ref || `pr-${pr.number}`,
        displayName,
        status,
        parentTrunk,
        forkPoint: '',
        forkCommitIndex: forkIdx,
        mergePoint: pr.merge_commit_sha || undefined,
        mergeCommitIndex: mergeIdx,
        commits: [],
        author: pr.user?.login || 'Unknown',
        authorAvatar: pr.user?.avatar_url || '',
        startDate: pr.created_at,
        endDate: pr.merged_at || pr.updated_at,
        daysSinceActivity: daysSince,
        filesChanged: 0,
        insertions: pr.additions || 0,
        deletions: pr.deletions || 0,
        lane: 0,
        side: 'left' as const,
        prNumber: pr.number,
        prUrl: pr.html_url,
      };
    });

  assignLanes(episodes);
  const limited = episodes.slice(0, 40);

  return {
    repoPath: `https://github.com/${owner}/${repo}`,
    repoName: repo,
    mainBranch: defaultBranch,
    rootTrunkName,
    mainCommits: rootTrunk.commits,
    trunks,
    trunkMerges,
    episodes: limited,
    stats: {
      totalCommits: trunks.reduce((s, t) => s + t.commits.length, 0),
      totalBranches: limited.length,
      mergedCount: limited.filter((e) => e.status === 'merged').length,
      unmergedCount: limited.filter((e) => e.status === 'unmerged').length,
      orphanCount: limited.filter((e) => e.status === 'orphan').length,
      authors: [...authorsSet],
    },
  };
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });

  const { repoPath, token } = req.body || {};
  if (!repoPath) return res.status(400).json({ error: 'repoPath required' });

  const parsed = parseGitHubInput(repoPath);
  if (!parsed) {
    return res.status(400).json({
      error: 'Enter a GitHub repo: owner/repo or https://github.com/owner/repo',
    });
  }

  try {
    const data = await analyzeGitHub(parsed.owner, parsed.repo, token);
    return res.json(data);
  } catch (e: any) {
    return res.status(500).json({ error: e.message || String(e) });
  }
}

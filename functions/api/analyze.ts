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
      throw new Error("NOT_FOUND: Repository not found. If it's private, sign in with GitHub first.");
    }
    if (res.status === 401) {
      throw new Error('AUTH_EXPIRED: Your GitHub token is invalid or expired. Please sign in again.');
    }
    throw new Error(`GitHub API error ${res.status}: ${text.slice(0, 200)}`);
  }
  return { data: await res.json(), headers: res.headers };
}

async function ghFetchJSON(path: string, token?: string) {
  const { data } = await ghFetch(path, token);
  return data;
}

async function ghFetchSafe(path: string, token?: string) {
  try {
    return await ghFetchJSON(path, token);
  } catch {
    return null;
  }
}

/** Fetch all pages from a paginated GitHub API endpoint */
async function ghFetchAllPages(path: string, token?: string, maxPages = 20): Promise<any[]> {
  const sep = path.includes('?') ? '&' : '?';
  let url = `${path}${sep}per_page=100`;
  const all: any[] = [];

  for (let page = 0; page < maxPages; page++) {
    const { data, headers } = await ghFetch(url, token);
    if (!Array.isArray(data) || data.length === 0) break;
    all.push(...data);

    // Parse Link header for next page
    const link = headers.get('Link') || '';
    const nextMatch = link.match(/<([^>]+)>;\s*rel="next"/);
    if (!nextMatch) break;
    // nextMatch[1] is full URL, convert to path
    url = nextMatch[1].replace(GH, '');
  }

  return all;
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

function mapCommit(c: any) {
  return {
    hash: c.sha,
    shortHash: c.sha.slice(0, 7),
    message: (c.commit?.message || '').split('\n')[0],
    author: c.author?.login || c.commit?.author?.name || 'Unknown',
    authorAvatar: c.author?.avatar_url || '',
    date: c.commit?.author?.date || '',
    timestamp: new Date(c.commit?.author?.date || 0).getTime(),
    parents: (c.parents || []).map((p: any) => p.sha),
    isMerge: (c.parents?.length || 0) > 1,
  };
}

async function analyzeGitHub(owner: string, repo: string, token?: string) {
  const repoInfo = await ghFetchJSON(`/repos/${owner}/${repo}`, token);
  const defaultBranch: string = repoInfo.default_branch || 'main';

  const branchesRaw: any[] = await ghFetchAllPages(
    `/repos/${owner}/${repo}/branches`,
    token,
    5,
  );
  const branchNames = branchesRaw.map((b: any) => b.name as string);

  const trunkCandidates = ['main', 'master', 'develop', 'development', 'dev', 'staging', 'stage'];
  const trunkNames = [defaultBranch];
  for (const c of trunkCandidates) {
    if (branchNames.includes(c) && !trunkNames.includes(c)) trunkNames.push(c);
  }

  const rootTrunkName =
    ['main', 'master'].find((n) => trunkNames.includes(n)) || defaultBranch;

  const orderedTrunkNames = [
    rootTrunkName,
    ...trunkNames.filter((n) => n !== rootTrunkName),
  ];

  // Fetch ALL commits per trunk (paginated, up to ~2000 per trunk)
  const trunks = await Promise.all(
    orderedTrunkNames.map(async (name) => {
      const raw: any[] = await ghFetchAllPages(
        `/repos/${owner}/${repo}/commits?sha=${encodeURIComponent(name)}`,
        token,
        20, // up to 2000 commits per trunk
      );
      // API returns newest-first, we want oldest-first
      const commits = raw.reverse().map(mapCommit);
      return {
        name,
        commits,
        parentTrunk: undefined as string | undefined,
        forkFromRootIndex: undefined as number | undefined,
        level: 0,
      };
    }),
  );

  const trunkIdxMaps = new Map<string, Map<string, number>>();
  for (const trunk of trunks) {
    const m = new Map<string, number>();
    trunk.commits.forEach((c: any, i: number) => m.set(c.hash, i));
    trunkIdxMaps.set(trunk.name, m);
  }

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

  // Fetch ALL PRs (paginated)
  const prsRaw: any[] = await ghFetchAllPages(
    `/repos/${owner}/${repo}/pulls?state=all&sort=updated&direction=desc`,
    token,
    10, // up to 1000 PRs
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

      const createdTs = new Date(pr.created_at).getTime();
      let forkIdx = 0;
      for (let i = trunk.commits.length - 1; i >= 0; i--) {
        if (trunk.commits[i].timestamp <= createdTs) {
          forkIdx = i;
          break;
        }
      }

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

  return {
    repoPath: `https://github.com/${owner}/${repo}`,
    repoName: repo,
    mainBranch: defaultBranch,
    rootTrunkName,
    mainCommits: rootTrunk.commits,
    trunks,
    trunkMerges,
    episodes,
    stats: {
      totalCommits: trunks.reduce((s, t) => s + t.commits.length, 0),
      totalBranches: episodes.length,
      mergedCount: episodes.filter((e) => e.status === 'merged').length,
      unmergedCount: episodes.filter((e) => e.status === 'unmerged').length,
      orphanCount: episodes.filter((e) => e.status === 'orphan').length,
      authors: [...authorsSet],
    },
  };
}

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

export const onRequestOptions = () =>
  new Response(null, { status: 204, headers: corsHeaders });

export const onRequestPost: PagesFunction = async ({ request }) => {
  try {
    const body = await request.json() as { repoPath?: string; token?: string };
    const { repoPath, token } = body;

    if (!repoPath) {
      return Response.json({ error: 'repoPath required' }, { status: 400, headers: corsHeaders });
    }

    const parsed = parseGitHubInput(repoPath);
    if (!parsed) {
      return Response.json(
        { error: 'Enter a GitHub repo: owner/repo or https://github.com/owner/repo' },
        { status: 400, headers: corsHeaders },
      );
    }

    const data = await analyzeGitHub(parsed.owner, parsed.repo, token);
    return Response.json(data, { headers: corsHeaders });
  } catch (e: any) {
    return Response.json(
      { error: e.message || String(e) },
      { status: 500, headers: corsHeaders },
    );
  }
};

export const onRequest: PagesFunction = async (ctx) => {
  if (ctx.request.method === 'OPTIONS') return onRequestOptions();
  if (ctx.request.method === 'POST') return onRequestPost(ctx);
  return Response.json({ error: 'POST only' }, { status: 405, headers: corsHeaders });
};

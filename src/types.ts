export interface Commit {
  hash: string;
  shortHash: string;
  message: string;
  author: string;
  authorAvatar?: string;
  date: string;
  timestamp: number;
  parents: string[];
  isMerge: boolean;
}

export interface TrunkBranch {
  name: string;
  commits: Commit[];
  parentTrunk?: string;
  forkFromRootIndex?: number;
  level?: number;
}

export interface Episode {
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
  authorAvatar?: string;
  prNumber?: number;
  prUrl?: string;
}

export interface TrunkMerge {
  fromTrunk: string;
  toTrunk: string;
  fromCommitIndex: number;
  toCommitIndex: number;
}

export interface GitStoryData {
  repoPath: string;
  repoName: string;
  mainBranch: string;
  rootTrunkName: string;
  mainCommits: Commit[];
  trunks: TrunkBranch[];
  trunkMerges: TrunkMerge[];
  episodes: Episode[];
  stats: {
    totalCommits: number;
    totalBranches: number;
    mergedCount: number;
    unmergedCount: number;
    orphanCount: number;
    authors: string[];
  };
}

export const TRUNK_COLORS: Record<string, string> = {
  main: '#06b6d4',
  master: '#06b6d4',
  develop: '#a78bfa',
  staging: '#f59e0b',
};

export const STATUS_COLORS = {
  merged: '#10b981',
  unmerged: '#f59e0b',
  orphan: '#f43f5e',
} as const;

export const MAIN_COLOR = '#06b6d4';

import type { GitStoryData, Episode } from '../types';
import { STATUS_COLORS, TRUNK_COLORS } from '../types';

const POPULAR_REPOS = [
  { name: 'facebook/react', label: 'React' },
  { name: 'vercel/next.js', label: 'Next.js' },
  { name: 'vuejs/core', label: 'Vue 3' },
  { name: 'sveltejs/svelte', label: 'Svelte' },
  { name: 'tailwindlabs/tailwindcss', label: 'Tailwind' },
  { name: 'denoland/deno', label: 'Deno' },
];

interface Props {
  repoPath: string;
  onRepoPathChange: (path: string) => void;
  onAnalyze: () => void;
  repos: { name: string; path: string }[];
  data: GitStoryData | null;
  loading: boolean;
  error: string | null;
  focusedEpisode: string | null;
  onFocusEpisode: (id: string) => void;
  onGoHome?: () => void;
  user?: { login: string; avatar_url: string; name: string | null } | null;
}

export function Sidebar({
  repoPath,
  onRepoPathChange,
  onAnalyze,
  repos,
  data,
  loading,
  focusedEpisode,
  onFocusEpisode,
  onGoHome,
  user,
}: Props) {
  const handleAnalyze = () => {
    if (repoPath.trim() && !loading) onAnalyze();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleAnalyze();
    }
  };

  const isGitHubMode = repos.length === 0;

  return (
    <aside className="w-72 border-r border-zinc-800 flex flex-col bg-zinc-950/80 shrink-0">
      {/* Header */}
      <div className="px-4 py-4 border-b border-zinc-800 flex items-center justify-between">
        <div>
          <h1 className="text-lg font-bold bg-gradient-to-r from-cyan-400 to-blue-500 bg-clip-text text-transparent">
            Git Story
          </h1>
          {data && (
            <p className="text-zinc-600 text-[10px] mt-0.5 truncate">{data.repoName}</p>
          )}
        </div>
        <div className="flex items-center gap-2">
          {user && (
            <img src={user.avatar_url} alt="" className="w-6 h-6 rounded-full border border-zinc-700" />
          )}
          {onGoHome && (
            <button
              onClick={onGoHome}
              className="text-zinc-500 hover:text-cyan-400 transition-colors"
              title="Back to home"
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="m2.25 12 8.954-8.955c.44-.439 1.152-.439 1.591 0L21.75 12M4.5 9.75v10.125c0 .621.504 1.125 1.125 1.125H9.75v-4.875c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21h4.125c.621 0 1.125-.504 1.125-1.125V9.75M8.25 21h8.25" />
              </svg>
            </button>
          )}
        </div>
      </div>

      {/* Repo input */}
      <div className="px-4 py-3 border-b border-zinc-800">
        <label className="text-xs text-zinc-500 block mb-1.5">
          {isGitHubMode ? 'GitHub repository' : 'Repository'}
        </label>
        <div className="relative">
          {isGitHubMode && (
            <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" viewBox="0 0 16 16" fill="currentColor">
              <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"/>
            </svg>
          )}
          <input
            type="text"
            value={repoPath}
            onChange={(e) => onRepoPathChange(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={isGitHubMode ? 'owner/repo or GitHub URL' : '/Users/.../my-project'}
            className={`w-full bg-zinc-900 border border-zinc-700 rounded-lg ${
              isGitHubMode ? 'pl-9 pr-3' : 'px-3'
            } py-2 text-sm text-zinc-200 placeholder-zinc-600 focus:outline-none focus:border-cyan-600 transition-colors`}
          />
        </div>
        <button
          type="button"
          disabled={loading || !repoPath.trim()}
          onClick={handleAnalyze}
          className="mt-2 w-full bg-cyan-600 hover:bg-cyan-500 disabled:bg-zinc-700 disabled:text-zinc-500 text-white text-sm font-medium py-2 rounded-lg transition-colors"
        >
          {loading ? 'Analyzing...' : 'Visualize'}
        </button>
      </div>

      {/* Popular repos (web mode) */}
      {isGitHubMode && !data && (
        <div className="px-4 py-3 border-b border-zinc-800">
          <label className="text-xs text-zinc-500 block mb-2">Try a popular repo</label>
          <div className="flex flex-wrap gap-1.5">
            {POPULAR_REPOS.map((r) => (
              <button
                key={r.name}
                onClick={() => {
                  onRepoPathChange(r.name);
                }}
                className={`text-xs px-2.5 py-1 rounded-full border transition-colors ${
                  repoPath === r.name
                    ? 'border-cyan-600 text-cyan-400 bg-cyan-950/40'
                    : 'border-zinc-700 text-zinc-400 hover:border-zinc-500 hover:text-zinc-300'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Quick repos (local mode) */}
      {repos.length > 0 && (
        <div className="px-4 py-3 border-b border-zinc-800">
          <label className="text-xs text-zinc-500 block mb-2">~/dev repos</label>
          <div className="flex flex-wrap gap-1.5">
            {repos.map((r) => (
              <button
                key={r.path}
                onClick={() => {
                  onRepoPathChange(r.path);
                }}
                className={`text-xs px-2.5 py-1 rounded-full border transition-colors ${
                  repoPath === r.path
                    ? 'border-cyan-600 text-cyan-400 bg-cyan-950/40'
                    : 'border-zinc-700 text-zinc-400 hover:border-zinc-500 hover:text-zinc-300'
                }`}
              >
                {r.name}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Stats */}
      {data && (
        <div className="px-4 py-3 border-b border-zinc-800 fade-in">
          <label className="text-xs text-zinc-500 block mb-2">Stats</label>
          <div className="grid grid-cols-2 gap-2">
            <StatCard label="Total commits" value={data.stats.totalCommits} />
            <StatCard label="PRs / Branches" value={data.stats.totalBranches} />
            <StatCard label="Merged" value={data.stats.mergedCount} color={STATUS_COLORS.merged} />
            <StatCard label="Active" value={data.stats.unmergedCount} color={STATUS_COLORS.unmerged} />
            <StatCard label="Orphan" value={data.stats.orphanCount} color={STATUS_COLORS.orphan} />
            <StatCard label="Authors" value={data.stats.authors.length} />
          </div>
        </div>
      )}

      {/* Trunks */}
      {data && data.trunks.length > 0 && (
        <div className="px-4 py-3 border-b border-zinc-800">
          <label className="text-xs text-zinc-500 block mb-2">
            Trunks ({data.trunks.length})
          </label>
          <div className="space-y-1.5">
            {data.trunks.map((trunk) => {
              const color = TRUNK_COLORS[trunk.name] || '#06b6d4';
              const isRoot = trunk.name === data.rootTrunkName;
              return (
                <div key={trunk.name} className="flex items-center gap-2" style={{ paddingLeft: isRoot ? 0 : 12 }}>
                  {!isRoot && (
                    <span className="text-zinc-700 text-[10px]">└</span>
                  )}
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: color }} />
                  <span className="text-xs font-medium" style={{ color }}>{trunk.name}</span>
                  <span className="text-[10px] text-zinc-600">{trunk.commits.length} commits</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Legend */}
      {data && (
        <div className="px-4 py-3 border-b border-zinc-800">
          <label className="text-xs text-zinc-500 block mb-2">Legend</label>
          <div className="space-y-1.5">
            <LegendItem color={STATUS_COLORS.merged} label="Merged" desc="Returned to trunk" />
            <LegendItem color={STATUS_COLORS.unmerged} label="Active" desc="In progress" />
            <LegendItem color={STATUS_COLORS.orphan} label="Orphan" desc="No activity 30+ days" />
          </div>
        </div>
      )}

      {/* Episodes list */}
      {data && (
        <div className="flex-1 overflow-auto px-4 py-3">
          <label className="text-xs text-zinc-500 block mb-2">
            Episodes ({data.episodes.length})
          </label>
          <div className="space-y-1">
            {data.episodes
              .sort((a, b) => {
                const aSize = a.commits.length || (a.mergeCommitIndex ?? a.forkCommitIndex) - a.forkCommitIndex;
                const bSize = b.commits.length || (b.mergeCommitIndex ?? b.forkCommitIndex) - b.forkCommitIndex;
                return bSize - aSize;
              })
              .map((ep) => {
                const color = STATUS_COLORS[ep.status];
                const focused = focusedEpisode === ep.id;
                return (
                  <EpisodeItem
                    key={ep.id}
                    ep={ep}
                    color={color}
                    focused={focused}
                    onFocus={() => onFocusEpisode(ep.id)}
                  />
                );
              })}
          </div>
        </div>
      )}
    </aside>
  );
}

function EpisodeItem({
  ep,
  color,
  focused,
  onFocus,
}: {
  ep: Episode;
  color: string;
  focused: boolean;
  onFocus: () => void;
}) {
  const hasAvatar = !!ep.authorAvatar;

  return (
    <button
      onClick={onFocus}
      className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs transition-colors flex items-center gap-2 ${
        focused ? 'bg-zinc-800' : 'hover:bg-zinc-900'
      }`}
    >
      {hasAvatar ? (
        <img
          src={ep.authorAvatar}
          alt={ep.author}
          className="w-5 h-5 rounded-full shrink-0 border border-zinc-700"
        />
      ) : (
        <span
          className="w-2 h-2 rounded-full shrink-0"
          style={{ backgroundColor: color }}
        />
      )}
      <span className="truncate flex-1" style={{ color: focused ? color : '#a1a1aa' }}>
        {ep.displayName}
      </span>
      {ep.prNumber && (
        <span className="text-zinc-600 text-[10px]">#{ep.prNumber}</span>
      )}
    </button>
  );
}

function StatCard({ label, value, color }: { label: string; value: number; color?: string }) {
  return (
    <div className="bg-zinc-900/60 rounded-lg px-3 py-2">
      <div className="text-lg font-semibold" style={{ color: color || '#e4e4e7' }}>
        {value}
      </div>
      <div className="text-[10px] text-zinc-500">{label}</div>
    </div>
  );
}

function LegendItem({ color, label, desc }: { color: string; label: string; desc: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: color }} />
      <span className="text-xs text-zinc-300">{label}</span>
      <span className="text-[10px] text-zinc-600">{desc}</span>
    </div>
  );
}

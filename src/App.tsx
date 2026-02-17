import { useState } from 'react';
import { useGitData } from './hooks/useGitData';
import { Sidebar } from './components/Sidebar';
import { GitTimeline } from './components/GitTimeline';

export function App() {
  const { data, loading, error, repos, analyze } = useGitData();
  const [expandedEpisodes, setExpandedEpisodes] = useState<Set<string>>(new Set());
  const [focusedEpisode, setFocusedEpisode] = useState<string | null>(null);
  const [repoPath, setRepoPath] = useState('');

  const toggleEpisode = (id: string) => {
    setExpandedEpisodes((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const toggleFocus = (id: string) => {
    setFocusedEpisode((prev) => (prev === id ? null : id));
  };

  return (
    <div className="flex h-screen bg-zinc-950 text-zinc-100">
      <Sidebar
        repoPath={repoPath}
        onRepoPathChange={setRepoPath}
        onAnalyze={() => analyze(repoPath)}
        repos={repos}
        data={data}
        loading={loading}
        error={error}
        focusedEpisode={focusedEpisode}
        onFocusEpisode={toggleFocus}
      />

      <main className="flex-1 overflow-hidden">
        {loading && (
          <div className="flex items-center justify-center h-full">
            <div className="text-center fade-in">
              <div className="w-12 h-12 border-2 border-cyan-500 border-t-transparent rounded-full spinner mx-auto mb-4" />
              <p className="text-zinc-400">Analyzing repository...</p>
            </div>
          </div>
        )}

        {!loading && error && (
          <div className="flex items-center justify-center h-full">
            <div className="text-center max-w-md fade-in">
              <div className="text-4xl mb-4">:(</div>
              <p className="text-rose-400 mb-2">Analysis failed</p>
              <p className="text-zinc-500 text-sm">{error}</p>
            </div>
          </div>
        )}

        {!loading && !error && !data && (
          <div className="flex items-center justify-center h-full">
            <div className="text-center max-w-lg fade-in">
              <h1 className="text-5xl font-bold mb-3 bg-gradient-to-r from-cyan-400 to-blue-500 bg-clip-text text-transparent">
                Git Story
              </h1>
              <p className="text-zinc-400 text-lg mb-6">
                See your repo as a story, not spaghetti.
              </p>
              <p className="text-zinc-500 text-sm mb-1">
                Paste any public GitHub repo to visualize its history.
              </p>
              <p className="text-zinc-600 text-xs">
                PRs become episodes. Branches become arcs. Authors get avatars.
              </p>
            </div>
          </div>
        )}

        {!loading && !error && data && (
          <GitTimeline
            data={data}
            expandedEpisodes={expandedEpisodes}
            focusedEpisode={focusedEpisode}
            onToggleEpisode={toggleEpisode}
            onFocusEpisode={toggleFocus}
          />
        )}
      </main>
    </div>
  );
}

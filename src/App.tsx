import { useState, useCallback } from 'react';
import { useGitData } from './hooks/useGitData';
import { useGitHubAuth } from './hooks/useGitHubAuth';
import { Landing } from './components/Landing';
import { Sidebar } from './components/Sidebar';
import { GitTimeline } from './components/GitTimeline';
import { TokenDialog } from './components/TokenDialog';

type View = 'landing' | 'viz';

export function App() {
  const { data, loading, error, repos, analyze } = useGitData();
  const auth = useGitHubAuth();
  const [expandedEpisodes, setExpandedEpisodes] = useState<Set<string>>(new Set());
  const [focusedEpisode, setFocusedEpisode] = useState<string | null>(null);
  const [repoPath, setRepoPath] = useState('');
  const [view, setView] = useState<View>('landing');

  const handleSelectRepo = useCallback(
    (fullName: string) => {
      setRepoPath(fullName);
      setView('viz');
      setFocusedEpisode(null);
      analyze(fullName, auth.token);
    },
    [analyze, auth.token],
  );

  const goHome = useCallback(() => {
    setView('landing');
  }, []);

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

  // ── Landing page ──
  if (view === 'landing' && !loading) {
    return (
      <>
        <Landing
          onSelectRepo={handleSelectRepo}
          token={auth.token}
          user={auth.user}
          onLogin={auth.login}
          onLogout={auth.logout}
        />
        <TokenDialog
          open={auth.showTokenDialog}
          onClose={auth.closeDialog}
          onSubmit={(t) => auth.setManualToken(t)}
        />
      </>
    );
  }

  // ── Visualization page ──
  return (
    <div className="flex h-screen bg-zinc-950 text-zinc-100">
      <Sidebar
        repoPath={repoPath}
        onRepoPathChange={setRepoPath}
        onAnalyze={() => analyze(repoPath, auth.token)}
        repos={repos}
        data={data}
        loading={loading}
        error={error}
        focusedEpisode={focusedEpisode}
        onFocusEpisode={toggleFocus}
        onGoHome={goHome}
        user={auth.user}
      />

      <main className="flex-1 overflow-hidden">
        {loading && (
          <div className="flex items-center justify-center h-full">
            <div className="text-center fade-in">
              <div className="w-12 h-12 border-2 border-cyan-500 border-t-transparent rounded-full spinner mx-auto mb-4" />
              <p className="text-zinc-400">Analyzing repository...</p>
              <p className="text-zinc-600 text-xs mt-1">{repoPath}</p>
            </div>
          </div>
        )}

        {!loading && error && (
          <div className="flex items-center justify-center h-full">
            <div className="text-center max-w-md fade-in">
              <div className="text-4xl mb-4">:(</div>
              <p className="text-rose-400 mb-2">Analysis failed</p>
              <p className="text-zinc-500 text-sm mb-4">{error}</p>
              <button
                onClick={goHome}
                className="text-sm text-cyan-400 hover:text-cyan-300 transition-colors"
              >
                Back to home
              </button>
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

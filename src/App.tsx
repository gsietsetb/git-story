import { useState, useCallback, useEffect } from 'react';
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
  const [pendingRetry, setPendingRetry] = useState(false);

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

  // Auto-retry after signing in (when there was a private repo error)
  useEffect(() => {
    if (pendingRetry && auth.token && repoPath) {
      setPendingRetry(false);
      analyze(repoPath, auth.token);
    }
  }, [pendingRetry, auth.token, repoPath, analyze]);

  const handleSignInAndRetry = useCallback(() => {
    setPendingRetry(true);
    auth.login();
  }, [auth]);

  const handleTokenSubmitAndRetry = useCallback(
    (t: string) => {
      auth.setManualToken(t);
      setPendingRetry(true);
    },
    [auth],
  );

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

  // Parse error type
  const isPrivateRepoError = error?.includes('NOT_FOUND');
  const isRateLimitError = error?.includes('RATE_LIMIT');
  const isAuthError = error?.includes('AUTH_EXPIRED');
  const cleanError = error
    ?.replace(/^(NOT_FOUND|RATE_LIMIT|AUTH_EXPIRED): /, '')
    || error;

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
            <div className="text-center max-w-lg fade-in px-6">
              {/* Private repo error */}
              {isPrivateRepoError && !auth.isAuthenticated && (
                <>
                  <div className="w-16 h-16 rounded-full bg-zinc-900 border border-zinc-700 flex items-center justify-center mx-auto mb-5">
                    <svg className="w-8 h-8 text-zinc-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 1 0-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 0 0 2.25-2.25v-6.75a2.25 2.25 0 0 0-2.25-2.25H6.75a2.25 2.25 0 0 0-2.25 2.25v6.75a2.25 2.25 0 0 0 2.25 2.25Z" />
                    </svg>
                  </div>
                  <h2 className="text-xl font-semibold text-zinc-100 mb-2">Private repository</h2>
                  <p className="text-zinc-400 text-sm mb-1">
                    <code className="text-zinc-300 bg-zinc-800 px-2 py-0.5 rounded text-xs">{repoPath}</code>
                  </p>
                  <p className="text-zinc-500 text-sm mb-6">
                    This repo is private or doesn't exist. Sign in with GitHub to access your private repositories.
                  </p>
                  <button
                    onClick={handleSignInAndRetry}
                    className="inline-flex items-center gap-2 bg-zinc-100 hover:bg-white text-zinc-900 font-medium text-sm px-5 py-2.5 rounded-lg transition-colors mb-3"
                  >
                    <svg className="w-5 h-5" viewBox="0 0 16 16" fill="currentColor">
                      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
                    </svg>
                    Sign in with GitHub
                  </button>
                  <p className="text-zinc-600 text-xs">
                    Your token stays in your browser. We never store it.
                  </p>
                </>
              )}

              {/* Private repo error but already authenticated */}
              {isPrivateRepoError && auth.isAuthenticated && (
                <>
                  <div className="text-4xl mb-4">:(</div>
                  <p className="text-rose-400 mb-2">Repository not found</p>
                  <p className="text-zinc-500 text-sm mb-2">
                    <code className="text-zinc-300 bg-zinc-800 px-2 py-0.5 rounded text-xs">{repoPath}</code>
                  </p>
                  <p className="text-zinc-500 text-sm mb-4">
                    Signed in as <strong className="text-zinc-300">{auth.user?.login}</strong> but still can't access this repo.
                    Check that the repo exists and you have access.
                  </p>
                </>
              )}

              {/* Rate limit error */}
              {isRateLimitError && (
                <>
                  <div className="text-4xl mb-4">429</div>
                  <p className="text-amber-400 mb-2">Rate limit exceeded</p>
                  <p className="text-zinc-500 text-sm mb-4">{cleanError}</p>
                  {!auth.isAuthenticated && (
                    <button
                      onClick={handleSignInAndRetry}
                      className="inline-flex items-center gap-2 bg-cyan-600 hover:bg-cyan-500 text-white font-medium text-sm px-5 py-2.5 rounded-lg transition-colors mb-3"
                    >
                      <svg className="w-4 h-4" viewBox="0 0 16 16" fill="currentColor">
                        <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
                      </svg>
                      Sign in for higher limits (5,000/hr)
                    </button>
                  )}
                </>
              )}

              {/* Auth expired */}
              {isAuthError && (
                <>
                  <div className="text-4xl mb-4">401</div>
                  <p className="text-rose-400 mb-2">Token expired</p>
                  <p className="text-zinc-500 text-sm mb-4">{cleanError}</p>
                  <button
                    onClick={() => {
                      auth.logout();
                      handleSignInAndRetry();
                    }}
                    className="inline-flex items-center gap-2 bg-cyan-600 hover:bg-cyan-500 text-white font-medium text-sm px-5 py-2.5 rounded-lg transition-colors mb-3"
                  >
                    Sign in again
                  </button>
                </>
              )}

              {/* Generic error */}
              {!isPrivateRepoError && !isRateLimitError && !isAuthError && (
                <>
                  <div className="text-4xl mb-4">:(</div>
                  <p className="text-rose-400 mb-2">Analysis failed</p>
                  <p className="text-zinc-500 text-sm mb-4">{cleanError}</p>
                </>
              )}

              {/* Always show back button */}
              <div className="mt-4">
                <button
                  onClick={goHome}
                  className="text-sm text-cyan-400 hover:text-cyan-300 transition-colors"
                >
                  Back to home
                </button>
              </div>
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

      {/* Token dialog (available in viz view too) */}
      <TokenDialog
        open={auth.showTokenDialog}
        onClose={auth.closeDialog}
        onSubmit={handleTokenSubmitAndRetry}
      />
    </div>
  );
}

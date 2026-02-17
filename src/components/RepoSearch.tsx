import { useState, useRef, useEffect } from 'react';
import { useGitHubSearch, formatStars } from '../hooks/useGitHubSearch';
import type { GitHubRepoResult } from '../hooks/useGitHubSearch';

interface Props {
  onSelect: (repoFullName: string) => void;
  token?: string | null;
  placeholder?: string;
  size?: 'lg' | 'md';
  autoFocus?: boolean;
}

const LANG_COLORS: Record<string, string> = {
  JavaScript: '#f1e05a',
  TypeScript: '#3178c6',
  Python: '#3572A5',
  Rust: '#dea584',
  Go: '#00ADD8',
  Java: '#b07219',
  'C++': '#f34b7d',
  C: '#555555',
  Ruby: '#701516',
  Swift: '#F05138',
  Kotlin: '#A97BFF',
  PHP: '#4F5D95',
  Shell: '#89e051',
  Dart: '#00B4AB',
  Vue: '#41b883',
  Svelte: '#ff3e00',
};

export function RepoSearch({ onSelect, token, placeholder, size = 'lg', autoFocus }: Props) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const { results, loading } = useGitHubSearch(query, token);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (autoFocus && inputRef.current) inputRef.current.focus();
  }, [autoFocus]);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  const handleSelect = (repo: GitHubRepoResult) => {
    setQuery(repo.full_name);
    setOpen(false);
    onSelect(repo.full_name);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && query.trim()) {
      e.preventDefault();
      setOpen(false);
      onSelect(query.trim());
    }
    if (e.key === 'Escape') setOpen(false);
  };

  const isLg = size === 'lg';

  return (
    <div ref={wrapperRef} className="relative w-full">
      <div
        className={`relative flex items-center bg-zinc-900 border border-zinc-700 rounded-2xl 
          focus-within:border-cyan-500 focus-within:ring-2 focus-within:ring-cyan-500/20 
          transition-all ${isLg ? 'px-5 py-4' : 'px-4 py-2.5'}`}
      >
        {/* GitHub icon */}
        <svg
          className={`shrink-0 text-zinc-500 ${isLg ? 'w-6 h-6 mr-4' : 'w-5 h-5 mr-3'}`}
          viewBox="0 0 16 16"
          fill="currentColor"
        >
          <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
        </svg>

        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => query.length >= 2 && setOpen(true)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder || 'Search any GitHub repository...'}
          className={`flex-1 bg-transparent text-zinc-100 placeholder-zinc-500 focus:outline-none ${
            isLg ? 'text-lg' : 'text-sm'
          }`}
        />

        {loading && (
          <div className="w-5 h-5 border-2 border-cyan-500 border-t-transparent rounded-full spinner" />
        )}

        {!loading && query.trim() && (
          <button
            onClick={() => {
              setOpen(false);
              onSelect(query.trim());
            }}
            className={`ml-3 bg-cyan-600 hover:bg-cyan-500 text-white font-medium rounded-xl transition-colors ${
              isLg ? 'px-5 py-2 text-sm' : 'px-4 py-1.5 text-xs'
            }`}
          >
            Visualize
          </button>
        )}
      </div>

      {/* Dropdown */}
      {open && results.length > 0 && (
        <div className="absolute z-50 top-full mt-2 w-full bg-zinc-900 border border-zinc-700 rounded-xl shadow-2xl overflow-hidden">
          {results.map((repo) => (
            <button
              key={repo.full_name}
              onClick={() => handleSelect(repo)}
              className="w-full px-4 py-3 flex items-center gap-3 hover:bg-zinc-800 transition-colors text-left"
            >
              <img
                src={repo.owner.avatar_url}
                alt={repo.owner.login}
                className="w-8 h-8 rounded-full shrink-0 border border-zinc-700"
              />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-zinc-100 truncate">
                    {repo.full_name}
                  </span>
                  {repo.language && (
                    <span className="flex items-center gap-1 text-[10px] text-zinc-500 shrink-0">
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: LANG_COLORS[repo.language] || '#8b8b8b' }}
                      />
                      {repo.language}
                    </span>
                  )}
                </div>
                {repo.description && (
                  <p className="text-xs text-zinc-500 truncate">{repo.description}</p>
                )}
              </div>
              <span className="text-xs text-zinc-500 shrink-0 flex items-center gap-1">
                <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 16 16">
                  <path d="M8 .25a.75.75 0 0 1 .673.418l1.882 3.815 4.21.612a.75.75 0 0 1 .416 1.279l-3.046 2.97.719 4.192a.751.751 0 0 1-1.088.791L8 12.347l-3.766 1.98a.75.75 0 0 1-1.088-.79l.72-4.194L.818 6.374a.75.75 0 0 1 .416-1.28l4.21-.611L7.327.668A.75.75 0 0 1 8 .25z" />
                </svg>
                {formatStars(repo.stargazers_count)}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

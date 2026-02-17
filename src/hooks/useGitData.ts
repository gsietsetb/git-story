import { useState, useCallback, useEffect } from 'react';
import type { GitStoryData } from '../types';

interface RepoEntry {
  name: string;
  path: string;
}

export function useGitData() {
  const [data, setData] = useState<GitStoryData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [repos, setRepos] = useState<RepoEntry[]>([]);

  useEffect(() => {
    fetch('/api/repos')
      .then((r) => r.json())
      .then(setRepos)
      .catch(() => {});
  }, []);

  const analyze = useCallback(async (repoPath: string, token?: string | null) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ repoPath, ...(token ? { token } : {}) }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Analysis failed');
      }
      const result = await res.json();
      setData(result);
    } catch (e: any) {
      setError(e.message);
      setData(null);
    } finally {
      setLoading(false);
    }
  }, []);

  return { data, loading, error, repos, analyze };
}

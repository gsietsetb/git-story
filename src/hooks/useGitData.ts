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
      .then((r) => {
        if (!r.ok) throw new Error('Failed');
        return r.json();
      })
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
      const text = await res.text();
      if (!text) throw new Error('Empty response from server');
      let parsed: any;
      try {
        parsed = JSON.parse(text);
      } catch {
        throw new Error(`Invalid response from server (${res.status})`);
      }
      if (!res.ok) throw new Error(parsed.error || `Analysis failed (${res.status})`);
      setData(parsed);
    } catch (e: any) {
      setError(e.message);
      setData(null);
    } finally {
      setLoading(false);
    }
  }, []);

  return { data, loading, error, repos, analyze };
}

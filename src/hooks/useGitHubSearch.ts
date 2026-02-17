import { useState, useEffect, useRef } from 'react';

export interface GitHubRepoResult {
  full_name: string;
  description: string | null;
  stargazers_count: number;
  language: string | null;
  owner: {
    login: string;
    avatar_url: string;
  };
  html_url: string;
  default_branch: string;
}

export function useGitHubSearch(query: string, token?: string | null) {
  const [results, setResults] = useState<GitHubRepoResult[]>([]);
  const [loading, setLoading] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);

    if (!query || query.length < 2) {
      setResults([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    debounceRef.current = setTimeout(async () => {
      try {
        const headers: Record<string, string> = {
          Accept: 'application/vnd.github+json',
        };
        if (token) headers['Authorization'] = `Bearer ${token}`;

        const res = await fetch(
          `https://api.github.com/search/repositories?q=${encodeURIComponent(query)}&sort=stars&per_page=8`,
          { headers },
        );
        if (!res.ok) throw new Error('Search failed');
        const data = await res.json();
        setResults(data.items || []);
      } catch {
        setResults([]);
      } finally {
        setLoading(false);
      }
    }, 350);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [query, token]);

  return { results, loading };
}

export function useUserRepos(token: string | null) {
  const [repos, setRepos] = useState<GitHubRepoResult[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!token) {
      setRepos([]);
      return;
    }

    setLoading(true);
    fetch('https://api.github.com/user/repos?sort=updated&per_page=20&type=all', {
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
      },
    })
      .then((r) => r.json())
      .then((data) => setRepos(Array.isArray(data) ? data : []))
      .catch(() => setRepos([]))
      .finally(() => setLoading(false));
  }, [token]);

  return { repos, loading };
}

export function formatStars(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k`;
  return String(n);
}

import { useState, useEffect, useCallback } from 'react';

interface GitHubUser {
  login: string;
  avatar_url: string;
  name: string | null;
}

const TOKEN_KEY = 'gitstory_gh_token';

export function useGitHubAuth() {
  const [token, setToken] = useState<string | null>(() => {
    return localStorage.getItem(TOKEN_KEY);
  });
  const [user, setUser] = useState<GitHubUser | null>(null);
  const [loading, setLoading] = useState(false);

  // Check URL hash for OAuth callback token
  useEffect(() => {
    const hash = window.location.hash;
    if (hash.includes('token=')) {
      const params = new URLSearchParams(hash.replace('#', ''));
      const t = params.get('token');
      if (t) {
        localStorage.setItem(TOKEN_KEY, t);
        setToken(t);
        window.history.replaceState(null, '', window.location.pathname);
      }
    }
  }, []);

  // Fetch user info when token is available
  useEffect(() => {
    if (!token) {
      setUser(null);
      return;
    }

    setLoading(true);
    fetch('https://api.github.com/user', {
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
      },
    })
      .then((r) => {
        if (!r.ok) throw new Error('Invalid token');
        return r.json();
      })
      .then(setUser)
      .catch(() => {
        localStorage.removeItem(TOKEN_KEY);
        setToken(null);
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, [token]);

  const [showTokenDialog, setShowTokenDialog] = useState(false);

  const login = useCallback(() => {
    // Try OAuth first, fallback to token dialog
    setShowTokenDialog(true);
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    setToken(null);
    setUser(null);
  }, []);

  const setManualToken = useCallback((t: string) => {
    localStorage.setItem(TOKEN_KEY, t);
    setToken(t);
  }, []);

  const closeDialog = useCallback(() => setShowTokenDialog(false), []);

  return {
    token,
    user,
    loading,
    isAuthenticated: !!token && !!user,
    login,
    logout,
    setManualToken,
    showTokenDialog,
    closeDialog,
  };
}

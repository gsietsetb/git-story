import { useState } from 'react';

interface Props {
  open: boolean;
  onClose: () => void;
  onSubmit: (token: string) => void;
}

export function TokenDialog({ open, onClose, onSubmit }: Props) {
  const [token, setToken] = useState('');
  const [validating, setValidating] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  const handleSubmit = async () => {
    if (!token.trim()) return;
    setValidating(true);
    setError('');

    try {
      const res = await fetch('https://api.github.com/user', {
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: `Bearer ${token.trim()}`,
        },
      });
      if (!res.ok) throw new Error('Invalid token');
      onSubmit(token.trim());
      setToken('');
      onClose();
    } catch {
      setError('Invalid token. Please check and try again.');
    } finally {
      setValidating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm">
      <div className="bg-zinc-900 border border-zinc-700 rounded-2xl shadow-2xl max-w-md w-full mx-4 p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-zinc-100">Connect GitHub</h3>
          <button onClick={onClose} className="text-zinc-500 hover:text-zinc-300 transition-colors">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <p className="text-sm text-zinc-400 mb-4">
          To access your private repositories, create a{' '}
          <a
            href="https://github.com/settings/tokens/new?scopes=repo&description=Git+Story"
            target="_blank"
            rel="noopener noreferrer"
            className="text-cyan-400 hover:text-cyan-300 underline"
          >
            Personal Access Token
          </a>{' '}
          with <code className="text-xs bg-zinc-800 px-1.5 py-0.5 rounded">repo</code> scope, then paste it below.
        </p>

        <div className="space-y-3">
          <input
            type="password"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSubmit()}
            placeholder="ghp_xxxxxxxxxxxxxxxxxxxx"
            className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-4 py-2.5 text-sm text-zinc-200 placeholder-zinc-600 focus:outline-none focus:border-cyan-600 font-mono"
            autoFocus
          />

          {error && <p className="text-xs text-rose-400">{error}</p>}

          <button
            onClick={handleSubmit}
            disabled={!token.trim() || validating}
            className="w-full bg-cyan-600 hover:bg-cyan-500 disabled:bg-zinc-700 disabled:text-zinc-500 text-white text-sm font-medium py-2.5 rounded-lg transition-colors"
          >
            {validating ? 'Validating...' : 'Connect'}
          </button>
        </div>

        <div className="mt-4 pt-4 border-t border-zinc-800">
          <p className="text-[10px] text-zinc-600 leading-relaxed">
            Your token is stored locally in your browser and never sent to our servers.
            It's only used to call the GitHub API directly.
          </p>
        </div>
      </div>
    </div>
  );
}

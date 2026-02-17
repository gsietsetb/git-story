import { RepoSearch } from './RepoSearch';
import { formatStars } from '../hooks/useGitHubSearch';
import { useUserRepos } from '../hooks/useGitHubSearch';
import type { GitHubRepoResult } from '../hooks/useGitHubSearch';

interface Props {
  onSelectRepo: (fullName: string) => void;
  token: string | null;
  user: { login: string; avatar_url: string; name: string | null } | null;
  onLogin: () => void;
  onLogout: () => void;
}

const EXAMPLES = [
  {
    name: 'facebook/react',
    description: 'The library for web and native user interfaces',
    stars: 234000,
    language: 'JavaScript',
    color: '#61dafb',
    avatar: 'https://avatars.githubusercontent.com/u/69631?v=4',
  },
  {
    name: 'vercel/next.js',
    description: 'The React Framework',
    stars: 131000,
    language: 'JavaScript',
    color: '#ffffff',
    avatar: 'https://avatars.githubusercontent.com/u/14985020?v=4',
  },
  {
    name: 'sveltejs/svelte',
    description: 'Cybernetically enhanced web apps',
    stars: 82000,
    language: 'JavaScript',
    color: '#ff3e00',
    avatar: 'https://avatars.githubusercontent.com/u/23617963?v=4',
  },
  {
    name: 'tailwindlabs/tailwindcss',
    description: 'A utility-first CSS framework',
    stars: 86000,
    language: 'TypeScript',
    color: '#06b6d4',
    avatar: 'https://avatars.githubusercontent.com/u/67109815?v=4',
  },
  {
    name: 'denoland/deno',
    description: 'A modern runtime for JavaScript and TypeScript',
    stars: 101000,
    language: 'Rust',
    color: '#ffffff',
    avatar: 'https://avatars.githubusercontent.com/u/42048915?v=4',
  },
  {
    name: 'golang/go',
    description: 'The Go programming language',
    stars: 126000,
    language: 'Go',
    color: '#00ADD8',
    avatar: 'https://avatars.githubusercontent.com/u/4314092?v=4',
  },
];

const FEATURES = [
  {
    icon: (
      <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M13.19 8.688a4.5 4.5 0 0 1 1.242 7.244l-4.5 4.5a4.5 4.5 0 0 1-6.364-6.364l1.757-1.757m13.35-.622 1.757-1.757a4.5 4.5 0 0 0-6.364-6.364l-4.5 4.5a4.5 4.5 0 0 0 1.242 7.244" />
      </svg>
    ),
    title: 'PRs as episodes',
    desc: 'Each Pull Request becomes a visual arc — see the story of every feature.',
  },
  {
    icon: (
      <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M17.982 18.725A7.488 7.488 0 0 0 12 15.75a7.488 7.488 0 0 0-5.982 2.975m11.963 0a9 9 0 1 0-11.963 0m11.963 0A8.966 8.966 0 0 1 12 21a8.966 8.966 0 0 1-5.982-2.275M15 9.75a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
      </svg>
    ),
    title: 'Author avatars',
    desc: 'See who wrote what with GitHub profile photos on every branch.',
  },
  {
    icon: (
      <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6A2.25 2.25 0 0 1 6 3.75h2.25A2.25 2.25 0 0 1 10.5 6v2.25a2.25 2.25 0 0 1-2.25 2.25H6a2.25 2.25 0 0 1-2.25-2.25V6ZM3.75 15.75A2.25 2.25 0 0 1 6 13.5h2.25a2.25 2.25 0 0 1 2.25 2.25V18a2.25 2.25 0 0 1-2.25 2.25H6A2.25 2.25 0 0 1 3.75 18v-2.25ZM13.5 6a2.25 2.25 0 0 1 2.25-2.25H18A2.25 2.25 0 0 1 20.25 6v2.25A2.25 2.25 0 0 1 18 10.5h-2.25a2.25 2.25 0 0 1-2.25-2.25V6ZM13.5 15.75a2.25 2.25 0 0 1 2.25-2.25H18a2.25 2.25 0 0 1 2.25 2.25V18A2.25 2.25 0 0 1 18 20.25h-2.25a2.25 2.25 0 0 1-2.25-2.25v-2.25Z" />
      </svg>
    ),
    title: 'Multi-trunk detection',
    desc: 'Automatically finds main, develop, staging — shows them as parallel trunks.',
  },
  {
    icon: (
      <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z" />
      </svg>
    ),
    title: 'Focus mode',
    desc: 'Click any branch to focus — dims everything else, shows details on hover.',
  },
  {
    icon: (
      <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 1 0-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 0 0 2.25-2.25v-6.75a2.25 2.25 0 0 0-2.25-2.25H6.75a2.25 2.25 0 0 0-2.25 2.25v6.75a2.25 2.25 0 0 0 2.25 2.25Z" />
      </svg>
    ),
    title: 'Private repos',
    desc: 'Connect your GitHub account to visualize private repositories too.',
  },
  {
    icon: (
      <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 13.5l10.5-11.25L12 10.5h8.25L9.75 21.75 12 13.5H3.75z" />
      </svg>
    ),
    title: 'Instant — no install',
    desc: 'Paste a repo URL and see results in seconds. Pure GitHub API, nothing to install.',
  },
];

export function Landing({ onSelectRepo, token, user, onLogin, onLogout }: Props) {
  const { repos: userRepos } = useUserRepos(token);

  return (
    <div className="min-h-screen bg-zinc-950 overflow-auto">
      {/* ── Nav ───────────────────────────── */}
      <nav className="fixed top-0 left-0 right-0 z-50 bg-zinc-950/80 backdrop-blur-md border-b border-zinc-800/50">
        <div className="max-w-6xl mx-auto px-6 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-lg font-bold bg-gradient-to-r from-cyan-400 to-blue-500 bg-clip-text text-transparent">
              Git Story
            </span>
            <span className="text-[10px] text-zinc-600 border border-zinc-800 rounded px-1.5 py-0.5">
              beta
            </span>
          </div>

          {user ? (
            <div className="flex items-center gap-3">
              <img src={user.avatar_url} alt="" className="w-7 h-7 rounded-full border border-zinc-700" />
              <span className="text-sm text-zinc-300">{user.login}</span>
              <button
                onClick={onLogout}
                className="text-xs text-zinc-500 hover:text-zinc-300 transition-colors"
              >
                Sign out
              </button>
            </div>
          ) : (
            <button
              onClick={onLogin}
              className="flex items-center gap-2 text-sm text-zinc-300 hover:text-white border border-zinc-700 hover:border-zinc-500 rounded-lg px-3 py-1.5 transition-colors"
            >
              <svg className="w-4 h-4" viewBox="0 0 16 16" fill="currentColor">
                <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
              </svg>
              Sign in with GitHub
            </button>
          )}
        </div>
      </nav>

      {/* ── Hero ───────────────────────────── */}
      <section className="pt-32 pb-16 px-6">
        <div className="max-w-3xl mx-auto text-center">
          <h1 className="text-5xl sm:text-7xl font-extrabold leading-tight mb-6">
            <span className="bg-gradient-to-r from-cyan-300 via-blue-400 to-purple-500 bg-clip-text text-transparent">
              See your repo
            </span>
            <br />
            <span className="text-zinc-100">as a story</span>
          </h1>
          <p className="text-lg sm:text-xl text-zinc-400 max-w-xl mx-auto mb-10">
            PRs become episodes. Branches become arcs. Authors get avatars.
            <br className="hidden sm:block" />
            Paste any GitHub repo and see its history come alive.
          </p>

          <div className="max-w-2xl mx-auto">
            <RepoSearch onSelect={onSelectRepo} token={token} autoFocus />
          </div>

          <p className="mt-4 text-xs text-zinc-600">
            Works with any public repo. Sign in to access private repos.
          </p>
        </div>
      </section>

      {/* ── User's repos (if authenticated) ── */}
      {user && userRepos.length > 0 && (
        <section className="pb-12 px-6">
          <div className="max-w-5xl mx-auto">
            <h2 className="text-sm font-medium text-zinc-500 mb-4 flex items-center gap-2">
              <img src={user.avatar_url} alt="" className="w-5 h-5 rounded-full" />
              Your repositories
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
              {userRepos.slice(0, 12).map((repo) => (
                <UserRepoCard
                  key={repo.full_name}
                  repo={repo}
                  onClick={() => onSelectRepo(repo.full_name)}
                />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ── Example repos ──────────────────── */}
      <section className="py-16 px-6 border-t border-zinc-900">
        <div className="max-w-5xl mx-auto">
          <h2 className="text-center text-2xl font-bold text-zinc-100 mb-2">
            Try with a popular repo
          </h2>
          <p className="text-center text-zinc-500 text-sm mb-10">
            Click any repo below to see its Git story instantly
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {EXAMPLES.map((ex) => (
              <ExampleCard key={ex.name} example={ex} onClick={() => onSelectRepo(ex.name)} />
            ))}
          </div>
        </div>
      </section>

      {/* ── Features ───────────────────────── */}
      <section className="py-20 px-6 border-t border-zinc-900">
        <div className="max-w-5xl mx-auto">
          <h2 className="text-center text-2xl font-bold text-zinc-100 mb-2">
            Git visualization, reimagined
          </h2>
          <p className="text-center text-zinc-500 text-sm mb-12">
            Not just a graph. A narrative.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {FEATURES.map((f) => (
              <div key={f.title} className="bg-zinc-900/50 border border-zinc-800 rounded-xl p-5">
                <div className="text-cyan-400 mb-3">{f.icon}</div>
                <h3 className="text-sm font-semibold text-zinc-100 mb-1">{f.title}</h3>
                <p className="text-xs text-zinc-500 leading-relaxed">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── How it works ───────────────────── */}
      <section className="py-16 px-6 border-t border-zinc-900">
        <div className="max-w-3xl mx-auto text-center">
          <h2 className="text-2xl font-bold text-zinc-100 mb-10">How it works</h2>
          <div className="grid grid-cols-3 gap-8">
            <div>
              <div className="w-12 h-12 rounded-full bg-cyan-950 border border-cyan-800 text-cyan-400 text-lg font-bold flex items-center justify-center mx-auto mb-3">
                1
              </div>
              <h3 className="text-sm font-medium text-zinc-200 mb-1">Paste a repo</h3>
              <p className="text-xs text-zinc-500">Any public GitHub repo, or sign in for private ones</p>
            </div>
            <div>
              <div className="w-12 h-12 rounded-full bg-cyan-950 border border-cyan-800 text-cyan-400 text-lg font-bold flex items-center justify-center mx-auto mb-3">
                2
              </div>
              <h3 className="text-sm font-medium text-zinc-200 mb-1">We analyze</h3>
              <p className="text-xs text-zinc-500">Branches, PRs, merges, authors — all via GitHub API</p>
            </div>
            <div>
              <div className="w-12 h-12 rounded-full bg-cyan-950 border border-cyan-800 text-cyan-400 text-lg font-bold flex items-center justify-center mx-auto mb-3">
                3
              </div>
              <h3 className="text-sm font-medium text-zinc-200 mb-1">See the story</h3>
              <p className="text-xs text-zinc-500">Interactive tree with avatars, focus mode, and tooltips</p>
            </div>
          </div>
        </div>
      </section>

      {/* ── Footer CTA ─────────────────────── */}
      <section className="py-20 px-6 border-t border-zinc-900">
        <div className="max-w-2xl mx-auto text-center">
          <h2 className="text-3xl font-bold text-zinc-100 mb-3">Ready to see your story?</h2>
          <p className="text-zinc-500 mb-8">It takes 3 seconds. No sign-up required.</p>
          <RepoSearch onSelect={onSelectRepo} token={token} size="md" placeholder="owner/repo" />
        </div>
      </section>

      {/* ── Footer ─────────────────────────── */}
      <footer className="py-8 px-6 border-t border-zinc-900 text-center">
        <p className="text-xs text-zinc-600">
          Built with React + Vercel.{' '}
          <a
            href="https://github.com/gsietsetb/git-story"
            target="_blank"
            rel="noopener noreferrer"
            className="text-zinc-500 hover:text-cyan-400 transition-colors"
          >
            View source on GitHub
          </a>
        </p>
      </footer>
    </div>
  );
}

function ExampleCard({
  example,
  onClick,
}: {
  example: (typeof EXAMPLES)[number];
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="text-left bg-zinc-900/60 border border-zinc-800 rounded-xl p-5 hover:border-zinc-600 hover:bg-zinc-900 transition-all group"
    >
      <div className="flex items-center gap-3 mb-3">
        <img
          src={example.avatar}
          alt=""
          className="w-10 h-10 rounded-full border border-zinc-700"
        />
        <div className="flex-1 min-w-0">
          <div className="text-sm font-semibold text-zinc-100 group-hover:text-cyan-400 transition-colors truncate">
            {example.name}
          </div>
          <div className="flex items-center gap-2 text-xs text-zinc-500">
            <span className="flex items-center gap-1">
              <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 16 16">
                <path d="M8 .25a.75.75 0 0 1 .673.418l1.882 3.815 4.21.612a.75.75 0 0 1 .416 1.279l-3.046 2.97.719 4.192a.751.751 0 0 1-1.088.791L8 12.347l-3.766 1.98a.75.75 0 0 1-1.088-.79l.72-4.194L.818 6.374a.75.75 0 0 1 .416-1.28l4.21-.611L7.327.668A.75.75 0 0 1 8 .25z" />
              </svg>
              {formatStars(example.stars)}
            </span>
            <span style={{ color: example.color }}>{example.language}</span>
          </div>
        </div>
      </div>
      <p className="text-xs text-zinc-500 leading-relaxed">{example.description}</p>

      {/* Mini preview decoration */}
      <div className="mt-4 h-16 relative overflow-hidden rounded-lg bg-zinc-950 border border-zinc-800/50">
        <svg width="100%" height="64" className="opacity-30 group-hover:opacity-50 transition-opacity">
          <line x1="50%" y1="0" x2="50%" y2="64" stroke={example.color} strokeWidth="2" opacity="0.5" />
          <path
            d={`M ${50}% 10 C ${30}% 10, ${25}% 35, ${50}% 35`}
            stroke="#10b981"
            strokeWidth="1.5"
            fill="none"
            opacity="0.6"
          />
          <path
            d={`M ${50}% 25 C ${70}% 25, ${75}% 50, ${50}% 50`}
            stroke="#f59e0b"
            strokeWidth="1.5"
            fill="none"
            opacity="0.6"
          />
          <path
            d={`M ${50}% 40 C ${35}% 40, ${30}% 58, ${50}% 58`}
            stroke="#10b981"
            strokeWidth="1.5"
            fill="none"
            opacity="0.6"
          />
          <circle cx="50%" cy="10" r="2" fill={example.color} />
          <circle cx="50%" cy="35" r="2" fill="#10b981" />
          <circle cx="50%" cy="50" r="2" fill="#f59e0b" />
          <circle cx="50%" cy="58" r="2" fill="#10b981" />
        </svg>
      </div>
    </button>
  );
}

function UserRepoCard({
  repo,
  onClick,
}: {
  repo: GitHubRepoResult;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="text-left bg-zinc-900/60 border border-zinc-800 rounded-lg px-3 py-2.5 hover:border-cyan-800 hover:bg-zinc-900 transition-all group"
    >
      <div className="text-xs font-medium text-zinc-300 group-hover:text-cyan-400 transition-colors truncate">
        {repo.full_name.split('/')[1]}
      </div>
      {repo.description && (
        <p className="text-[10px] text-zinc-600 truncate mt-0.5">{repo.description}</p>
      )}
    </button>
  );
}

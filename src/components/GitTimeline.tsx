import { useRef, useEffect, useMemo, useState } from 'react';
import type { GitStoryData, Episode, TrunkBranch } from '../types';
import { STATUS_COLORS, TRUNK_COLORS } from '../types';

interface Props {
  data: GitStoryData;
  expandedEpisodes: Set<string>;
  focusedEpisode: string | null;
  onToggleEpisode: (id: string) => void;
  onFocusEpisode: (id: string) => void;
}

const SVG_W = 1100;
const TOP_PAD = 70;
const BOT_PAD = 60;
const TRUNK_GAP = 200;
const MIN_ARC_OFFSET = 50;
const ARC_LANE_STEP = 36;
const MAX_ARC_OFFSET = 260;

export function GitTimeline({
  data,
  expandedEpisodes,
  focusedEpisode,
  onToggleEpisode,
  onFocusEpisode,
}: Props) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [hoveredEp, setHoveredEp] = useState<string | null>(null);
  const [tooltip, setTooltip] = useState<{ x: number; y: number; ep: Episode } | null>(null);

  const { trunks } = data;
  const hasTrunks = trunks.length > 1;

  // ── Primary trunk is the one with most commits ──
  const primaryTrunk = useMemo(
    () => trunks.reduce((best, t) => (t.commits.length > best.commits.length ? t : best)),
    [trunks],
  );

  // ── Adaptive commit spacing based on primary trunk ──
  const primaryCount = primaryTrunk.commits.length;
  const COMMIT_H = Math.max(6, Math.min(40, 4200 / Math.max(primaryCount, 1)));
  const totalHeight = primaryCount * COMMIT_H + TOP_PAD + BOT_PAD;

  const commitY = (idx: number) => TOP_PAD + idx * COMMIT_H;

  // ── Trunk X positions ──
  const trunkX = useMemo(() => {
    const map = new Map<string, number>();
    if (trunks.length === 1) {
      map.set(trunks[0].name, SVG_W / 2);
    } else {
      // Place trunks evenly. Primary trunk gets center, others spread around.
      const center = SVG_W / 2;
      // Order: smaller trunks on right (main), primary on left (develop)
      const sorted = [...trunks].sort((a, b) => b.commits.length - a.commits.length);
      const totalWidth = (sorted.length - 1) * TRUNK_GAP;
      const startX = center - totalWidth / 2;
      sorted.forEach((t, i) => map.set(t.name, startX + i * TRUNK_GAP));
    }
    return map;
  }, [trunks]);

  // ── Index maps per trunk ──
  const trunkIdxMaps = useMemo(() => {
    const maps = new Map<string, Map<string, number>>();
    for (const trunk of trunks) {
      const m = new Map<string, number>();
      trunk.commits.forEach((c, i) => m.set(c.hash, i));
      maps.set(trunk.name, m);
    }
    return maps;
  }, [trunks]);

  // ── Arc offset ──
  const arcOffset = (ep: Episode) => {
    const base = MIN_ARC_OFFSET + ep.lane * ARC_LANE_STEP;
    const boost = Math.min(60, ep.commits.length * 8);
    return Math.min(MAX_ARC_OFFSET, base + boost);
  };

  // ── Arc path ──
  function arcPath(ep: Episode): string {
    const tx = trunkX.get(ep.parentTrunk) ?? SVG_W / 2;
    const y1 = commitY(ep.forkCommitIndex);
    const offset = arcOffset(ep) * (ep.side === 'left' ? -1 : 1);
    const cx = tx + offset;

    if (ep.mergeCommitIndex != null) {
      const y2 = commitY(ep.mergeCommitIndex);
      return `M ${tx} ${y1} C ${cx} ${y1}, ${cx} ${y2}, ${tx} ${y2}`;
    }
    const dangleY = Math.min(y1 + ep.commits.length * COMMIT_H + 60, totalHeight - BOT_PAD);
    return `M ${tx} ${y1} C ${cx} ${y1}, ${cx} ${dangleY - 20}, ${cx} ${dangleY}`;
  }

  function arcStroke(ep: Episode) {
    return Math.min(5, 2 + ep.commits.length * 0.3);
  }

  // ── Scroll to bottom on load ──
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [data]);

  const activeEp = hoveredEp || focusedEpisode;

  return (
    <div ref={scrollRef} className="h-full overflow-auto bg-zinc-950">
      {/* Tooltip */}
      {tooltip && (
        <div
          className="fixed z-50 pointer-events-none"
          style={{ left: tooltip.x + 16, top: tooltip.y - 10 }}
        >
          <div className="bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 shadow-xl max-w-xs">
            <div className="flex items-center gap-2 mb-1">
              <span
                className="w-2 h-2 rounded-full"
                style={{ background: STATUS_COLORS[tooltip.ep.status] }}
              />
              <span className="text-sm font-semibold text-zinc-100">{tooltip.ep.displayName}</span>
            </div>
            <div className="text-xs text-zinc-400 space-y-0.5">
              <div className="flex items-center gap-1.5">
                {tooltip.ep.authorAvatar && (
                  <img src={tooltip.ep.authorAvatar} alt="" className="w-4 h-4 rounded-full" />
                )}
                <span>{tooltip.ep.author}</span>
                {tooltip.ep.prNumber && (
                  <span className="text-zinc-600">#{tooltip.ep.prNumber}</span>
                )}
              </div>
              {(tooltip.ep.insertions > 0 || tooltip.ep.deletions > 0) && (
                <div>
                  +{tooltip.ep.insertions} -{tooltip.ep.deletions} · {tooltip.ep.filesChanged} files
                </div>
              )}
              <div className="text-zinc-500">
                {tooltip.ep.status === 'merged'
                  ? `Merged → ${tooltip.ep.parentTrunk}`
                  : tooltip.ep.status === 'orphan'
                    ? 'Orphan (30+ days)'
                    : 'Active'}{' '}
                · from {tooltip.ep.parentTrunk}
              </div>
            </div>
          </div>
        </div>
      )}

      <svg
        width={SVG_W}
        height={totalHeight}
        className="mx-auto block"
        style={{ minHeight: '100%' }}
        onMouseMove={(e) => {
          if (tooltip) setTooltip((prev) => (prev ? { ...prev, x: e.clientX, y: e.clientY } : null));
        }}
      >
        <defs>
          {trunks.map((trunk) => {
            const color = TRUNK_COLORS[trunk.name] || '#06b6d4';
            return (
              <linearGradient key={trunk.name} id={`grad-${trunk.name}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={color} stopOpacity={0.2} />
                <stop offset="20%" stopColor={color} />
                <stop offset="80%" stopColor={color} />
                <stop offset="100%" stopColor={color} stopOpacity={0.2} />
              </linearGradient>
            );
          })}
          <clipPath id="avatar-clip">
            <circle cx="0" cy="0" r="10" />
          </clipPath>
        </defs>

        {/* ── Trunk lines ─── */}
        {trunks.map((trunk) => {
          const tx = trunkX.get(trunk.name)!;
          const color = TRUNK_COLORS[trunk.name] || '#06b6d4';
          const isPrimary = trunk.name === primaryTrunk.name;

          return (
            <g key={trunk.name}>
              {/* Glow */}
              <line
                x1={tx} y1={TOP_PAD - 20} x2={tx} y2={totalHeight - BOT_PAD + 10}
                stroke={color} strokeWidth={isPrimary ? 10 : 8} opacity={0.06}
                strokeLinecap="round"
              />
              {/* Line */}
              <line
                x1={tx} y1={TOP_PAD - 20} x2={tx} y2={totalHeight - BOT_PAD + 10}
                stroke={`url(#grad-${trunk.name})`}
                strokeWidth={isPrimary ? 3.5 : 2.5}
                strokeLinecap="round"
              />
              {/* Label */}
              <text
                x={tx} y={TOP_PAD - 32}
                fill={color} fontSize={13} fontWeight={700} textAnchor="middle"
              >
                {trunk.name}
              </text>
              {/* Commit count badge */}
              <text
                x={tx} y={TOP_PAD - 18}
                fill={color} fontSize={9} fontWeight={400} textAnchor="middle" opacity={0.5}
              >
                {trunk.commits.length} commits
              </text>
            </g>
          );
        })}

        {/* ── Inter-trunk merge arrows ─── */}
        {data.trunkMerges.map((tm, i) => {
          const fromX = trunkX.get(tm.fromTrunk) ?? 0;
          const toX = trunkX.get(tm.toTrunk) ?? 0;
          const fromY = commitY(tm.fromCommitIndex);
          const toY = commitY(tm.toCommitIndex);
          const midX = (fromX + toX) / 2;
          const midY = (fromY + toY) / 2;
          const fromColor = TRUNK_COLORS[tm.fromTrunk] || '#06b6d4';

          return (
            <g key={`tm-${i}`} opacity={activeEp ? 0.08 : 0.4}>
              <path
                d={`M ${fromX} ${fromY} Q ${midX} ${midY - 15}, ${toX} ${toY}`}
                stroke={fromColor}
                strokeWidth={1.5}
                fill="none"
                strokeDasharray="6,3"
              />
              {/* Arrow head */}
              <circle cx={toX} cy={toY} r={3} fill={fromColor} />
            </g>
          );
        })}

        {/* ── Episode arcs ─── */}
        {data.episodes.map((ep) => {
          const color = STATUS_COLORS[ep.status];
          const isActive = activeEp === ep.id;
          const isDimmed = !!activeEp && !isActive;
          const tx = trunkX.get(ep.parentTrunk) ?? SVG_W / 2;

          return (
            <g
              key={ep.id}
              opacity={isDimmed ? 0.06 : 1}
              style={{ transition: 'opacity 0.25s ease' }}
              onMouseEnter={(e) => {
                setHoveredEp(ep.id);
                setTooltip({ x: e.clientX, y: e.clientY, ep });
              }}
              onMouseLeave={() => {
                setHoveredEp(null);
                setTooltip(null);
              }}
              onClick={() => onFocusEpisode(ep.id)}
              className="cursor-pointer"
            >
              {/* Glow on active */}
              {isActive && (
                <path
                  d={arcPath(ep)}
                  stroke={color}
                  strokeWidth={arcStroke(ep) + 6}
                  fill="none"
                  opacity={0.15}
                  strokeLinecap="round"
                />
              )}
              {/* Arc */}
              <path
                d={arcPath(ep)}
                stroke={color}
                strokeWidth={isActive ? arcStroke(ep) + 1 : arcStroke(ep)}
                fill="none"
                opacity={isActive ? 0.9 : 0.45}
                strokeLinecap="round"
                strokeDasharray={ep.status === 'orphan' ? '6,4' : undefined}
              />
              {/* Fork dot */}
              <circle
                cx={tx}
                cy={commitY(ep.forkCommitIndex)}
                r={isActive ? 5 : 3}
                fill={color}
                opacity={isActive ? 1 : 0.5}
              />
              {/* Merge dot */}
              {ep.mergeCommitIndex != null && (
                <circle
                  cx={tx}
                  cy={commitY(ep.mergeCommitIndex)}
                  r={isActive ? 5 : 3}
                  fill={color}
                  opacity={isActive ? 1 : 0.35}
                />
              )}
              {/* Unmerged end dot */}
              {ep.mergeCommitIndex == null && (
                <circle
                  cx={tx + arcOffset(ep) * (ep.side === 'left' ? -1 : 1)}
                  cy={Math.min(
                    commitY(ep.forkCommitIndex) + ep.commits.length * COMMIT_H + 60,
                    totalHeight - BOT_PAD,
                  )}
                  r={3}
                  fill={color}
                  opacity={0.5}
                />
              )}
              {/* Avatar + Branch label at arc midpoint */}
              {(() => {
                const midX = tx + arcOffset(ep) * (ep.side === 'left' ? -1 : 1);
                const midY =
                  commitY(ep.forkCommitIndex) +
                  (ep.mergeCommitIndex != null
                    ? (commitY(ep.mergeCommitIndex) - commitY(ep.forkCommitIndex)) / 2
                    : 30);
                const hasAvatar = !!ep.authorAvatar;
                const avatarR = isActive ? 12 : 9;
                const labelDx = ep.side === 'left' ? -(avatarR + 6) : avatarR + 6;

                return (
                  <g>
                    {hasAvatar && (
                      <g transform={`translate(${midX}, ${midY})`}>
                        <circle r={avatarR + 1.5} fill={color} opacity={isActive ? 0.8 : 0.3} />
                        <clipPath id={`clip-${ep.id}`}>
                          <circle r={avatarR} />
                        </clipPath>
                        <image
                          href={ep.authorAvatar}
                          x={-avatarR}
                          y={-avatarR}
                          width={avatarR * 2}
                          height={avatarR * 2}
                          clipPath={`url(#clip-${ep.id})`}
                        />
                      </g>
                    )}
                    <text
                      x={midX}
                      y={hasAvatar ? midY + avatarR + 12 : midY}
                      fill={color}
                      fontSize={isActive ? 11 : 9}
                      fontWeight={isActive ? 700 : 500}
                      textAnchor={hasAvatar ? 'middle' : ep.side === 'left' ? 'end' : 'start'}
                      dx={hasAvatar ? 0 : labelDx}
                      opacity={isActive ? 1 : 0.55}
                    >
                      {truncate(ep.displayName, 28)}
                      {ep.prNumber && (
                        <tspan fontSize={8} opacity={0.4}>
                          {' '}
                          #{ep.prNumber}
                        </tspan>
                      )}
                    </text>
                  </g>
                );
              })()}
            </g>
          );
        })}

        {/* ── Trunk commit dots (sparse, only merges) ─── */}
        {trunks.map((trunk) => {
          const tx = trunkX.get(trunk.name)!;
          const color = TRUNK_COLORS[trunk.name] || '#06b6d4';
          return trunk.commits.map((c, i) => {
            if (!c.isMerge && COMMIT_H < 12) return null;
            const y = commitY(i);
            return (
              <circle
                key={c.hash}
                cx={tx}
                cy={y}
                r={c.isMerge ? 3 : 1.5}
                fill={c.isMerge ? color : '#3f3f46'}
                opacity={activeEp ? 0.08 : c.isMerge ? 0.35 : 0.25}
              />
            );
          });
        })}

        {/* ── Time labels ─── */}
        {[0, 0.25, 0.5, 0.75, 1].map((pct) => {
          const idx = Math.min(Math.floor(pct * (primaryCount - 1)), primaryCount - 1);
          const c = primaryTrunk.commits[idx];
          if (!c) return null;
          const y = commitY(idx);
          const rightmostX = Math.max(...Array.from(trunkX.values()));
          return (
            <text
              key={pct}
              x={rightmostX + 24}
              y={y + 3}
              fill="#3f3f46"
              fontSize={9}
              fontFamily="JetBrains Mono, monospace"
            >
              {fmtDate(c.date)}
            </text>
          );
        })}
      </svg>
    </div>
  );
}

function truncate(s: string, max: number): string {
  return s.length > max ? s.slice(0, max) + '\u2026' : s;
}

function fmtDate(iso: string) {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: '2-digit' });
}

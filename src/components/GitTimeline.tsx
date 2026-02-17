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

const SVG_W = 1200;
const TOP_PAD = 80;
const BOT_PAD = 60;
const TRUNK_GAP = 220;
const MIN_ARC_OFFSET = 50;
const ARC_LANE_STEP = 36;
const MAX_ARC_OFFSET = 240;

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
  const rootTrunkName = data.rootTrunkName || data.mainBranch;

  // ── Root trunk (main/master) ──
  const rootTrunk = useMemo(
    () => trunks.find((t) => t.name === rootTrunkName) || trunks[0],
    [trunks, rootTrunkName],
  );
  const secondaryTrunks = useMemo(
    () => trunks.filter((t) => t.name !== rootTrunkName),
    [trunks, rootTrunkName],
  );

  // ── Unified time axis ──
  const { minTs, maxTs, contentHeight, totalHeight, timeY } = useMemo(() => {
    const allTs: number[] = [];
    for (const trunk of trunks) {
      for (const c of trunk.commits) {
        if (c.timestamp > 0) allTs.push(c.timestamp);
      }
    }
    if (allTs.length === 0) allTs.push(Date.now());
    const min = Math.min(...allTs);
    const max = Math.max(...allTs);

    const longestTrunk = Math.max(...trunks.map((t) => t.commits.length));
    const commitH = Math.max(6, Math.min(40, 4200 / Math.max(longestTrunk, 1)));
    const content = longestTrunk * commitH;
    const total = content + TOP_PAD + BOT_PAD;

    const fn = (ts: number) => {
      const range = max - min || 1;
      const t = (ts - min) / range;
      return TOP_PAD + t * content;
    };

    return { minTs: min, maxTs: max, contentHeight: content, totalHeight: total, timeY: fn };
  }, [trunks]);

  // ── Trunk X positions: root at center, secondaries offset ──
  const trunkX = useMemo(() => {
    const map = new Map<string, number>();
    const rootX = SVG_W / 2;
    map.set(rootTrunkName, rootX);

    secondaryTrunks.forEach((t, i) => {
      const side = i % 2 === 0 ? 1 : -1;
      const offset = TRUNK_GAP * (Math.floor(i / 2) + 1);
      map.set(t.name, rootX + side * offset);
    });

    return map;
  }, [rootTrunkName, secondaryTrunks]);

  const rootX = trunkX.get(rootTrunkName) ?? SVG_W / 2;

  // ── Helper: get timestamp for a commit index on a given trunk ──
  const commitTs = (trunkName: string, idx: number): number => {
    const trunk = trunks.find((t) => t.name === trunkName);
    return trunk?.commits[idx]?.timestamp ?? minTs;
  };

  // ── Arc offset ──
  const arcOffset = (ep: Episode) => {
    const base = MIN_ARC_OFFSET + ep.lane * ARC_LANE_STEP;
    const boost = Math.min(60, ep.commits.length * 8);
    return Math.min(MAX_ARC_OFFSET, base + boost);
  };

  // ── Arc path (time-based Y) ──
  function arcPath(ep: Episode): string {
    const tx = trunkX.get(ep.parentTrunk) ?? rootX;
    const y1 = timeY(commitTs(ep.parentTrunk, ep.forkCommitIndex));
    const offset = arcOffset(ep) * (ep.side === 'left' ? -1 : 1);
    const cx = tx + offset;

    if (ep.mergeCommitIndex != null) {
      const y2 = timeY(commitTs(ep.parentTrunk, ep.mergeCommitIndex));
      return `M ${tx} ${y1} C ${cx} ${y1}, ${cx} ${y2}, ${tx} ${y2}`;
    }
    const dangleY = Math.min(y1 + 80, totalHeight - BOT_PAD);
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
        </defs>

        {/* ── ROOT TRUNK (main/master) — full height ─── */}
        {(() => {
          const color = TRUNK_COLORS[rootTrunk.name] || '#06b6d4';
          return (
            <g>
              {/* Glow */}
              <line
                x1={rootX} y1={TOP_PAD - 20} x2={rootX} y2={totalHeight - BOT_PAD + 10}
                stroke={color} strokeWidth={12} opacity={0.06} strokeLinecap="round"
              />
              {/* Line */}
              <line
                x1={rootX} y1={TOP_PAD - 20} x2={rootX} y2={totalHeight - BOT_PAD + 10}
                stroke={`url(#grad-${rootTrunk.name})`} strokeWidth={4} strokeLinecap="round"
              />
              {/* Label */}
              <text x={rootX} y={TOP_PAD - 36} fill={color} fontSize={14} fontWeight={700} textAnchor="middle">
                {rootTrunk.name}
              </text>
              <text x={rootX} y={TOP_PAD - 22} fill={color} fontSize={9} fontWeight={400} textAnchor="middle" opacity={0.5}>
                {rootTrunk.commits.length} commits
              </text>
            </g>
          );
        })()}

        {/* ── SECONDARY TRUNKS — start at fork point, with connector ─── */}
        {secondaryTrunks.map((trunk) => {
          const tx = trunkX.get(trunk.name)!;
          const color = TRUNK_COLORS[trunk.name] || '#a78bfa';

          const forkRootIdx = trunk.forkFromRootIndex ?? 0;
          const forkTs = rootTrunk.commits[forkRootIdx]?.timestamp ?? minTs;
          const forkY = timeY(forkTs);

          const lastCommitTs = trunk.commits[trunk.commits.length - 1]?.timestamp ?? maxTs;
          const endY = Math.max(timeY(lastCommitTs) + 20, forkY + 60);
          const startLineY = forkY + 50;

          return (
            <g key={trunk.name}>
              {/* Fork connector: smooth curve from root to this trunk */}
              <path
                d={`M ${rootX} ${forkY} C ${rootX + (tx - rootX) * 0.3} ${forkY}, ${rootX + (tx - rootX) * 0.7} ${forkY + 30}, ${tx} ${startLineY}`}
                stroke={color}
                strokeWidth={3}
                fill="none"
                opacity={0.7}
                strokeLinecap="round"
              />
              {/* Fork dot on root */}
              <circle cx={rootX} cy={forkY} r={5} fill={color} opacity={0.8} />

              {/* Glow */}
              <line
                x1={tx} y1={startLineY} x2={tx} y2={endY}
                stroke={color} strokeWidth={10} opacity={0.05} strokeLinecap="round"
              />
              {/* Trunk line */}
              <line
                x1={tx} y1={startLineY} x2={tx} y2={endY}
                stroke={color} strokeWidth={3} opacity={0.8} strokeLinecap="round"
              />
              {/* Label at start of trunk */}
              <text
                x={tx} y={startLineY - 8}
                fill={color} fontSize={13} fontWeight={700} textAnchor="middle"
              >
                {trunk.name}
              </text>
              <text
                x={tx} y={startLineY + 14}
                fill={color} fontSize={9} fontWeight={400} textAnchor="middle" opacity={0.5}
              >
                {trunk.commits.length} commits
              </text>
            </g>
          );
        })}

        {/* ── TRUNK MERGE ARROWS (develop → main, main → develop) ─── */}
        {data.trunkMerges.map((tm, i) => {
          const fromX = trunkX.get(tm.fromTrunk) ?? 0;
          const toX = trunkX.get(tm.toTrunk) ?? 0;
          const fromTs = commitTs(tm.fromTrunk, tm.fromCommitIndex);
          const toTs = commitTs(tm.toTrunk, tm.toCommitIndex);
          const fromY = timeY(fromTs);
          const toY = timeY(toTs);
          const fromColor = TRUNK_COLORS[tm.fromTrunk] || '#06b6d4';

          return (
            <g key={`tm-${i}`} opacity={activeEp ? 0.05 : 0.35}>
              <path
                d={`M ${fromX} ${fromY} C ${(fromX + toX) / 2} ${fromY}, ${(fromX + toX) / 2} ${toY}, ${toX} ${toY}`}
                stroke={fromColor}
                strokeWidth={1.5}
                fill="none"
                strokeDasharray="6,4"
                strokeLinecap="round"
              />
              {/* Arrow dot at target */}
              <circle cx={toX} cy={toY} r={3} fill={fromColor} opacity={0.6} />
            </g>
          );
        })}

        {/* ── EPISODE ARCS ─── */}
        {data.episodes.map((ep) => {
          const color = STATUS_COLORS[ep.status];
          const isActive = activeEp === ep.id;
          const isDimmed = !!activeEp && !isActive;
          const tx = trunkX.get(ep.parentTrunk) ?? rootX;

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
                cy={timeY(commitTs(ep.parentTrunk, ep.forkCommitIndex))}
                r={isActive ? 5 : 3}
                fill={color}
                opacity={isActive ? 1 : 0.5}
              />
              {/* Merge dot */}
              {ep.mergeCommitIndex != null && (
                <circle
                  cx={tx}
                  cy={timeY(commitTs(ep.parentTrunk, ep.mergeCommitIndex))}
                  r={isActive ? 5 : 3}
                  fill={color}
                  opacity={isActive ? 1 : 0.35}
                />
              )}
              {/* Unmerged end dot */}
              {ep.mergeCommitIndex == null && (() => {
                const y1 = timeY(commitTs(ep.parentTrunk, ep.forkCommitIndex));
                const offset = arcOffset(ep) * (ep.side === 'left' ? -1 : 1);
                const endY = Math.min(y1 + 80, totalHeight - BOT_PAD);
                return (
                  <circle
                    cx={tx + offset}
                    cy={endY}
                    r={3}
                    fill={color}
                    opacity={0.5}
                  />
                );
              })()}
              {/* Avatar + label at arc midpoint */}
              {(() => {
                const forkY = timeY(commitTs(ep.parentTrunk, ep.forkCommitIndex));
                const mergeY = ep.mergeCommitIndex != null
                  ? timeY(commitTs(ep.parentTrunk, ep.mergeCommitIndex))
                  : forkY + 40;
                const midX = tx + arcOffset(ep) * (ep.side === 'left' ? -1 : 1);
                const midY = forkY + (mergeY - forkY) / 2;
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

        {/* ── Trunk commit dots ─── */}
        {trunks.map((trunk) => {
          const tx = trunkX.get(trunk.name)!;
          const color = TRUNK_COLORS[trunk.name] || '#06b6d4';
          const longestTrunk = Math.max(...trunks.map((t) => t.commits.length));
          const sparse = longestTrunk > 80;

          return trunk.commits.map((c, i) => {
            if (sparse && !c.isMerge) return null;
            const y = timeY(c.timestamp);
            return (
              <circle
                key={c.hash}
                cx={tx}
                cy={y}
                r={c.isMerge ? 3.5 : 1.5}
                fill={c.isMerge ? color : '#3f3f46'}
                opacity={activeEp ? 0.05 : c.isMerge ? 0.4 : 0.2}
              />
            );
          });
        })}

        {/* ── Time labels along left edge ─── */}
        {[0, 0.25, 0.5, 0.75, 1].map((pct) => {
          const ts = minTs + pct * (maxTs - minTs);
          const y = timeY(ts);
          return (
            <text
              key={pct}
              x={30}
              y={y + 3}
              fill="#3f3f46"
              fontSize={9}
              fontFamily="JetBrains Mono, monospace"
            >
              {fmtDate(new Date(ts).toISOString())}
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

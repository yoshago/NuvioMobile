/**
 * Stream AutoPlay Selector
 *
 * Ported from NuvioTV's StreamAutoPlaySelector.kt.
 * Selects the best stream to auto-play based on mode, source scope and optional regex.
 */

import { Stream } from '../types/metadata';
import { StreamAutoPlayMode, StreamAutoPlaySource } from './streamAutoPlayPolicy';

export interface AutoPlaySelectorOptions {
  mode: StreamAutoPlayMode;
  source: StreamAutoPlaySource;
  regexPattern: string;
  /** IDs of addons that come from the Stremio/installed-addon layer. */
  installedAddonIds: Set<string>;
  /** If non-empty, only these addon IDs are considered (from the addon layer). */
  selectedAddons: Set<string>;
  /** If non-empty, only these plugin IDs are considered (from the scraper/plugin layer). */
  selectedPlugins: Set<string>;
  /** Optional binge-group to prefer when applicable. */
  preferredBingeGroup?: string;
  /** Whether to try the preferred binge group before falling back to mode selection. */
  preferBingeGroupInSelection?: boolean;
}

/**
 * A stream is "playable" if it has a direct URL or a torrent info-hash.
 */
const isPlayable = (stream: Stream): boolean =>
  Boolean(stream.url) || Boolean(stream.infoHash);

/**
 * Orders an array of addon-stream groups so that installed addons appear first,
 * in the same order as they appear in `installedOrder`, followed by any plugins.
 *
 * @param groups        Array of { addonId, streams } buckets.
 * @param installedOrder Ordered list of installed addon IDs.
 */
export const orderAddonStreams = <T extends { addonId: string }>(
  groups: T[],
  installedOrder: string[],
): T[] => {
  if (groups.length === 0) return groups;

  const installedSet = new Set(installedOrder);
  const addonEntries = groups.filter(g => installedSet.has(g.addonId));
  const pluginEntries = groups.filter(g => !installedSet.has(g.addonId));

  const orderedAddons = addonEntries.sort(
    (a, b) => installedOrder.indexOf(a.addonId) - installedOrder.indexOf(b.addonId),
  );

  return [...orderedAddons, ...pluginEntries];
};

/**
 * Selects a single stream to auto-play from a flat list of candidate streams.
 *
 * Mirrors StreamAutoPlaySelector.selectAutoPlayStream from NuvioTV.
 */
export const selectAutoPlayStream = (
  streams: Stream[],
  options: AutoPlaySelectorOptions,
): Stream | null => {
  if (streams.length === 0) return null;

  const {
    mode,
    source,
    regexPattern,
    installedAddonIds,
    selectedAddons,
    selectedPlugins,
    preferredBingeGroup,
    preferBingeGroupInSelection = false,
  } = options;

  if (mode === 'manual') return null;

  // ── 1. Scope by source ───────────────────────────────────────────────────
  const sourceScopedStreams: Stream[] = (() => {
    switch (source) {
      case 'all_sources':
        return streams;
      case 'installed_addons_only':
        return streams.filter(s => installedAddonIds.has(s.addonId ?? ''));
      case 'plugins_only':
        return streams.filter(s => !installedAddonIds.has(s.addonId ?? ''));
    }
  })();

  // ── 2. Filter by selected addons / plugins ────────────────────────────────
  const candidateStreams = sourceScopedStreams.filter(stream => {
    const isAddonStream = installedAddonIds.has(stream.addonId ?? '');
    if (isAddonStream) {
      return selectedAddons.size === 0 || selectedAddons.has(stream.addonId ?? '');
    }
    return selectedPlugins.size === 0 || selectedPlugins.has(stream.addonId ?? '');
  });

  if (candidateStreams.length === 0) return null;

  // ── 3. Try preferred binge group first ────────────────────────────────────
  const targetBingeGroup = (preferredBingeGroup ?? '').trim();
  if (preferBingeGroupInSelection && targetBingeGroup) {
    const bingeMatch = candidateStreams.find(
      s => s.behaviorHints?.bingeGroup === targetBingeGroup && isPlayable(s),
    );
    if (bingeMatch) return bingeMatch;
  }

  // ── 4. Apply mode ─────────────────────────────────────────────────────────
  switch (mode) {
    case 'first_stream':
      return candidateStreams.find(isPlayable) ?? null;

    case 'regex_match': {
      const pattern = regexPattern.trim();

      let userRegex: RegExp;
      try {
        userRegex = new RegExp(pattern, 'i');
      } catch {
        return null;
      }

      // Auto-extract exclusion words from negative lookaheads like (?!...(word1|word2))
      const exclusionMatches = [...pattern.matchAll(/\(\?![^)]*?\(([^)]+)\)/g)];
      const exclusionWords = exclusionMatches
        .flatMap(m => m[1].split('|'))
        .map(w => w.trim())
        .filter(Boolean);

      const excludeRegex =
        exclusionWords.length > 0
          ? new RegExp(`\\b(${exclusionWords.join('|')})\\b`, 'i')
          : null;

      const matchingStreams = candidateStreams.filter(stream => {
        if (!isPlayable(stream)) return false;

        const searchableText = [
          stream.addonName ?? '',
          stream.name ?? '',
          stream.title ?? '',
          stream.description ?? '',
          stream.url ?? '',
          stream.infoHash ?? '',
        ].join(' ');

        if (!userRegex.test(searchableText)) return false;
        if (excludeRegex?.test(searchableText)) return false;

        return true;
      });

      return matchingStreams.find(isPlayable) ?? null;
    }

    default:
      return null;
  }
};

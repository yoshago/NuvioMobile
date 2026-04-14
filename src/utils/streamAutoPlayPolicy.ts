/**
 * Stream AutoPlay Policy
 *
 * Ported from NuvioTV's StreamAutoPlayPolicy.kt.
 * Determines whether autoplay is effectively enabled given the current settings.
 */

export type StreamAutoPlayMode = 'manual' | 'first_stream' | 'regex_match';
export type StreamAutoPlaySource = 'all_sources' | 'installed_addons_only' | 'plugins_only';

/**
 * Returns true when the user-supplied regex pattern is non-empty, contains at
 * least one alphanumeric character and compiles successfully.
 */
export const isRegexSelectionConfigured = (regexPattern: string): boolean => {
  const pattern = regexPattern.trim();
  if (!pattern) return false;
  if (!/[a-zA-Z0-9]/.test(pattern)) return false;

  try {
    // eslint-disable-next-line no-new
    new RegExp(pattern, 'i');
    return true;
  } catch {
    return false;
  }
};

/**
 * Mirrors StreamAutoPlayPolicy.isEffectivelyEnabled from NuvioTV.
 *
 * @param mode         The currently configured autoplay mode.
 * @param regexPattern The regex string stored in settings (only relevant for REGEX_MATCH mode).
 * @returns            Whether autoplay will actually fire for the current configuration.
 */
export const isAutoPlayEffectivelyEnabled = (
  mode: StreamAutoPlayMode,
  regexPattern: string,
): boolean => {
  switch (mode) {
    case 'manual':
      return false;
    case 'first_stream':
      return true;
    case 'regex_match':
      return isRegexSelectionConfigured(regexPattern);
  }
};

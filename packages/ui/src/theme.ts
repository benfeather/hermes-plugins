const dividerWidth = '1px'

/**
 * The values the library's rules and the plugins' own share, each read from the Webapp's theme
 * variables with a fallback, so every page follows its light and dark themes and changes together.
 */
export const theme = {
  primaryText: 'var(--portal-text-primary,var(--ui-text-primary))',
  secondaryText: 'var(--portal-text-secondary,var(--ui-text-secondary))',
  tertiaryText: 'var(--portal-text-tertiary,var(--ui-text-tertiary))',
  brandText: 'var(--portal-text-brand,var(--ui-accent))',
  dangerText: 'var(--portal-text-danger,var(--ui-red))',
  selectedSurface: 'var(--portal-surface-selected,var(--ui-row-active-background))',
  hoverSurface: 'var(--portal-surface-row-hover,var(--ui-row-hover-background))',
  dividerWidth,
  divider: `${dividerWidth} solid var(--portal-stroke-divider,var(--ui-stroke-secondary))`,
  bodySize: 'var(--portal-type-body-size,.875rem)',
  metaSize: 'var(--portal-type-meta-size,.75rem)',
  mediumWeight: 'var(--portal-weight-medium,500)',
  semiboldWeight: 'var(--portal-weight-semibold,600)',
  controlRadius: 'var(--portal-radius-control,.375rem)',
  /** The least height and width of a control a finger presses: 44px. */
  touchTarget: 'var(--portal-touch-target,2.75rem)',
  /** The declarations that dim content while what replaces it loads. */
  placeholderFade: 'opacity:.6;transition:opacity var(--portal-motion-base,.2s)',
} as const

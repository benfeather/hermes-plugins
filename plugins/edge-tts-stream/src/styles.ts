import { theme } from '@hermes-plugins/ui'

/** Keep the settings panel legible in narrow panes and both Hermes themes. */
export const styles = `
.edge-settings{max-width:40rem;display:grid;gap:1rem;padding:1rem 0 2rem;font-size:${theme.bodySize};color:${theme.primaryText}}
.edge-settings :is(fieldset,section,label){display:grid;gap:.55rem;min-width:0}
.edge-settings :is(fieldset,section){border:0;border-block-start:${theme.divider};margin:0;padding:1.25rem 0 0;gap:1rem}
.edge-settings :is(select,input:not([type=range])){border:${theme.divider};border-radius:${theme.controlRadius};color:inherit;background:var(--ui-bg-elevated,Canvas);padding:.55rem .7rem;min-width:0;width:100%;font:inherit}
.edge-settings :disabled{opacity:.65;cursor:not-allowed}
.edge-settings input[type=range]{width:100%;accent-color:${theme.brandText}}
.edge-settings output{float:right;font-variant-numeric:tabular-nums;color:${theme.brandText}}
.edge-settings small{color:${theme.secondaryText};line-height:1.5;font-size:${theme.metaSize}}
.edge-settings .edge-actions{display:flex;align-items:center;gap:.75rem;flex-wrap:wrap}
.edge-settings audio{height:2.25rem;max-width:100%}
.edge-settings .edge-pair{display:grid;gap:.8rem;grid-template-columns:repeat(auto-fit,minmax(min(14rem,100%),1fr))}
.edge-settings [role=alert]{color:${theme.dangerText}}
`

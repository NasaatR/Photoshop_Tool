'use strict';
// Semantic colors are scoped independently of the grayscale chrome and its
// user-defined focus tone. They cannot change a panel, card or row surface.
const { dark, light } = require('./indicator-colors.json');
function tokens(palette) {
  return ['active', 'mask', 'edit', 'export', 'layer', 'working', 'success', 'error']
    .map(key => '--signal-' + key + ':' + palette[key] + ';').join('');
}
module.exports = `
#photoshoptool { ${tokens(dark)} }
#photoshoptool.pt-light { ${tokens(light)} }
@media (prefers-color-scheme:light), (prefers-color-scheme:lightest) {
  #photoshoptool.pt-host { ${tokens(light)} }
}
#photoshoptool .pt-status-row[data-state="working"] .pt-dot {background-color:var(--signal-working);}
#photoshoptool .pt-status-row[data-state="success"] .pt-dot {background-color:var(--signal-success);}
#photoshoptool .pt-status-row[data-state="error"] .pt-dot {background-color:var(--signal-error);}
#photoshoptool #reportStatus[data-state="success"],#photoshoptool .pt-settings-status[data-state="saved"],#photoshoptool .pt-import-preview[data-state="valid"] {color:var(--signal-success);}
#photoshoptool #reportStatus[data-state="error"],#photoshoptool .pt-settings-status[data-state="error"],#photoshoptool .pt-import-preview[data-state="error"] {color:var(--signal-error);}
#photoshoptool .pt-tab[aria-selected="true"],#photoshoptool .pt-small[aria-pressed="true"],#photoshoptool .pt-small[aria-expanded="true"],#photoshoptool .pt-choice[aria-pressed="true"] {color:var(--signal-active);}
#photoshoptool .pt-review-sizes .pt-choice[aria-pressed="true"] {color:var(--bg);background-color:var(--signal-active);border-color:var(--signal-active);}
#photoshoptool .pt-section-title[data-category="export"] {color:var(--signal-export);}
#photoshoptool .pt-section-title[data-category="edit"] {color:var(--signal-edit);}
#photoshoptool .pt-section-title[data-category="layer"] {color:var(--signal-layer);}
#photoshoptool .pt-section-title[data-category="mask"],#photoshoptool [data-mask="true"] .pt-format-tag,#photoshoptool .pt-action[data-mask="true"] .pt-icon,#photoshoptool .pt-settings-card[data-mask="true"] .pt-card-title .pt-icon {color:var(--signal-mask);}
`;

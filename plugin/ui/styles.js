'use strict';
// Strictly neutral R=G=B grays for all surfaces, borders and floating overlays.
// Adobe UXP CSS rules: Flexbox only (no CSS Grid), no font shorthand,
// no text-transform, no CSS transitions or @keyframes, explicit sp-picker widths.
const DARK = `--bg:#222222;--fg:#efefef;--muted:#b6b6b6;--border:#4a4a4a;--control-border:#767676;--hover:#484848;--hover-border:#858585;--active:#2a2a2a;--surface:#2a2a2a;--raised:#323232;
 --primary:#3d3d3d;--primary-hover:#4b4b4b;--primary-border:#7a7a7a;--status-bg:#1b1b1b;--tile-border:#3a3a3a;--field:#1a1a1a;
 --working:#dddddd;--success:#efefef;--error:#ffffff;--error-border:#d2d2d2;--error-bg:#363636;
 --uxp-host-background-color:#222222;--uxp-host-text-color:#efefef;--uxp-host-text-color-secondary:#b6b6b6;
 --uxp-host-border-color:#4a4a4a;--uxp-host-widget-background-color:#323232;--uxp-host-widget-hover-background-color:#484848;`;
const LIGHT = `--bg:#eeeeee;--fg:#222222;--muted:#5c5c5c;--border:#c2c2c2;--control-border:#767676;--hover:#dcdcdc;--hover-border:#666666;--active:#cfcfcf;--surface:#e5e5e5;--raised:#f8f8f8;
 --primary:#ffffff;--primary-hover:#f2f2f2;--primary-border:#707070;--status-bg:#e6e6e6;--tile-border:#cfcfcf;--field:#ffffff;
 --working:#333333;--success:#383838;--error:#181818;--error-border:#474747;--error-bg:#dcdcdc;
 --uxp-host-background-color:#eeeeee;--uxp-host-text-color:#222222;--uxp-host-text-color-secondary:#5c5c5c;
 --uxp-host-border-color:#c2c2c2;--uxp-host-widget-background-color:#f8f8f8;--uxp-host-widget-hover-background-color:#dcdcdc;`;
module.exports = `
#photoshoptool {
 ${DARK}
 --accent:var(--fg); --focus-ring:var(--accent);
 --size:40px; --layer-size:32px; --layer-label-size:56px; --layer-radius:0px; --radius:0px; --small-radius:0px;
 position:relative; box-sizing:border-box; display:flex; flex-direction:column; flex:1; width:100%; height:100%; min-width:0; min-height:0;
 padding:8px; margin:0; overflow:hidden; background-color:var(--bg); color:var(--fg); font-size:12px; font-family:system-ui,sans-serif;
}
#photoshoptool * {box-sizing:border-box;}
#photoshoptool [hidden] {display:none !important;}
#photoshoptool.pt-dark { ${DARK} }
#photoshoptool.pt-light { ${LIGHT} }
@media (prefers-color-scheme:light), (prefers-color-scheme:lightest) {
 #photoshoptool.pt-host { ${LIGHT} }
}
#photoshoptool.pt-roomy {--size:48px;--layer-size:36px;--layer-label-size:62px;}
#photoshoptool.pt-soft {--radius:9px;--small-radius:6px;--layer-radius:7px;}
#photoshoptool .pt-scroll {display:block;position:relative;flex:1;min-width:0;min-height:0;overflow-y:auto;overflow-x:hidden;padding:6px 3px 4px 0;outline:none;}
#photoshoptool .pt-scroll > * {flex-shrink:0;}
#photoshoptool .pt-scroll[data-keyboard-focus="true"]:focus {outline:2px solid var(--focus-ring);outline-offset:-2px;}
#photoshoptool .pt-toolbar {display:flex;align-items:center;justify-content:space-between;flex-shrink:0;min-width:0;min-height:28px;padding-bottom:5px;margin:0;border-bottom:1px solid var(--tile-border);background-color:var(--bg);}
#photoshoptool .pt-eyebrow {font-size:10px;font-weight:600;letter-spacing:.8px;color:var(--muted);padding-left:2px;min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;margin-right:4px;}
#photoshoptool .pt-actions {display:flex;flex-wrap:wrap;min-width:0;margin-right:-6px;}
#photoshoptool .pt-section {min-width:0;margin-bottom:8px;}
#photoshoptool .pt-section-title {font-size:11px;font-weight:600;letter-spacing:.2px;color:var(--muted);line-height:15px;margin:2px 0 6px 1px;}
#photoshoptool .pt-control {display:flex;align-items:center;justify-content:center;flex-shrink:0;border:1px solid var(--border);border-radius:var(--small-radius);background-color:transparent;color:var(--fg);padding:0;margin:0;cursor:pointer;outline:none;}
#photoshoptool .pt-control:hover {background-color:var(--hover);border-color:var(--hover-border);}
#photoshoptool .pt-control[data-keyboard-focus="true"]:focus {border-color:var(--accent);outline:2px solid var(--focus-ring);outline-offset:1px;}
#photoshoptool .pt-control:active {background-color:var(--active);}
#photoshoptool .pt-control[aria-disabled="true"] {opacity:.45;cursor:default;}
#photoshoptool .pt-control[aria-disabled="true"]:hover,#photoshoptool .pt-control[aria-disabled="true"]:active {border-color:var(--tile-border);background-color:var(--raised);}
#photoshoptool .pt-action {flex:1;min-width:44px;height:var(--size);margin-right:6px;margin-bottom:6px;border-radius:var(--radius);background-color:var(--raised);border-color:var(--control-border);}
#photoshoptool .pt-primary {background-color:var(--fg);border-color:var(--fg);color:var(--bg);}
#photoshoptool .pt-primary:hover {background-color:var(--fg);border-color:var(--accent);opacity:.88;}
#photoshoptool .pt-primary:active {background-color:var(--muted);color:var(--bg);}
#photoshoptool .pt-primary .pt-format-tag {color:var(--bg);}
#photoshoptool .pt-primary[aria-disabled="true"]:hover,#photoshoptool .pt-primary[aria-disabled="true"]:active {background-color:var(--fg);border-color:var(--fg);color:var(--bg);}
#photoshoptool .pt-icon {display:block;width:22px;height:22px;fill:none;pointer-events:none;flex-shrink:0;}
#photoshoptool .pt-format-icon {position:relative;display:block;width:32px;height:30px;flex-shrink:0;pointer-events:none;}
#photoshoptool .pt-format-icon .pt-icon {width:20px;height:20px;margin:0 auto;}
#photoshoptool .pt-format-tag {position:absolute;left:0;bottom:0;width:32px;height:11px;display:block;text-align:center;font-size:10px;line-height:11px;font-weight:700;letter-spacing:.3px;color:var(--fg);}
#photoshoptool .pt-tools {display:flex;align-items:center;flex-shrink:0;}
#photoshoptool .pt-small {width:26px;height:24px;margin-left:2px;border-color:transparent;}
#photoshoptool .pt-small:hover {border-color:var(--control-border);}
#photoshoptool .pt-small .pt-icon {width:16px;height:16px;}
#photoshoptool .pt-small[aria-pressed="true"],#photoshoptool .pt-small[aria-expanded="true"] {background-color:var(--raised);border-color:var(--accent);}
#photoshoptool .pt-small[aria-disabled="true"]:hover,#photoshoptool .pt-small[aria-disabled="true"]:active {background-color:transparent;border-color:transparent;}
#photoshoptool .pt-caption {display:none;}
#photoshoptool.pt-labels .pt-action {height:calc(var(--size) + 30px);flex-direction:column;padding:7px 4px;}
#photoshoptool.pt-labels .pt-caption {display:block;margin-top:6px;font-size:10px;font-weight:500;line-height:12px;text-align:center;white-space:normal;max-width:100%;}
#photoshoptool .pt-actions[data-density="standard"] .pt-action {flex:0 0 calc(25% - 6px);max-width:none;min-width:44px;}
#photoshoptool.pt-labels .pt-actions[data-density="standard"] .pt-action {min-width:76px;}
#photoshoptool .pt-actions[data-density="compact"] {margin-right:-4px;}
#photoshoptool .pt-actions[data-density="compact"] .pt-action {flex:0 0 var(--layer-size);width:var(--layer-size);min-width:var(--layer-size);max-width:var(--layer-size);height:var(--layer-size);margin-right:4px;margin-bottom:4px;border-radius:var(--layer-radius);}
#photoshoptool .pt-actions[data-density="compact"] .pt-icon {width:18px;height:18px;}
#photoshoptool.pt-labels .pt-actions[data-density="compact"] .pt-action {flex:1 0 calc(33.333% - 4px);width:auto;min-width:40px;max-width:calc(33.333% - 4px);height:var(--layer-label-size);padding:4px 2px;}
#photoshoptool.pt-labels .pt-actions[data-density="compact"] .pt-caption {margin-top:4px;font-size:10px;line-height:11px;}
#photoshoptool .pt-arrange-bar {padding:7px 8px;margin-bottom:8px;border:1px solid var(--accent);border-radius:var(--radius);background-color:var(--surface);}
#photoshoptool .pt-arrange-bar .pt-hint {margin:0 0 6px;color:var(--fg);}
#photoshoptool .pt-arrange-bar .pt-choice-group {margin:0;}
#photoshoptool[data-arranging="true"] .pt-action {cursor:grab;}
#photoshoptool[data-arranging="true"] .pt-action[data-picked="true"] {border:2px solid var(--accent);background-color:var(--hover);}
#photoshoptool[data-arranging="true"] .pt-action[data-drop="true"] {outline:2px solid var(--focus-ring);outline-offset:-3px;}
#photoshoptool .pt-tooltip {position:absolute;z-index:1150;overflow-y:auto;overflow-x:hidden;padding:5px 8px;border:1px solid var(--primary-border);border-radius:var(--small-radius);background-color:var(--raised);color:var(--fg);font-size:11px;line-height:15px;white-space:normal;word-wrap:break-word;}
#photoshoptool .pt-tooltip-title {font-weight:500;line-height:14px;}
#photoshoptool .pt-status-row {display:flex;align-items:center;min-width:0;min-height:30px;margin-top:2px;padding:0 3px 0 8px;border:1px solid var(--control-border);border-radius:var(--small-radius);background-color:var(--status-bg);}
#photoshoptool .pt-status-row:hover {border-color:var(--primary-border);}
#photoshoptool .pt-status {flex:1;min-width:0;min-height:28px;display:flex;align-items:center;cursor:pointer;}
#photoshoptool .pt-status:hover .pt-status-text {color:var(--fg);}
#photoshoptool .pt-status:active {opacity:.82;}
#photoshoptool .pt-status[data-keyboard-focus="true"]:focus {outline:2px solid var(--focus-ring);outline-offset:1px;border-radius:var(--small-radius);}
#photoshoptool .pt-dot {display:flex;align-items:center;justify-content:center;flex-shrink:0;width:16px;height:16px;margin-right:6px;border-radius:8px;font-size:12px;font-weight:700;color:var(--bg);background-color:var(--muted);}
#photoshoptool .pt-status-row[data-state="working"] {border-color:var(--working);}
#photoshoptool .pt-status-row[data-state="working"] .pt-dot {background-color:var(--working);}
#photoshoptool .pt-status-row[data-state="working"] .pt-status-text {color:var(--fg);font-weight:500;}
#photoshoptool .pt-status-row[data-state="success"] .pt-dot {background-color:var(--success);}
#photoshoptool .pt-status-row[data-state="success"] .pt-status-text {color:var(--fg);}
#photoshoptool .pt-status-row[data-state="error"] {border-color:var(--error-border);background-color:var(--error-bg);}
#photoshoptool .pt-status-row[data-state="error"] .pt-dot {background-color:var(--error);}
#photoshoptool .pt-status-row[data-state="error"] .pt-status-text {color:var(--error);font-weight:500;}
#photoshoptool .pt-status-text {display:block;max-width:100%;min-width:0;font-size:11px;line-height:16px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--muted);padding-bottom:1px;}
#photoshoptool .pt-detail {font-size:11px;line-height:16px;white-space:pre-wrap;word-wrap:break-word;color:var(--fg);margin-top:5px;padding:7px 8px;border:1px solid var(--control-border);border-radius:var(--small-radius);background-color:var(--status-bg);}
#photoshoptool .pt-detail[data-state="error"] {border-color:var(--error-border);background-color:var(--error-bg);color:var(--error);}
#photoshoptool #reportStatus[data-state="success"] {color:var(--success);}
#photoshoptool #reportStatus[data-state="error"] {color:var(--error);}
#photoshoptool #options {margin-top:8px;padding:7px;border:1px solid var(--border);border-radius:var(--radius);background-color:var(--surface);}
#photoshoptool label {display:flex;flex-wrap:nowrap;align-items:center;min-height:28px;width:100%;font-size:12px;line-height:17px;}
#photoshoptool label span {min-width:0;white-space:normal;}
#photoshoptool input[type="number"],#photoshoptool input[type="text"] {height:28px;font-size:12px;border:1px solid var(--control-border);border-radius:var(--small-radius);background-color:var(--field);color:var(--fg);margin:0;padding:3px 6px;outline:none;}
#photoshoptool input[type="number"] {width:56px;margin-left:auto;text-align:right;flex-shrink:0;}
#photoshoptool input[type="text"] {min-width:0;flex:1;}
#photoshoptool input[type="number"]:hover:not(:disabled),#photoshoptool input[type="text"]:hover:not(:disabled) {border-color:var(--hover-border);}
#photoshoptool input[type="number"]:focus,#photoshoptool input[type="number"]:focus-visible,#photoshoptool input[type="text"]:focus,#photoshoptool input[type="text"]:focus-visible {border-color:var(--accent);outline:2px solid var(--focus-ring);outline-offset:1px;}
#photoshoptool input[type="number"]:disabled,#photoshoptool input[type="text"]:disabled {opacity:.45;}
#photoshoptool input[aria-invalid="true"] {border-color:var(--error);background-color:var(--error-bg);}
#photoshoptool sp-checkbox,#photoshoptool sp-switch {display:flex;align-items:center;min-height:28px;color:var(--fg);font-size:12px;}
#photoshoptool sp-checkbox[data-keyboard-focus="true"]:focus,#photoshoptool sp-switch[data-keyboard-focus="true"]:focus,#photoshoptool sp-radio[data-keyboard-focus="true"]:focus,#photoshoptool sp-picker[data-keyboard-focus="true"]:focus,#photoshoptool sp-slider[data-keyboard-focus="true"]:focus {outline:2px solid var(--focus-ring);outline-offset:1px;border-radius:var(--small-radius);}
#photoshoptool sp-radio-group {display:flex;flex-wrap:wrap;align-items:center;min-width:0;}
#photoshoptool sp-radio {margin-right:10px;color:var(--fg);font-size:12px;}
#photoshoptool sp-radio:last-child {margin-right:0;}
#photoshoptool sp-picker {width:188px;min-width:120px;flex-shrink:0;margin:0;background-color:var(--field);color:var(--fg);border:1px solid var(--control-border);border-radius:var(--small-radius);}
#photoshoptool sp-picker.pt-dropdown-compact {width:124px;}
#photoshoptool sp-menu {background-color:var(--raised);color:var(--fg);border:1px solid var(--primary-border);border-radius:var(--small-radius);padding:4px 0;}
#photoshoptool sp-menu-item {color:var(--fg);background-color:transparent;padding:4px 10px;font-size:12px;}
#photoshoptool sp-menu-item:hover {background-color:var(--hover);}
#photoshoptool sp-menu-item[selected] {background-color:var(--primary);font-weight:600;}
#photoshoptool sp-popover {position:absolute;left:0;top:100%;margin-top:4px;z-index:1200;width:100%;min-width:190px;max-width:268px;padding:10px;border:1px solid var(--primary-border);border-radius:var(--radius);background-color:var(--raised);color:var(--fg);}
#photoshoptool .pt-choice-group {display:flex;width:100%;margin:3px 0 7px;}
#photoshoptool .pt-choice {flex:1;min-width:0;min-height:28px;padding:4px 6px;font-size:12px;margin-right:4px;background-color:var(--bg);border-color:var(--control-border);color:var(--muted);}
#photoshoptool .pt-choice:hover {color:var(--fg);border-color:var(--hover-border);}
#photoshoptool .pt-choice:last-child {margin-right:0;}
#photoshoptool .pt-choice[aria-pressed="true"] {background-color:var(--primary);border-color:var(--accent);color:var(--fg);font-weight:600;}
#photoshoptool .pt-choice[aria-pressed="true"]:hover {background-color:var(--primary-hover);border-color:var(--fg);}
#photoshoptool .pt-text {min-height:29px;width:100%;justify-content:flex-start;padding:5px 8px;margin-top:6px;font-size:11px;font-weight:500;background-color:var(--raised);border-color:var(--control-border);}
#photoshoptool .pt-hint {font-size:11px;line-height:16px;margin:6px 0;color:var(--muted);word-wrap:break-word;}
#photoshoptool .pt-footer {position:relative;display:flex;align-items:center;justify-content:space-between;flex-shrink:0;min-height:19px;margin:0;padding:5px 2px 0;border-top:1px solid var(--tile-border);color:var(--muted);font-size:10px;line-height:13px;}
#photoshoptool .pt-settings-close {font-size:12px;font-weight:500;min-height:28px;min-width:56px;padding:4px 12px;background-color:var(--raised);border-color:var(--primary-border);}
#photoshoptool .pt-settings-close:hover {background-color:var(--hover);border-color:var(--fg);}
#photoshoptool .pt-settings-tabs {display:flex;flex-wrap:wrap;flex-shrink:0;min-width:0;margin:0;padding:0 0 7px;border-bottom:1px solid var(--border);}
#photoshoptool .pt-tab {flex:1 0 54px;min-width:0;min-height:30px;padding:4px 2px;font-size:12px;margin-right:3px;border-color:transparent;color:var(--muted);}
#photoshoptool .pt-tab:hover {color:var(--fg);border-color:var(--control-border);}
#photoshoptool .pt-tab:last-child {margin-right:0;}
#photoshoptool .pt-tab[aria-selected="true"] {background-color:var(--raised);border-color:var(--control-border);color:var(--fg);font-weight:600;}
#photoshoptool .pt-tab[aria-selected="true"]:hover {background-color:var(--hover);border-color:var(--fg);}
#photoshoptool .pt-setting-row {display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;min-width:0;margin:0 0 8px;}
#photoshoptool .pt-setting-name {font-size:11px;font-weight:500;color:var(--muted);margin-right:8px;margin-bottom:3px;}
#photoshoptool .pt-inline-control {display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;min-width:0;margin:4px 0 8px;}
#photoshoptool .pt-color-wrap {position:relative;min-width:0;margin:4px 0 8px;}
#photoshoptool .pt-color-row {display:flex;align-items:center;flex-wrap:wrap;min-width:0;}
#photoshoptool .pt-color-swatch {width:26px;height:26px;margin-right:6px;border:1px solid var(--primary-border);border-radius:var(--small-radius);background-color:var(--surface);flex-shrink:0;}
#photoshoptool .pt-color-input {min-width:96px;max-width:156px;flex:1 1 112px;margin-right:4px;}
#photoshoptool .pt-popover-title {font-size:11px;font-weight:600;color:var(--fg);margin:0 0 3px;}
#photoshoptool .pt-contrast-hint {font-size:10px;line-height:14px;color:var(--muted);margin:0 0 6px;}
#photoshoptool .pt-swatch-grid {display:flex;flex-wrap:wrap;min-width:0;margin-bottom:6px;}
#photoshoptool .pt-swatch-chip {width:24px;height:24px;margin:0 4px 4px 0;border:1px solid var(--control-border);border-radius:var(--small-radius);}
#photoshoptool .pt-swatch-chip[aria-pressed="true"] {border:2px solid var(--fg);}
#photoshoptool .pt-swatch-chip[data-keyboard-focus="true"]:focus {outline:2px solid var(--focus-ring);outline-offset:1px;}
#photoshoptool .pt-format-row {margin:4px 0 0;}
#photoshoptool .pt-value-row {display:flex;align-items:center;flex-wrap:wrap;min-width:0;margin:2px 0;}
#photoshoptool .pt-value-row .pt-number-field {flex:1;min-width:0;flex-wrap:wrap;}
#photoshoptool .pt-number-value {display:flex;align-items:center;flex-shrink:0;margin-left:auto;}
#photoshoptool .pt-number-value input[type="number"] {width:66px;margin-left:4px;}
#photoshoptool .pt-unit {font-size:11px;color:var(--muted);margin:0 4px;}
#photoshoptool .pt-value-reset {min-height:27px;min-width:38px;margin-left:3px;padding:3px 7px;font-size:11px;background-color:var(--bg);border-color:var(--control-border);color:var(--muted);}
#photoshoptool .pt-value-reset:hover {color:var(--fg);border-color:var(--hover-border);}
#photoshoptool .pt-value-reset[data-modified="true"] {color:var(--fg);border-color:var(--accent);background-color:var(--raised);}
#photoshoptool .pt-text[data-modified="true"] {border-color:var(--accent);}
#photoshoptool .pt-baseline-status {margin:6px 0 2px;padding:4px 7px;border:1px solid var(--tile-border);border-radius:var(--small-radius);background-color:var(--bg);font-size:11px;line-height:15px;color:var(--muted);word-wrap:break-word;}
#photoshoptool .pt-baseline-status[data-custom="true"] {border-color:var(--control-border);color:var(--fg);}
#photoshoptool .pt-settings-status {font-size:11px;line-height:15px;color:var(--muted);margin:6px 0 0;}
#photoshoptool .pt-settings-status[data-keyboard-focus="true"]:focus,#photoshoptool .pt-settings-status:focus-visible {outline:2px solid var(--focus-ring);outline-offset:2px;border-radius:var(--small-radius);}
#photoshoptool .pt-settings-status[data-state="saved"] {color:var(--success);}
#photoshoptool .pt-settings-status[data-state="error"] {color:var(--error);font-weight:600;}
#photoshoptool .pt-settings-status[data-state="editing"] {color:var(--fg);}
#photoshoptool .pt-settings-footer {display:flex;align-items:center;justify-content:space-between;flex-shrink:0;min-height:36px;margin:0;padding-top:7px;border-top:1px solid var(--border);}
#photoshoptool .pt-settings-footer .pt-settings-status {flex:1;min-width:0;max-height:70px;overflow-y:auto;margin:0 7px 0 0;word-wrap:break-word;}
#photoshoptool .pt-slider-setting {min-width:0;margin:2px 0 6px;}
#photoshoptool .pt-slider {display:block;width:100%;min-width:0;min-height:24px;margin:0;color:var(--fg);}
#photoshoptool .pt-tool-options {display:block;min-width:0;}
#photoshoptool .pt-visibility-row {display:flex;align-items:center;min-width:0;max-width:100%;min-height:32px;padding:3px 6px;border-radius:var(--small-radius);}
#photoshoptool .pt-visibility-row:hover {background-color:var(--hover);}
#photoshoptool .pt-visibility-row .pt-icon {width:16px;height:16px;margin-right:8px;color:var(--muted);flex-shrink:0;}
#photoshoptool .pt-visibility-row:hover .pt-icon {color:var(--fg);}
#photoshoptool .pt-visibility-row sp-checkbox {flex:1;min-width:0;}
#photoshoptool .pt-filter-row {display:flex;align-items:center;flex-wrap:wrap;min-width:0;margin-bottom:8px;}
#photoshoptool .pt-filter-row input[type="text"] {flex:1 1 110px;min-width:0;margin-right:4px;margin-bottom:2px;}
#photoshoptool .pt-filter-row .pt-value-reset {margin-top:2px;margin-bottom:2px;}
#photoshoptool .pt-settings-card {min-width:0;padding:10px;margin-bottom:10px;border:1px solid var(--tile-border);border-radius:var(--radius);background-color:var(--surface);}
#photoshoptool .pt-settings-card:hover {border-color:var(--border);}
#photoshoptool .pt-card-title {display:flex;align-items:center;min-height:21px;padding-bottom:6px;margin-bottom:8px;border-bottom:1px solid var(--tile-border);font-size:12px;font-weight:600;}
#photoshoptool .pt-card-title .pt-icon {width:16px;height:16px;margin-right:7px;color:var(--muted);}
#photoshoptool .pt-settings-card .pt-hint:last-child {margin-bottom:0;}
#photoshoptool .pt-appearance-text {display:block;width:100%;height:130px;min-height:74px;padding:7px;margin:7px 0 0;border:1px solid var(--control-border);border-radius:var(--small-radius);background-color:var(--field);color:var(--fg);font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:11px;line-height:15px;overflow:auto;}
#photoshoptool .pt-appearance-text:focus,#photoshoptool .pt-appearance-text:focus-visible {outline:2px solid var(--focus-ring);border-color:var(--accent);}
#photoshoptool .pt-import-panel {margin-top:8px;padding:8px;border:1px solid var(--control-border);border-radius:var(--small-radius);background-color:var(--bg);}
#photoshoptool .pt-import-preview {margin-top:6px;padding:6px 8px;border:1px solid var(--tile-border);border-radius:var(--small-radius);background-color:var(--surface);font-size:11px;line-height:15px;color:var(--fg);white-space:pre-wrap;word-wrap:break-word;}
#photoshoptool .pt-import-preview[data-state="error"] {border-color:var(--error-border);background-color:var(--error-bg);color:var(--error);}
#photoshoptool .pt-palette {overflow:hidden;position:absolute;left:6px;right:6px;top:34px;z-index:1100;max-height:calc(100% - 40px);display:flex;flex-direction:column;padding:5px;border:1px solid var(--primary-border);border-radius:var(--radius);background-color:var(--raised);color:var(--fg);}
#photoshoptool .pt-palette-head {display:flex;flex-direction:column;flex-shrink:0;min-width:0;}
#photoshoptool .pt-palette-bar {display:flex;min-width:0;margin-bottom:5px;}
#photoshoptool .pt-palette-bar .pt-choice {min-height:23px;padding:2px 4px;font-size:11px;}
#photoshoptool .pt-palette-item[data-saved="true"] .pt-palette-label {font-weight:600;}
#photoshoptool .pt-review-sizes {flex-wrap:wrap;margin:2px 0;}
#photoshoptool .pt-review-sizes .pt-choice {flex:1 0 52px;font-size:11px;margin-bottom:4px;}
#photoshoptool .pt-review-sizes .pt-choice[aria-pressed="true"] {background-color:var(--fg);color:var(--bg);border-color:var(--fg);}
#photoshoptool .pt-palette-input {width:100%;flex:0 0 auto;margin:0 0 4px;}
#photoshoptool .pt-palette-list {flex:1 1 auto;min-height:0;overflow-y:auto;overflow-x:hidden;}
#photoshoptool .pt-palette-item {display:flex;align-items:center;flex-shrink:0;min-width:0;min-height:28px;padding:4px 6px;border:1px solid transparent;border-radius:var(--small-radius);cursor:pointer;}
#photoshoptool .pt-palette-item:hover {background-color:var(--hover);border-color:var(--control-border);}
#photoshoptool .pt-palette-item[data-active="true"] {background-color:var(--primary);border-color:var(--accent);}
#photoshoptool .pt-palette-item:hover .pt-palette-meta,#photoshoptool .pt-palette-item[data-active="true"] .pt-palette-meta {color:var(--fg);}
#photoshoptool .pt-palette-item .pt-icon {width:16px;height:16px;margin-right:7px;flex-shrink:0;}
#photoshoptool .pt-palette-label {flex:1;min-width:0;font-size:12px;line-height:15px;white-space:normal;word-wrap:break-word;}
#photoshoptool .pt-palette-meta {max-width:60%;white-space:normal;word-wrap:break-word;flex-shrink:0;margin-left:6px;font-size:10px;color:var(--muted);}
#photoshoptool .pt-palette-item[data-invalid-param="true"] .pt-palette-meta {color:var(--error);}
#photoshoptool .pt-palette-empty {padding:8px 6px;font-size:11px;color:var(--muted);text-align:center;}
#photoshoptool .pt-palette-error {padding:4px 6px;margin-top:4px;border:1px solid var(--error-border);border-radius:var(--small-radius);background-color:var(--error-bg);color:var(--error);font-size:11px;line-height:15px;word-wrap:break-word;}
#photoshoptool .pt-empty {margin:6px 0 10px;padding:14px 12px;border:1px dashed var(--control-border);border-radius:var(--radius);background-color:var(--surface);text-align:center;color:var(--muted);font-size:12px;}
#photoshoptool .pt-empty-title {margin:0 0 4px;color:var(--fg);font-size:12px;font-weight:600;}
#photoshoptool .pt-empty-hint {margin:0 0 8px;color:var(--muted);font-size:11px;line-height:15px;}
#photoshoptool .pt-empty .pt-text {justify-content:center;}
#photoshoptool .pt-report-actions {display:flex;flex-wrap:wrap;min-width:0;}
#photoshoptool .pt-report-actions .pt-text {flex:1 0 88px;min-width:0;padding:5px 6px;margin-right:4px;justify-content:center;font-size:11px;}
#photoshoptool .pt-report-actions .pt-text:last-child {margin-right:0;}
#photoshoptool .pt-version {font-size:10px;letter-spacing:.2px;}

#photoshoptool .pt-key-row {display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;min-height:22px;}
#photoshoptool .pt-key {flex-shrink:0;margin-left:6px;padding:2px 5px;border:1px solid var(--border);border-radius:4px;background-color:var(--bg);font-size:10px;line-height:13px;font-weight:500;color:var(--muted);}
#photoshoptool .pt-settings-card sp-switch {margin:0;}
#photoshoptool .pt-value-row .pt-number-field {min-height:30px;}
#photoshoptool .pt-settings-footer .pt-settings-close {background-color:var(--fg);color:var(--bg);border-color:var(--fg);}
#photoshoptool .pt-settings-footer .pt-settings-close:hover {opacity:.85;}
#photoshoptool .pt-palette input[type="text"] {flex:0 0 28px;margin:0 0 4px;min-height:28px;}
#photoshoptool[data-short="true"] .pt-toolbar {min-height:26px;padding-bottom:1px;}
#photoshoptool[data-short="true"] .pt-footer {padding-top:2px;}
#photoshoptool[data-narrow="true"] .pt-eyebrow {letter-spacing:0;font-size:9px;padding-left:0;}
#photoshoptool[data-short="true"] .pt-palette {top:3px;max-height:calc(100% - 6px);}
#photoshoptool[data-short="true"] .pt-palette-head {flex-direction:row;align-items:center;}
#photoshoptool[data-short="true"] .pt-palette-bar {margin:0 0 4px 3px;}
#photoshoptool[data-short="true"] .pt-palette-bar .pt-choice {flex:0 0 auto;padding:2px;font-size:10px;min-height:26px;}
#photoshoptool[data-short="true"] .pt-palette input[type="text"] {width:0;flex:1 1 36px;}
#photoshoptool[data-short="true"] .pt-palette-error {max-height:36px;overflow-y:auto;}
#photoshoptool[data-narrow="true"] .pt-palette-item {flex-wrap:wrap;padding:4px;}
#photoshoptool[data-narrow="true"] .pt-palette-meta {width:100%;max-width:100%;padding-left:23px;margin:0;}
#photoshoptool[data-narrow="true"] .pt-palette-label {white-space:normal;line-height:14px;}
#photoshoptool[data-columns="3"] .pt-actions[data-density="standard"] .pt-action {flex:0 0 calc(33.333% - 6px);}
#photoshoptool[data-columns="2"] .pt-actions[data-density="standard"] .pt-action {flex:0 0 calc(50% - 6px);}
#photoshoptool[data-columns="1"] .pt-actions[data-density="standard"] .pt-action {flex:0 0 calc(100% - 6px);}
#photoshoptool.pt-labels[data-layer-columns="2"] .pt-actions[data-density="compact"] .pt-action {flex:0 0 calc(50% - 4px);max-width:calc(50% - 4px);}
#photoshoptool.pt-labels[data-layer-columns="4"] .pt-actions[data-density="compact"] .pt-action {flex:0 0 calc(25% - 4px);max-width:calc(25% - 4px);}
`;
module.exports += `
#photoshoptool .pt-card-title {flex-wrap:wrap;}
#photoshoptool .pt-card-title .pt-section-reset {margin:0 0 0 auto;min-height:24px;padding:2px 6px;font-size:11px;}
#photoshoptool .pt-snapshot-actions .pt-text {min-height:28px;margin-bottom:4px;}
#photoshoptool .pt-settings-card .pt-card-title .pt-heading-text {flex:1 1 98px;min-width:0;}
#photoshoptool .pt-folder-line {display:flex;flex-wrap:wrap;align-items:center;margin-top:6px;min-width:0;}
#photoshoptool .pt-folder-line .pt-hint {flex:1 1 120px;margin:2px 4px 2px 0;}
#photoshoptool .pt-option-cluster {margin:0 0 6px 0;font-size:11px;font-weight:600;color:var(--muted);}
`;

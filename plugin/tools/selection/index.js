'use strict';
const { readSelectionDraft, readContractDraft } = require('../../core/preferences.js');
module.exports = [
  { group: 'Area & transform', id: 'selection.expand', commandId: 'expandSelection', title: 'Expand Selection', label: 'Expand Selection', icon: 'expand', defaultVisible: true,
    readOptions: readSelectionDraft, description: 'Expand the current pixel selection outward by the saved amount (8 px by default). Change the amount in Actions settings.',
    execute: job => job.services.selection.expand(job) },
  { group: 'Area & transform', id: 'selection.contract', commandId: 'contractSelection', title: 'Contract Selection', label: 'Contract', icon: 'shrink', defaultVisible: false,
    readOptions: readContractDraft, description: 'Contract the current pixel selection inward by the saved amount (8 px by default). Enable in Buttons or bind a shortcut.',
    execute: job => job.services.selection.contract(job) }
];

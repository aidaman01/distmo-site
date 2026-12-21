/* Static content for the page. Sample tickets are illustrative, not customer data. */
window.DISTMO = Object.freeze({
  tickets: [
    { text: 'Water leaking through the ceiling in 3C', tag: 'Maintenance · urgent', conf: 0.97, a: ['#4821', 'ceiling leak, unit 2A'], b: ['#3307', 'water dripping from light fixture'] },
    { text: 'Can we check in two hours early on Friday?', tag: 'Guest services', conf: 0.94, a: ['#2210', 'early check-in possible?'], b: ['#1984', 'arriving at 1pm instead of 3'] },
    { text: 'Why did our HOA fee go up this quarter?', tag: 'Billing', conf: 0.91, a: ['#5512', 'dues increase explanation'], b: ['#5038', 'special assessment question'] },
    { text: 'Neighbour\u2019s dog again, and the gate code changed?', fallback: true, conf: 0.41 },
    { text: 'Heater makes a banging noise every night', tag: 'Maintenance', conf: 0.95, a: ['#4102', 'radiator clanking at night'], b: ['#3891', 'loud noise from boiler'] },
    { text: 'Lost my key fob, can I get a new one today?', tag: 'Access & keys', conf: 0.92, a: ['#2741', 'need replacement fob'], b: ['#2690', 'locked out, new key please'] },
    { text: 'The wifi password in the guidebook is wrong', tag: 'Guest services', conf: 0.89, a: ['#1877', 'can\u2019t connect to wifi'], b: ['#1650', 'wifi code doesn\u2019t work'] },
    { text: 'Who approves my patio renovation plan?', fallback: true, conf: 0.38 },
    { text: 'Garbage pickup skipped our building again', tag: 'Vendors', conf: 0.9, a: ['#3402', 'trash not collected Tuesday'], b: ['#3170', 'missed recycling pickup'] },
    { text: 'Late fee on my rent but I paid on the 1st', tag: 'Billing', conf: 0.93, a: ['#5390', 'charged late fee in error'], b: ['#5122', 'payment posted late'] }
  ],
  columns: [
    { name: 'text', need: true, desc: 'The ticket, message or call summary' },
    { name: 'label', need: true, desc: 'The team or category it went to' },
    { name: 'label_source', need: true, desc: 'human (staff decision) or llm' },
    { name: 'client_id', need: false, desc: 'Your customer, for a layer per client' },
    { name: 'llm_label', need: false, desc: 'Your LLM\u2019s answer, to compare against' },
    { name: 'anything else', need: false, desc: 'Property, building, vendor, date' }
  ],
  csvRows: [
    ['"Sink backed up in 12B"', 'maintenance', 'human', 'acme_pm', 'maintenance'],
    ['"Need parking pass for guest"', 'access', 'llm', 'acme_pm', 'access'],
    ['"Pool hours this weekend?"', 'amenities', 'human', 'oak_hoa', 'guest_services'],
    ['"Refund for cancelled stay"', 'billing', 'human', 'bay_str', 'billing'],
    ['"AC not cooling, 90 degrees"', 'maintenance', 'llm', 'bay_str', 'maintenance']
  ],
  tiles: [
    { title: 'Test on tickets the model never saw', body: 'Held-out tickets labelled by your staff, scored once, after every setting is chosen.',
      svg: '<rect x="4" y="10" width="22" height="36" rx="3"/><rect class="a mv" x="32" y="10" width="20" height="36" rx="3"/><path d="M8 20h14M8 28h14M8 36h9"/>' },
    { title: 'Rules written down first', body: 'How we pick the method, training length and fallback threshold is fixed before we see your results.',
      svg: '<rect x="8" y="4" width="36" height="48" rx="3"/><path d="M16 16h20M16 24h20M16 32h12"/><path class="a mv" d="M30 42l5 5 10-12"/>' },
    { title: 'Always against a simple baseline', body: 'A keyword model sits next to ours in every report. If it wins, you hear it from us.',
      svg: '<path d="M6 50h46"/><rect x="12" y="22" width="12" height="28" rx="2"/><rect class="a mv" x="32" y="12" width="12" height="38" rx="2"/>' },
    { title: '3 runs, real spread', body: 'Accuracy and macro F1 as mean and range. Differences inside the range are called ties.',
      svg: '<path d="M6 28h46"/><path class="a mv" d="M18 18v20M30 14v28M42 20v16"/><circle cx="18" cy="28" r="2.5"/><circle cx="30" cy="28" r="2.5"/><circle cx="42" cy="28" r="2.5"/>' }
  ],
  industries: ['Property management software', 'HOA software', 'Short-term rental software']
});

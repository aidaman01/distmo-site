/* Static content for the page. All tickets and CSV rows are made-up samples, not customer data.
   conf only sets the width of each row's confidence bar; no number is shown. */
window.DISTMO = Object.freeze({
  /* The demo video. Put the files in video/ and replace null with, for example:
     { src: 'video/demo.mp4', poster: 'video/demo.jpg', title: 'distmo demo, 60 seconds', captions: 'video/demo.vtt' }
     captions is optional. While this is null, the page shows nothing. */
  demoVideo: null,

  tickets: [
    { text: 'Water leaking through the ceiling in 3C', tag: 'Maintenance · urgent', conf: 0.97, a: 'ceiling leak, unit 2A', b: 'water dripping from light fixture' },
    { text: 'Can we check in two hours early on Friday?', tag: 'Guest services', conf: 0.94, a: 'early check-in possible?', b: 'arriving at 1pm instead of 3' },
    { text: 'Why did our HOA fee go up this quarter?', tag: 'Billing', conf: 0.91, a: 'dues increase explanation', b: 'special assessment question' },
    { text: 'Neighbour\u2019s dog again, and the gate code changed?', fallback: true, conf: 0.41 },
    { text: 'Heater makes a banging noise every night', tag: 'Maintenance', conf: 0.95, a: 'radiator clanking at night', b: 'loud noise from boiler' },
    { text: 'Lost my key fob, can I get a new one today?', tag: 'Access & keys', conf: 0.92, a: 'need replacement fob', b: 'locked out, new key please' },
    { text: 'The wifi password in the guidebook is wrong', tag: 'Guest services', conf: 0.89, a: 'can\u2019t connect to wifi', b: 'wifi code doesn\u2019t work' },
    { text: 'Who approves my patio renovation plan?', fallback: true, conf: 0.38 },
    { text: 'Garbage pickup skipped our building again', tag: 'Vendors', conf: 0.9, a: 'trash not collected Tuesday', b: 'missed recycling pickup' },
    { text: 'Late fee on my rent but I paid on the 1st', tag: 'Billing', conf: 0.93, a: 'charged late fee in error', b: 'payment posted late' }
  ],
  columns: [
    { name: 'text', need: true, desc: 'What the person wrote' },
    { name: 'label', need: true, desc: 'The category, team or person your staff chose' },
    { name: 'created_at', need: true, desc: 'The date of the request, so we can test on your newest ones' },
    { name: 'label_source', need: false, desc: 'Only if some categories were chosen by an AI: human or llm' },
    { name: 'client_id', need: false, desc: 'Your customer, if you serve several' },
    { name: 'llm_label', need: false, desc: 'Your AI\u2019s answer, to compare against' }
  ],
  csvRows: [
    ['"Sink backed up in 12B"', 'maintenance', '2026-03-14 09:20', 'human', 'client_1', 'maintenance'],
    ['"Need parking pass for guest"', 'access', '2026-03-14 11:05', 'llm', 'client_1', 'access'],
    ['"Pool hours this weekend?"', 'amenities', '2026-03-15 08:42', 'human', 'client_2', 'guest_services'],
    ['"Refund for cancelled stay"', 'billing', '2026-03-16 17:30', 'human', 'client_3', 'billing'],
    ['"AC not cooling, 90 degrees"', 'maintenance', '2026-03-17 14:12', 'llm', 'client_3', 'maintenance']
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
  industries: ['Property management', 'HOA', 'Short-term rentals']
});

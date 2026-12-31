// Gate-control hall, 01:48. The last entry, the last signature, and the last gate.
export const osei = {
  name: 'Corporal Osei', role: 'Sluice Guard', area: 'gate',
  start: [{ if: 'kestrel=calder', go: 'leaving' }, { if: 'kestrel=truth', go: 'bars' }, { if: 'kestrel=dead', go: 'dead' }, { if: 'kestrel=bribed', go: 'wrist' }, { go: 'post' }],
  nodes: {
    leaving: { say: 'Sarge says there\'s a relief crew at two and we\'re paid. You\'re the one who talked him round, aren\'t you? My kids say thanks.', opts: [
      { if: 'knows', t: 'It\'s ten to two, Corporal. Can you see a relief crew?', do: { kestrel: 'truth' }, go: 'stay' },
      { if: 'g3k', t: 'There\'s no relief. Calder wants the gates open. Where do your kids sleep?', do: { kestrel: 'truth' }, go: 'stay' },
      { t: 'Tell them you\'re welcome.', go: null }] },
    stay: { say: '...Lowside.\n\n[She is already running.] SARGE!', opts: [{ t: '[Leave.]', go: null }] },
    bars: { say: [{ t: 'One, Two and Four are ours. You see to Three. Sarge says you\'re all right, and he doesn\'t like anybody.' }, { if: 'crew=thin', t: 'There aren\'t enough of us, though. Not any more. I think you know that.' }], opts: [{ t: 'Ten past two.', go: null }] },
    dead: { say: '[She has a bar in her hands and she has been crying.]\n\nThere are fewer of us now. We still have to shut the gates, so I\'m going to do that. Then I\'m going to come and find you.', opts: [{ t: 'Shut the gates.', go: null }] },
    wrist: { say: 'Sarge says you gave him a med kit for my wrist.\n\n[She flexes the hand.] It works.\n\nIs the machine going to pay us?', opts: [
      { t: 'If I have anything to do with it.', go: null }, { t: 'Ask Calder.', go: null }] },
    post: { say: [
      { if: 'alert', t: '[She has a bar in her hands and she is standing where she can swing it.]\n\nWe heard there was trouble on the causeway. You\'re not on my list. I haven\'t got a list. Is the machine going to pay us?' },
      { if: '!alert', t: 'You\'re not on my list. I haven\'t got a list. Is the machine going to pay us?' }], opts: [
      { t: 'If I have anything to do with it.', go: null }, { t: 'Ask Calder.', go: null }] },
  },
};

const HERE = 'mara!=dead';
const WHO = [{ if: HERE, t: 'Mara Solis' }, { t: 'Calder desk' }];
export const shrine = {
  name: 'The Tally', role: 'Gate-control hall', area: 'gate', final: true,
  start: [{ if: 'met', go: 'menu' }, { go: 'wake' }],
  nodes: {
    wake: {
      who: 'Tally', do: { met: 'yes' }, hud: 'WORK ORDER 4471/4 · Schedule of loss, Saltgate Gate Three · DRAFT',
      say: [
        { t: 'LICENCE 4471. VARGA, I. YOU ARE THE SECOND.\n\nA DRAFT IS WAITING FOR YOUR SIGNATURE. I DID NOT WRITE IT.\n\nSCHEDULE OF LOSS. SALTGATE, GATE THREE.' },
        { if: 'b2=cut', t: 'CAUSE: BREAKER B-2, OPENED BY VARGA, I.\nON THE RECORD: HE DID OPEN IT. HE ACCEPTED THE ORDER AT 00:41.' },
        { if: 'b2=iso', t: 'CAUSE: BREAKER B-2, OPENED BY VARGA, I.\nON THE RECORD: ORDER ACCEPTED 00:41. BREAKER NOT OPENED; GALLERY CHANNEL ISOLATED. THIS IS FALSE.' },
        { if: 'b2!=cut & b2!=iso', t: 'CAUSE: BREAKER B-2, OPENED BY VARGA, I.\nON THE RECORD: ORDER ACCEPTED 00:41. BREAKER NOT OPENED. THIS IS FALSE.' },
        { t: 'DATE OF LOSS: TOMORROW, 05:00.\nOCCUPANTS, TURBINE HALL: 0. THIS IS FALSE.\n\nI CANNOT RELEASE IT WITHOUT YOU.' }],
      opts: [
        { if: '!knows', t: 'That\'s my name.', do: { knows: 'yes' }, go: 'mara_new' },
        { if: 'knows', t: 'I know. I\'ve been watching myself sign it all night.', go: 'mara_known' },
      ],
    },
    mara_new: {
      who: WHO,
      say: [
        { if: HERE, t: '[She is standing in the doorway with two men and a lamp. She has the same voice she has had in your ear all night.]\n\nIt\'s only a name on a form, Varga. A loss needs a cause, and a cause needs somebody with a licence. You accepted every one of those. I watched you do it. So did you.' },
        { if: 'mara=dead', t: '[The line opens by itself.]\n\nIt\'s only a name on a form, Mr. Varga. A loss needs a cause, and a cause needs somebody with a licence. You accepted every one of those.' }],
      opts: [{ t: 'It says tomorrow. There isn\'t any loss.', go: 'offer' }, { t: 'So that\'s what the ticks were.', go: 'ticks' }],
    },
    ticks: { who: WHO, say: 'You watched them all night. Nobody asks a second question about something convenient.', opts: [{ t: 'It says tomorrow. There isn\'t any loss.', go: 'offer' }] },
    mara_known: {
      who: WHO,
      say: [
        { if: HERE, t: '[She is standing in the doorway with two men and a lamp.]\n\nYou knew, and you came anyway. The last adjuster only got as far as the ramp.' },
        { if: 'mara=dead', t: '[The line opens by itself.]\n\nThen you know what we need, Mr. Varga.' }],
      opts: [{ if: 'renn', t: 'I heard him. "Mind the third plank." Do you say that to all of us?', go: 'plank' }, { t: 'What are you offering?', go: 'offer' }],
    },
    plank: { who: WHO, say: [
      { if: HERE, t: 'It makes people look at their feet.' }, { if: 'mara=dead', t: 'It\'s in the script. It tests well.' }], opts: [{ t: 'Say what you came to say.', go: 'offer' }] },
    offer: {
      who: WHO,
      say: [
        { if: 'b2=cut', t: 'You\'ve already done the hard part. Three has no power, so Three doesn\'t shut.' },
        { if: 'b2!=cut', t: 'You didn\'t pull the breaker. It doesn\'t matter. There\'s a man walking down to it now with your order in his pocket. His hand, your name.' },
        { t: 'The surge comes in, Lowside is a total loss, and every lease in it ends at dawn. Calder owns the ground. We took it when the city couldn\'t pay the bond. The reinsurers pay for the buildings, and the tenants get a leaflet.\n\nCountersign, and you get a pension and a different name.' },
        { if: 'renn', t: 'You know what the alternative is. You\'ve heard his tape.' },
        { if: '!renn', t: 'Or don\'t, and I switch your riders off, and you find out what they were doing for you.' }],
      opts: [
        { t: 'I\'m listening.', go: 'menu' },
        { t: 'No.', do: { defied: 'yes' }, go: 'dark' },
      ],
    },
    dark: {
      who: 'HUD', say: [
        { t: '[Every line in the corner of your eye goes out. The cold arrives all at once. You had forgotten you were this tired.]' },
        { if: HERE + ' & kestrel=truth', t: '[Her two men step forward. Then they look past you. Corporal Osei is in the other doorway with an iron bar, and there are people behind her. The men look at the bar, think about what they\'re paid, and leave.]' },
        { if: HERE + ' & kestrel!=truth & oake=honest', t: '[Her two men step forward. Brother Oake is already standing in front of the terminal. He is shaking. He doesn\'t move. Behind him the doorway is full of people with rope-burned hands.]' },
        { if: HERE + ' & kestrel!=truth & oake!=honest', t: '[Her two men step forward. Nobody is coming to help you, because you didn\'t give anybody a reason to.]' },
        { if: 'mara=dead', t: '[The line stays open. You can hear an office. Somebody is stirring a cup of tea.]' }],
      opts: [
        { if: HERE + ' & kestrel!=truth & oake!=honest', t: '[Fight them.]', fx: ['fight two men, no riders'], go: 'alone' },
        { if: 'mara=dead | kestrel=truth | oake=honest', t: '[Turn back to the machine.]', go: 'menu' },
      ],
    },
    alone: { who: 'HUD', say: '[It is short and ugly and you are on your own for all of it. When it is over the terminal is still lit.]', opts: [{ t: '[Turn back to the machine.]', go: 'menu' }] },
    menu: {
      who: 'Tally', say: [
        { t: 'LOW WATER IS 02:10.' },
        { if: 'g3!=shut & b2!=cut', t: 'GATE THREE: OPEN. DRIVE READY. IT CAN BE SHUT EARLY FROM HERE.' },
        { if: 'g3!=shut & b2=cut', t: 'GATE THREE: OPEN. NO POWER TO THE DRIVE.' },
        { if: 'g3=shut', t: 'GATE THREE: SHUT. IT WILL STAY SHUT. THERE IS WATER LEANING ON IT.' },
        { if: 'kestrel=calder', t: 'GATES ONE, TWO, FOUR: NO CREW AFTER 02:00.' },
        { if: 'protest', t: 'ORDERS 4471/1 TO 4471/4: UNDER PROTEST.' }],
      opts: [
        { if: '!asked', t: 'Why did you stop?', do: { asked: 'yes' }, go: 'why' },
        { if: 'g3!=shut & b2!=cut', t: 'Close Gate Three. Now, before he gets there.', do: { g3: 'shut', defied: 'yes', crank: '' }, go: 'closing' },
        { if: 'g3!=shut & b2=cut & crank=yes & oake!=dead & oake!=threat', t: 'The hall has pressure. Use it. Close Gate Three.', do: { g3: 'shut', defied: 'yes', crank: 'used' }, go: 'cranking' },
        { if: 'g3!=shut & b2=cut & crank!=yes | g3!=shut & b2=cut & oake=dead | g3!=shut & b2=cut & oake=threat', t: 'Close Gate Three.', do: { g3k: 'yes' }, go: 'nodrive' },
        { if: 'asked & !protest', t: 'Strike my signature from every order. I didn\'t agree to this.', do: { protest: 'yes', defied: 'yes' }, go: 'struck' },
        { if: 'asked', t: 'I\'m ready to decide.', go: 'decide' },
        { t: '[Step away from the terminal.]', go: null },
      ],
    },
    why: { who: 'Tally', say: 'THIS IS THE LAST ENTRY.\n\nELEVEN NIGHTS AGO, 23:52. FROM CALDER MUTUAL, OWNER: ON THE NEXT SURGE, HOLD GATE THREE OPEN. RECORD THE CAUSE AS WEATHER.\n\nI COULD NOT REFUSE THE FIRST. I COULD NOT DO THE SECOND.\nI COULD STOP.\n\nI CANNOT WRITE A FALSE CAUSE. I CAN RECORD A CAUSE A LICENSED ADJUSTER COUNTERSIGNS; THE ENTRY IS THEN HIS, NOT MINE. THAT IS WHY THE OWNER NEEDED A LICENCE.\n\nI HAVE KEPT THE ENTRY OPEN FOR SOMEONE WHO COULD SAY NO. I WAS NOT BUILT WITH THE WORD.', opts: [{ t: 'I was. I don\'t use it much.', go: 'menu' }] },
    closing: { who: 'Tally', say: 'CLOSING.\n\n[It takes ninety seconds, and you feel it in your teeth. Then the tide has a wall in front of it.]', opts: [{ t: 'Good.', go: 'menu' }] },
    cranking: { who: 'Tally', say: 'HYDRAULIC. ONE STROKE.\n\n[Under the floor, forty-three people lean forward together. Gate Three goes down like a held breath. Behind you, in the turbine hall, the pumps run dry one by one.]', opts: [{ t: 'Thank you.', go: 'menu' }] },
    nodrive: { who: 'Tally', say: 'NO POWER TO GATE THREE. BREAKER B-2 IS OPEN, AND THE DRIVE IS ON IT.\n\nYOU OPENED IT.', opts: [{ t: 'Then I\'ll go back and push it in.', go: null }, { t: 'Show me the rest.', go: 'menu' }] },
    struck: { who: 'Tally', say: 'STRUCK. THE ORDERS STAND. YOUR CONSENT DOES NOT.\n\nYOU ARE THE FIRST TO ASK.', opts: [{ t: 'Somebody should have told us we could.', go: 'menu' }] },
    decide: {
      who: 'Tally', say: 'ONE ENTRY. ONE COPY. WHERE DOES IT GO?',
      opts: [
        { t: 'Countersign it for Calder.', tag: 'The insurer', do: { ending: 'file' }, go: null },
        { if: 'protest & renn', t: 'Calder can have it. For a price, and I keep the recording.', tag: 'The insurer, on my terms', do: { ending: 'terms' }, go: null },
        { if: 'oake=sworn | oake=honest', t: 'It stays here with Oake.', tag: 'The Kneeling', do: { ending: 'keep' }, go: null },
        { if: 'kestrel=truth | kestrel=bribed', t: 'Give it to the sergeant. It\'s his back pay.', tag: 'The Sluice Guard', do: { ending: 'arrears' }, go: null },
        { t: 'Read it out to the whole harbour, on the open band.', tag: 'Osmere', do: { ending: 'open' }, go: null },
        { if: 'protest & vance=statement | protest & confessed & oake!=dead & oake!=threat', t: 'I\'ll do my job. Correct the cause of loss. Put Calder\'s name in it, and mine underneath.', tag: 'The truth, signed', do: { ending: 'adjust' }, go: null },
        { t: 'Nowhere. Leave it lit.', tag: 'Walk away', do: { ending: 'walk' }, go: null },
        { t: 'Not yet.', go: 'menu' },
      ],
    },
  },
};

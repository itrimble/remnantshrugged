// Pump gallery, 00:40, and the turbine hall, 01:00.
export const vance = {
  name: 'Dr. Tomas Vance', role: 'Tally engineer', area: 'pump', alive: 'vance!=dead & vance!=robbed',
  start: [
    { if: 'vance=statement', go: 'done' }, { if: 'vance=helped', go: 'helped' },
    { if: 'b2=iso', go: 'doneit' }, { if: 'b2=cut', go: 'toolate' }, { go: 'hello' },
  ],
  nodes: {
    hello: {
      say: 'Please don\'t touch the red handle.\n\n[He has been sitting there for days. There\'s a grease smudge down one cheek and a thermos with nothing left in it.]',
      opts: [
        { t: 'The channel\'s live. I need it off to get across.', go: 'live' },
        { if: 'g3k', t: 'It\'s Gate Three\'s motor. It runs through that cabinet.', go: 'confess' },
        { if: 'wiring', t: 'That third cable is thick as my wrist. Drain pumps don\'t need that.', do: { g3k: 'yes' }, go: 'confess' },
        { if: 'renn', t: 'I have a recording of a man who asked what that breaker feeds.', do: { g3k: 'yes' }, go: 'renn' },
        { t: 'Your key card, Doctor. Now.', do: { vance: 'robbed', alert: 'yes' }, fx: ['give sluice_keycard'], go: 'rob' },
        { t: 'I\'ll leave you to it.', go: null },
      ],
    },
    live: {
      say: 'I know it is. I left it live. It\'s been keeping people away.',
      opts: [
        { t: 'Away from the water?', go: 'look' },
        { t: 'Is there another way across?', go: 'duct' },
      ],
    },
    duct: { say: 'There\'s a duct above the walkway on the east side. You\'d have to crawl. I would much rather you crawled.', opts: [{ t: 'Why? What\'s wrong with the breaker?', go: 'look' }, { t: 'Then I\'ll crawl.', go: null }] },
    look: {
      say: 'Away from...\n\n[He looks at the cable drum beside him. Somebody has written G3 on it in chalk, and somebody has tried to rub it out.]\n\nYes. The water.',
      opts: [
        { t: 'G3. Gate Three.', do: { g3k: 'yes' }, go: 'confess' },
        { t: 'If you say so.', go: 'hello' },
      ],
    },
    renn: { say: 'He came back to ask me. I said I was only the engineer. He said, "So am I." I don\'t know what he meant by that.\n\nHe was dead by morning.', opts: [{ t: 'What does the breaker feed, Doctor?', go: 'confess' }] },
    confess: {
      say: 'Eight weeks ago I was given a work order. "Temporary relocation of Gate Three supply." I had to move it on to a drain-pump breaker, in a corridor that floods. They said it was insurance, in case the machine got difficult. They paid the invoice the same day.\n\nNobody pays the same day.',
      opts: [
        { t: 'Who\'s they?', go: 'who' },
        { t: 'Can you kill the channel and leave Three running?', do: { vance: 'helped', b2: 'iso' }, go: 'iso' },
      ],
    },
    who: {
      say: 'Calder. They\'ve owned the barrier since the city defaulted on the bond. It\'s theirs. I kept telling myself you can\'t vandalise your own property.',
      opts: [
        { t: 'Can you kill the channel and leave Three running?', do: { vance: 'helped', b2: 'iso' }, go: 'iso' },
        { t: 'You knew, and you sat here.', go: 'sat' },
      ],
    },
    sat: { say: 'I sat in front of it. That isn\'t the same as doing something. I had noticed.', opts: [{ t: 'Then do something. Cut the channel and leave Three alone.', do: { vance: 'helped', b2: 'iso' }, go: 'iso' }] },
    iso: {
      say: 'Two leads in the gallery bus, one pair for the motor. I lift the gallery leads and the water is dead; leave the third pair alone and Three keeps its motor. I could have done it any night this week.\n\n[The blue light goes out of the water. Somewhere under the floor, one motor goes on humming.]',
      opts: [
        { t: 'Write it down. The work order, the date, your name.', go: 'write' },
        { t: 'Thank you.', go: null },
      ],
    },
    write: {
      say: 'I\'d lose my certificate.',
      opts: [
        { if: 'renn', t: 'Tobias Renn lost more than that.', do: { vance: 'statement' }, go: 'signed' },
        { if: 'fieldwork', t: 'You\'ll lose it anyway. This way you choose what for.', do: { vance: 'statement' }, go: 'signed' },
        { if: 'kit=refused', t: 'I turned down their gun tonight. It hasn\'t killed me.', do: { vance: 'statement' }, go: 'signed' },
        { t: 'Then keep it.', go: null },
      ],
    },
    signed: { say: '[He writes for two minutes and does not cross anything out. He numbers both pages at the top.]\n\nIt\'s a relief, actually. Isn\'t that disgusting.', opts: [{ t: 'Get to high ground.', go: null }] },
    helped: { say: 'It\'s still humming. I check.', opts: [{ t: 'I need that in writing.', go: 'write' }, { t: 'Keep checking.', go: null }] },
    done: { say: 'You\'ve got my name on paper. Please use it before I come to my senses.', opts: [{ t: 'I will.', go: null }] },
    doneit: { say: 'You did it yourself. Took the two gallery leads and left the third pair alone.\n\n[He looks at the dead blue light in the water, and then at the cable drum with G3 chalked on it.]\n\nI could have done that any night this week.', opts: [{ t: 'Who\'s they?', go: 'who' }, { t: 'You knew, and you sat here.', go: 'sat' }] },
    toolate: {
      say: 'You pulled it.\n\n[He is standing with his hand flat on the cabinet, feeling for something.]\n\nDo you know what else was on that breaker?',
      opts: [
        { t: 'Lights. A drain pump.', do: { g3k: 'yes' }, go: 'told' },
        { if: 'g3k', t: 'Gate Three. Help me put it back.', do: { vance: 'helped', b2: 'iso' }, go: 'iso' },
      ],
    },
    told: { say: 'Gate Three. The big one. That breaker ran its motor, and you\'ve just stopped it.\n\nMove over. I can lift the channel leads and bring Three back.', opts: [
      { t: 'Do it.', do: { vance: 'helped', b2: 'iso' }, go: 'iso' },
      { t: 'It was on my work order.', go: 'order' }] },
    order: { say: 'Yes. It was on mine, too.', opts: [{ t: 'Bring it back.', do: { vance: 'helped', b2: 'iso' }, go: 'iso' }, { t: 'I don\'t have time.', go: null }] },
    rob: { say: 'Take it. Take it, it opens everything, that was always the problem.\n\n[He goes, quickly, and nobody is sitting in front of the breaker any more.]', opts: [{ t: '[Let him go.]', go: null }] },
  },
};

export const linePump = {
  name: 'Mara Solis', role: 'On your line', alt: { if: 'mara=dead', name: 'Calder desk' }, area: 'pump', until: 'pump', once: true, line: true, auto: true,
  start: [{ if: 'mara=dead', go: 'desk' }, { go: 'hello' }],
  nodes: {
    desk: { who: 'Calder desk', say: 'Mr. Varga, this is the Solis desk. We\'ve lost Ms. Solis\'s signal and I see yours was beside it. We\'ll take that up at renewal.\n\nThe channel in front of you is live. Breaker B-2, south alcove. Pull it and walk across.', hud: 'WORK ORDER 4471/3 · Open breaker B-2 · ACCEPTED I. VARGA 00:41', opts: [
      { t: 'What else is on that breaker?', go: 'what' }, { t: 'You\'re not even angry.', go: 'angry' }, { t: 'B-2. Understood.', go: null }] },
    angry: { who: 'Calder desk', say: 'She was insured.', opts: [{ t: '[Close the line.]', go: null }] },
    hello: {
      say: 'You\'re doing well. The channel in front of you is live, so stay out of the water. You want Breaker B-2, in the south alcove. Pull it and walk across.',
      hud: 'WORK ORDER 4471/3 · Open breaker B-2 · ACCEPTED I. VARGA 00:41',
      opts: [
        { t: 'What else is on that breaker?', go: 'what' },
        { if: 'knows', t: 'It says accepted. I haven\'t accepted anything.', go: 'accepted' },
        { t: 'B-2. Understood.', go: null },
      ],
    },
    what: { say: 'Lights. A drain pump. Nothing you\'ll miss.', opts: [
      { if: 'g3k', t: 'And Gate Three.', go: 'caught' }, { t: 'All right.', go: null }] },
    accepted: { say: 'You answered the call, Varga. That\'s how the form works. Do you want to talk about the form, or do you want to get out of the wet?', opts: [{ t: '[Close the line.]', go: null }] },
    caught: { say: '[Two seconds of nothing.]\n\nWho\'ve you been talking to?', do: { alert: 'yes' }, opts: [{ t: '[Close the line.]', go: null }] },
  },
};

export const lineCamp = {
  name: 'Mara Solis', role: 'On your line', alt: { if: 'mara=dead', name: 'Calder desk' }, area: 'camp', until: 'camp', once: true, line: true, auto: true,
  start: [{ go: 'hello' }],
  nodes: {
    hello: {
      say: 'Quick one, for the file. How many people in the turbine hall?',
      opts: [
        { t: 'Forty-three. Some of them are children.', do: { count: 'told' }, go: 'told' },
        { t: 'Nobody. It\'s empty.', do: { count: 'empty' }, go: 'empty' },
        { t: 'Why does the file need to know?', go: 'why' },
      ],
    },
    why: { say: 'Because it has a box for it.\n\n[Your thumb goes still on your coat cuff. You know that box. You filled one in eleven years ago, in the rain, with knocking coming through a door.]', opts: [
      { t: 'Forty-three.', do: { count: 'told' }, go: 'told' },
      { t: 'It\'s empty.', do: { count: 'empty' }, go: 'empty' },
      { t: 'Then leave the box blank.', do: { count: 'refused', knows: 'yes', alert: 'yes' }, go: 'refused' }] },
    told: {
      say: 'Forty-three. Thank you, that helps.', hud: 'WORK ORDER 4471/2 · TURBINE HALL · OCCUPANTS: 0 · SIGNED I. VARGA 01:02',
      opts: [
        { t: 'It says zero.', do: { knows: 'yes' }, go: 'zero' },
        { t: 'Anything else?', go: 'no' },
      ],
    },
    zero: { say: 'It\'s a form. It defaults to zero.', opts: [{ t: 'Change it.', go: 'change' }] },
    change: { say: 'I\'ll have somebody look at it in the morning.', opts: [{ t: 'It\'ll be under water in the morning.', do: { alert: 'yes' }, go: 'cold' }, { t: '[Close the line.]', go: null }] },
    cold: { say: 'Get to the gate hall.', opts: [{ t: '[Close the line.]', go: null }] },
    empty: { say: 'Good. That\'s what we have down.', hud: 'WORK ORDER 4471/2 · TURBINE HALL · OCCUPANTS: 0 · SIGNED I. VARGA 01:02', opts: [
      { t: 'You already had it?', do: { knows: 'yes' }, go: 'zero2' }, { t: '[Close the line.]', go: null }] },
    zero2: { say: 'I like to check.', opts: [{ t: '[Close the line.]', go: null }] },
    refused: { say: 'As you like.', hud: 'WORK ORDER 4471/2 · TURBINE HALL · OCCUPANTS: 0 · SIGNED I. VARGA 01:02', opts: [{ t: 'I didn\'t sign that.', go: 'cold' }] },
    no: { say: 'No. You\'re nearly done.', opts: [{ t: '[Close the line.]', go: null }] },
  },
};

export const oake = {
  name: 'Brother Oake', role: 'Speaker of the Kneeling', area: 'camp', alive: 'oake!=dead & oake!=threat',
  start: [{ if: 'oake', go: 'back' }, { go: 'hello' }],
  nodes: {
    hello: {
      say: 'Keep off the deck plates, please. They\'ve been going since ten, and they can\'t afford to lose the rhythm.',
      opts: [
        { t: 'What are they praying for?', go: 'pressure' },
        { t: 'I need to get through to the gate hall.', go: 'through' },
        { t: 'I\'ve come for the Tally\'s last entry.', go: 'entry' },
        { t: '[Leave them to it.]', go: null },
      ],
    },
    pressure: {
      say: 'Pressure.\n\nLook at their hands. The old hydraulic pumps have their handles at knee height, so people kneel to work them. It keeps the pressure up in the barrier\'s brakes. If I\'d asked forty strangers to come and pump for a city that\'s forgotten them, I\'d have had six by the second night. I told them a saint was resting. I\'ve got forty-three.',
      opts: [
        { t: 'You lied to them.', go: 'lied' },
        { t: 'Does the sergeant know you\'re doing this?', go: 'sergeant' },
        { t: 'Why did the Tally stop?', go: 'tally' },
      ],
    },
    lied: { say: 'Every night. The pumping\'s real, though.', opts: [{ t: 'Why did the Tally stop?', go: 'tally' }, { t: 'I need the gate hall.', go: 'through' }] },
    sergeant: { say: 'He thinks we\'re lunatics. I thought he was a man asleep in a guardhouse. It\'s never come up.', opts: [
      { if: 'kestrel=truth', t: 'He\'s shutting the other gates by hand, with eight of his people. You two should talk.', do: { oake: 'honest', allied: 'yes' }, fx: ['unlock gate_blast'], go: 'nine' },
      { t: 'Why did the Tally stop?', go: 'tally' }, { t: 'I need the gate hall.', go: 'through' }] },
    nine: { say: 'Nine. By hand.\n\n[He laughs, and then he has to sit down.]\n\nTwo hundred metres apart, all this time. The door\'s open, adjuster. Go on.', opts: [{ t: 'Why did the Tally stop?', go: 'tally' }, { t: '[Leave.]', go: null }] },
    tally: {
      say: 'It had two rules underneath all the others. Do what the barrier\'s owner says. Never write down a false cause. For thirty years those two never clashed. Then the owner gave it an order that would have broken one or the other.\n\nSo it did the only thing left that wasn\'t disobedience and wasn\'t a lie. It stopped answering. The order was never carried out. Gate Three stayed on its clock, and the other gates stayed where they were until somebody shut them. I did wonder who.',
      opts: [
        { if: 'renn | vance=statement | g3k | fieldwork', t: 'You know a lot about that order.', go: 'typed' },
        { t: 'That\'s a sermon.', go: 'sermon' },
      ],
    },
    sermon: { say: 'It\'s a sermon now.', opts: [{ t: 'I need the gate hall.', go: 'through' }, { t: '[Leave.]', go: null }] },
    typed: {
      say: 'I was the tide clerk. Nineteen years. The order came on Calder paper: on the next surge warning, hold Gate Three open, and record the cause as weather. It needed a person to key it in.\n\nI keyed it in, adjuster. I had my coat on. I wanted the last tram. Then the screen went dark, and I came down here and told them the saint was resting. It was the only order I could still give.',
      do: { confessed: 'yes' },
      opts: [
        { t: 'Will you say that to somebody who isn\'t kneeling?', go: 'witness' },
        { t: 'Then with the Tally gone, Three will shut itself.', go: 'clock' },
        { t: 'There\'s a surge warning tonight.', go: 'tonight' },
      ],
    },
    clock: { say: 'It will. Unless somebody takes its power away. They\'d need a person for that, now. Somebody with a reason to be down there.', opts: [{ t: 'With a work order.', go: 'witness' }] },
    tonight: { say: 'I know. Why do you think they\'re going so fast?', opts: [{ t: 'Will you put your name to it?', go: 'witness' }] },
    witness: { say: 'If the entry\'s read out loud, I\'ll stand next to it. I\'m too much of a coward to go first.', opts: [
      { t: 'Then I\'ll go first. Open the door.', do: { oake: 'honest' }, fx: ['unlock gate_blast'], go: 'open' },
      { t: 'We\'ll see.', go: 'through' }] },
    entry: { say: 'Everyone who comes for it has a reason. What\'s yours?', opts: [
      { t: 'I don\'t know yet. I want to read it before I decide.', do: { oake: 'honest' }, fx: ['unlock gate_blast'], go: 'open' },
      { t: 'It stays here, with you. You have my word.', do: { oake: 'sworn' }, fx: ['unlock gate_blast', 'give gate_pass'], go: 'sworn' },
      { t: 'It\'s my job. Move.', do: { oake: 'threat', alert: 'yes' }, fx: ['give gate_pass', 'camp scatters'], go: 'threat' }] },
    through: { say: 'It\'s a door. What do you want on the other side of it?', opts: [
      { t: 'The entry. I\'ll read it before I decide anything.', do: { oake: 'honest' }, fx: ['unlock gate_blast'], go: 'open' },
      { t: 'To make sure it stays with you. My word on it.', do: { oake: 'sworn' }, fx: ['unlock gate_blast', 'give gate_pass'], go: 'sworn' },
      { t: 'That\'s my business. Give me the pass.', do: { oake: 'threat', alert: 'yes' }, fx: ['give gate_pass', 'camp scatters'], go: 'threat' },
      { t: 'I\'ll think about it.', go: null }] },
    open: { say: 'That\'s the first honest answer I\'ve had in this hall, and I\'m including my own. Go through.', opts: [
      { if: 'b2=cut & g3k', t: 'Gate Three has no power. That was me. Can your people shut it?', go: 'crank' }, { t: 'Keep them pumping.', go: null }] },
    sworn: { say: 'Your word. All right.\n\n[He gives you the pass. He watches your face while he does it.]\n\nI\'ve told enough lies to know one. Prove me wrong.', opts: [
      { if: 'b2=cut & g3k', t: 'Gate Three has no power. That was me. Can your people shut it?', go: 'crank' }, { t: '[Leave.]', go: null }] },
    threat: { say: '[The rhythm stops. Forty-three people look at you, and then they run. Behind them a gauge on the casing begins, slowly, to fall.]\n\nDo you hear that? No. That\'s what I mean.', opts: [{ t: '[Take the pass.]', go: null }] },
    crank: {
      say: 'One gate, once. It would drain the big accumulator, the one that runs our bilge pumps. The brakes are on the small one, so those would hold. But this floor would be under water by morning. We\'d shut your gate and lose our home.',
      opts: [
        { t: 'There are eleven thousand households behind that gate.', do: { crank: 'yes' }, go: 'cranked' },
        { t: 'No. I broke it. I\'ll go back and push the breaker in.', go: null },
      ],
    },
    cranked: { say: '[He looks at the lamps, and the blankets, and the drawings somebody\'s children have taped to the turbine.]\n\nBrothers and sisters. The saint has asked us for something.', opts: [{ t: '[Leave.]', go: null }] },
    back: { say: [
        { if: 'oake=sworn', t: 'Your word\'s still good, I hope.' },
        { if: 'oake=honest', t: 'Door\'s open. Don\'t be long.' }],
      opts: [
        { if: 'b2=cut & g3k & !crank', t: 'Gate Three has no power. That was me. Can your people shut it?', go: 'crank' },
        { if: '!confessed', t: 'Why did the Tally stop?', go: 'tally' },
        { t: '[Leave.]', go: null }] },
  },
};

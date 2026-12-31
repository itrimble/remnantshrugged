// Mudflat landing, 23:14. Mara Solis gives you the job. Nadia Rook has the last person who took it.
export const mara = {
  name: 'Mara Solis', role: 'Broker, Calder Mutual', area: 'mudflat', until: 'mudflat', alive: 'mara!=dead',
  start: [{ if: 'kit', go: 'again' }, { go: 'hello' }],
  nodes: {
    hello: {
      say: 'You made good time. Mind the third plank, it lies.\n\nMara Solis, Calder Mutual. I\'ll be on your line all night.\n\nThe Tally ran this city for thirty years — sea barrier and all. Eleven nights ago it stopped answering, and the barrier stopped with it. It left one last entry in the gate hall, and it\'ll only open that for a licensed adjuster. Tonight that\'s you. Walk out there, read it, and countersign it for us. There\'s a kit here if you want it: rivet pistol and a charge cell.',
      opts: [
        { t: 'Calder has adjusters on salary. Why call me?', go: 'why' },
        { t: 'What happens if nobody reads it?', go: 'stakes' },
        { t: 'What exactly did you put in my arm?', go: 'riders' },
        { t: 'Fine. Give me the kit.', do: { kit: 'taken' }, fx: ['give rivet_pistol', 'give charge_cell'], go: 'accept' },
        { t: 'Keep the kit. I don\'t carry a client\'s gun.', do: { kit: 'refused' }, fx: ['skill 1'], go: 'accept_clean' },
      ],
    },
    why: {
      say: 'We had one out here. Tobias Renn. He took another post.\n\n[She flips a page on the clipboard without looking down. Just a half-beat too fast.]\n\nAnd we pulled your licence file because you close fast. You don\'t stall on the paperwork.',
      opts: [{ t: 'In the middle of a claim?', go: 'why2' }, { t: 'Close fast. Is that what you call it?', go: 'why3' }, { t: 'Lucky him.', go: 'hello2' }],
    },
    why2: { say: 'People do. The pay is better where it\'s dry.', opts: [{ t: 'Go on.', go: 'hello2' }] },
    why3: {
      say: '[She finally meets your eyes. A polite smile, nothing behind it.]\n\nI\'m reading what\'s on the cover sheet, Varga. Eleven years on the register, zero overdue claims. That\'s rare enough to hire out.',
      opts: [{ t: 'Go on.', go: 'hello2' }],
    },
    stakes: {
      say: 'We\'re entering a seventy-two-hour spring-tide cycle. There\'s a foresurge coming in behind this morning\'s tide — and if the weather board\'s right, a peak king surge forty-eight hours after that, a metre higher. If the barrier at Saltgate fails tonight with no cause on file, eleven thousand households in Lowside wait nine years for a cheque. I\'ve seen what nine years does. People die waiting.\n\nSo read the entry, countersign it, and I can start paying them.',
      opts: [{ t: 'And if the barrier doesn\'t fail?', go: 'stakes2' }, { t: 'Understood.', go: 'hello2' }],
    },
    stakes2: { say: 'Then I\'ll have wasted your evening. Wouldn\'t that be nice.', opts: [{ t: 'It would.', go: 'hello2' }] },
    riders: {
      say: 'Eight implants. We call them riders. They\'ll keep you warm, quiet and breathing for as long as the charge lasts. They tell me where you are. And they put your work orders in the corner of your eye, so you never have to remember what you agreed to. Do the job and it ticks itself off.',
      opts: [{ t: 'Can you switch them off?', go: 'riders2' }, { t: 'Convenient.', go: 'hello2' }],
    },
    riders2: { say: 'They\'re Calder property, so yes. I\'ve never had to.', opts: [{ t: 'Good to know.', go: 'hello2' }] },
    hello2: {
      say: 'So. Do we have an agreement?',
      opts: [
        { t: 'Tell me about the last adjuster.', go: 'why' },
        { t: 'Tell me what\'s at stake.', go: 'stakes' },
        { t: 'Tell me about the riders.', go: 'riders' },
        { t: 'Yes. Give me the kit.', do: { kit: 'taken' }, fx: ['give rivet_pistol', 'give charge_cell'], go: 'accept' },
        { t: 'Yes. Keep the kit.', do: { kit: 'refused' }, fx: ['skill 1'], go: 'accept_clean' },
      ],
    },
    accept: {
      say: 'Pistol, rivets, one charge cell. The pistol has our stamp on it. Some people respect that. The rest will shoot at it.',
      hud: 'WORK ORDER 4471/1 · Reach the gate hall · ACCEPTED I. VARGA 23:14', opts: [{ t: 'I\'ll call you when I\'ve read it.', go: null }],
    },
    accept_clean: {
      say: 'Independent. All right. The riders are still ours, but you can keep your conscience.',
      hud: 'WORK ORDER 4471/1 · Reach the gate hall · ACCEPTED I. VARGA 23:14', opts: [{ t: 'I\'ll call you when I\'ve read it.', go: null }],
    },
    again: {
      say: 'Still here? The water isn\'t going to stay out for us.',
      opts: [
        { if: 'nadia=met | nadia=squeezed | nadia=friend', t: 'There\'s a woman stripping your ferry. Nadia Rook.', go: 'sell' },
        { if: 'renn', t: 'Tobias Renn didn\'t take another post.', go: 'renn' },
        { t: 'On my way.', go: null },
      ],
    },
    sell: {
      say: 'Is there. Does she have anything of ours?',
      opts: [
        { t: 'Ask her yourself.', do: { nadia: 'sold' }, fx: ['give charge_cell', 'skill 1', 'launch takes Nadia'], go: 'sold' },
        { t: 'Just scrap. Forget I said it.', go: null },
      ],
    },
    sold: { say: 'That\'s useful, Varga. That\'s what I like about professionals. Take a cell.\n\nYou may hear a launch on the water. Keep walking.', opts: [{ t: '[Walk on.]', go: null }] },
    renn: {
      say: 'No.\n\nHe had a bad chest and he went into cold water. I wrote to his sister myself. I didn\'t tell you because you\'d have asked for double, and I\'d have paid it, and then you\'d have been frightened all night for the same job.',
      opts: [
        { t: 'His rider should have kept him breathing.', go: 'renn2' },
        { t: 'You could have told me.', go: null },
      ],
    },
    renn2: { say: 'It should have.\n\nThe tide, Varga.', opts: [{ t: '[Leave.]', go: null }] },
  },
};

export const nadia = {
  name: 'Nadia Rook', role: 'Salvager, Osmere Ferry 04', area: 'mudflat', until: 'camp', alive: 'nadia!=dead & nadia!=sold',
  start: [{ if: 'nadia=friend', go: 'friend' }, { if: 'nadia=squeezed', go: 'cold' }, { if: 'nadia=met', go: 'back' }, { go: 'hello' }],
  nodes: {
    hello: {
      say: [
        { t: 'You\'re supposed to shout before you climb on someone\'s boat. Oh, look. Another one. Same coat, too.' },
        { if: 'kit=taken', t: 'Same gun, now that I look.' },
      ],
      opts: [
        { t: 'Another one what?', do: { nadia: 'met' }, go: 'renn' },
        { t: 'This ferry is insured property.', do: { nadia: 'met' }, go: 'property' },
        { t: 'Wrong boat. Sorry.', go: null },
      ],
    },
    property: {
      say: 'Is it? It\'s been lying on its side for eleven nights, and I\'m the first person to bring it a blanket.\n\nThe other adjuster said that as well. He was politer.',
      opts: [{ t: 'What other adjuster?', go: 'renn' }, { t: 'I didn\'t see you.', go: null }],
    },
    renn: {
      say: 'Another adjuster. He came through on the third night, walking like the ground owed him money. On the fourth I pulled him out from under the ramp.',
      opts: [{ t: 'Drowned?', go: 'renn2' }],
    },
    renn2: {
      say: 'In two feet of water, with one of those implants in his arm that\'s supposed to do your breathing for you. You tell me, adjuster.\n\nHe had a recorder in his boot. He taped every call he got. I can\'t sell it now — I\'ve listened to it.',
      opts: [
        { if: 'kit=refused', t: 'I turned down their gun. I\'d like to know why I was right.', do: { nadia: 'friend', renn: 'yes' }, go: 'gives' },
        { t: 'I\'ll trade you my med kit for it.', need: 'med_kit', do: { nadia: 'friend', renn: 'yes' }, fx: ['take med_kit'], go: 'gives' },
        { t: 'Hand it over, or I report this boat and everything on it.', do: { nadia: 'squeezed', renn: 'yes' }, go: 'squeeze' },
        { t: 'Hold on to it. I may be back.', go: null },
      ],
    },
    back: {
      say: 'You\'ve got the look now. He had it too.',
      opts: [
        { if: 'kit=refused', t: 'I want to hear that recording. I\'m not one of theirs.', do: { nadia: 'friend', renn: 'yes' }, go: 'gives' },
        { t: 'My med kit for the recorder.', need: 'med_kit', do: { nadia: 'friend', renn: 'yes' }, fx: ['take med_kit'], go: 'gives' },
        { t: 'The recorder, or I report the boat.', do: { nadia: 'squeezed', renn: 'yes' }, go: 'squeeze' },
        { t: 'Not yet.', go: null },
      ],
    },
    gives: { say: 'Play it here. I don\'t want to be the only one who\'s heard it.', opts: [{ t: '[Press play.]', go: 'tape' }] },
    squeeze: { say: 'There. You\'re quicker to threaten than he was. Hope you float.', opts: [{ t: '[Press play.]', go: 'tape' }] },
    tape: {
      who: 'Recorder',
      say: '[A woman, friendly, close to the microphone.] "You made good time. Mind the third plank, it lies."\n\n[Wind. A man\'s voice, tired.] "Renn, third night. I went back through the orders in my eye. I thought a tick was just a tick. It\'s a signature. Everything I finish goes on file as done by me, under my licence, timed to the minute. She wants a breaker opened next. I asked what it feeds and she said lights. I\'m going to go and look before I sign for it."\n\n[It ends there.]',
      do: { knows: 'yes' }, hud: 'NOTE FILED · I. VARGA 23:31',
      opts: [
        { t: 'She said that to me. Word for word.', go: 'after' },
        { t: 'Turn it off.', go: 'after' },
      ],
    },
    after: {
      say: [
        { if: 'nadia=friend', t: 'So don\'t finish anything you haven\'t read. There\'s a smoke canister in the locker. If you meet the sergeant at the checkpoint, ask him to show you his hands.' },
        { if: 'nadia=squeezed', t: 'Now you know what he knew. Get off my boat.' },
      ],
      opts: [{ t: '[Leave.]', go: null }],
    },
    friend: { say: 'Still breathing. You\'re ahead of the average.', opts: [{ t: 'Stay off the ramp tonight.', go: null }] },
    cold: { say: 'You got what you came for.', opts: [{ t: '[Leave.]', go: null }] },
  },
};

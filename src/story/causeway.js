// Causeway checkpoint, 23:50. The Sluice Guard are not guarding anything. They are closing the gates by hand.
export const kestrel = {
  name: 'Sgt. Hal Kestrel', role: 'Sluice Guard', area: 'causeway', until: 'pump', alive: 'kestrel!=dead',
  start: [
    { if: 'kestrel=truth', go: 'ally' }, { if: 'kestrel=calder', go: 'bought' }, { if: 'kestrel=bribed', go: 'paid' },
    { if: 'kestrel=forced', go: 'sour' }, { go: 'hello' },
  ],
  nodes: {
    hello: {
      say: [
        { t: 'That\'s far enough. The road\'s shut. If you\'ve come about the trams, so are they.' },
        { if: 'kit=taken', t: 'And that\'s a Calder stamp on your hip, so go slowly.' },
      ],
      opts: [
        { t: 'Who are you keeping out? There\'s nobody here.', go: 'hands' },
        { if: 'kit=taken', t: 'Calder Mutual. Let me through and your back pay clears in the morning.', go: 'letter' },
        { t: 'One of your people is hurt. Here.', need: 'med_kit', do: { kestrel: 'bribed' }, fx: ['take med_kit', 'truce causeway'], go: 'trade' },
        { if: 'sidearms', t: '[Hand on the pistol] Your safety\'s on, Sergeant. Mine isn\'t.', do: { kestrel: 'forced', alert: 'yes' }, fx: ['code guardhouse'], go: 'force' },
        { t: 'I\'ll go round.', go: null },
      ],
    },
    hands: {
      say: 'Out? Give me your hand. Feel that?\n\n[His palm is one long blister, wrapped in tram tape.]\n\nThere are four gates at Saltgate. You shut them at low water, before the tide turns, and the harbour stays empty behind them. The Tally did it for thirty years and nobody ever said thank you. Now nine of us do it by hand, with iron bars. Every night for eleven nights.',
      opts: [
        { t: 'Nine people can turn four gates?', go: 'three' },
        { t: 'Why hasn\'t anyone told the city?', go: 'city' },
      ],
    },
    city: { say: 'I sent a runner the first night. He came back with a leaflet about saints.', opts: [{ t: 'Can nine of you really turn four gates?', go: 'three' }] },
    three: {
      say: 'Three of them. Gate Three weighs as much as the other three put together. You\'d want forty people on the bars. After the \'09 flood the city put a motor and a clock on it, and then the money ran out for the rest. Thank God it was that way round. Ten past two, down it comes, regular as church bells. We don\'t touch it. The panel\'s in the gate hall, and it only answers to a licence.\n\nOn an ordinary tide, one open gate means wet cellars. Tonight there\'s a surge behind it. Tonight, one open gate and we lose Lowside.',
      opts: [
        { t: 'I\'ll put your back pay in my report. On my licence, whatever Calder says.', do: { kestrel: 'truth' }, fx: ['truce causeway', 'code guardhouse'], go: 'word' },
        { if: 'kit=taken', t: 'Calder will pay you. I\'ll see to it.', go: 'letter' },
        { t: 'I have to get to the gate hall.', go: 'pass' },
      ],
    },
    letter: {
      say: 'Funny. I\'ve had that offer.\n\n[He unfolds a letter. Calder Mutual paper. Eleven nights\' pay, nine names. A relief crew takes the post at two o\'clock. The Guard to be clear by then.]\n\nI haven\'t shown the others. You\'re the second person to say it to me and the first to do it with a straight face.',
      opts: [
        { t: 'Take the money, Sergeant. Take them home.', do: { kestrel: 'calder' }, fx: ['truce causeway', 'code guardhouse'], go: 'takes' },
        { t: 'A relief crew. Have you met them? Has anyone?', go: 'penny' },
        { t: 'I didn\'t know about that letter.', go: 'penny' },
      ],
    },
    penny: {
      say: 'No.\n\n[He reads it again. It takes him longer this time.]\n\nIt took us four nights to learn the bars. You\'d send your relief a night early, wouldn\'t you, if there was one. That\'s not a wage. That\'s a price.',
      opts: [
        { t: 'Your back pay goes in my report. My licence, not theirs.', do: { kestrel: 'truth' }, fx: ['truce causeway', 'code guardhouse'], go: 'word' },
        { t: 'It\'s still eleven nights\' pay.', do: { kestrel: 'calder' }, fx: ['truce causeway', 'code guardhouse'], go: 'takes' },
      ],
    },
    word: { say: 'That\'ll cost you something.\n\nFour-one-oh-eight for the guardhouse. If you\'re still upright at ten past two, listen for us. We\'ll be the ones swearing.', opts: [{ t: 'Ten past two.', go: null }] },
    takes: { say: 'I\'ve got a boy on Gate One who\'s nineteen. All right. All right.\n\nThe road\'s yours. We\'ll go at two, when the relief comes.', opts: [{ t: 'Good man.', go: null }] },
    trade: { say: 'That\'ll do for Osei\'s wrist. Go on, then. I never saw you. I was looking at the sea.', opts: [{ t: 'Why were you looking at the sea?', go: 'hands_after' }, { t: 'Thanks.', go: null }] },
    hands_after: { say: 'Because somebody has to shut the gates before it comes back in, and that\'s us now. There are four of them. Gate Three shuts itself, or we\'d have drowned by now. Go on.', opts: [{ t: '[Leave.]', go: null }] },
    force: { say: 'Four-one-oh-eight, for the guardhouse. You didn\'t need the gun. I\'d have told you for a sandwich.\n\nI\'ll be telling the gate hall about you, though.', opts: [{ t: 'Tell them.', go: null }] },
    pass: { say: 'Then bring me something worth trading, or go round the way the smugglers do. West vent. It\'s tight.', opts: [{ t: 'Let me think.', go: 'hello' }] },
    ally: {
      say: [{ t: 'Ten past two, adjuster.' }, { if: 'b2=cut', t: 'Something\'s gone quiet out there. You can usually hear Gate Three\'s motor humming. Can you hear it?' }],
      opts: [
        { if: 'b2=cut', t: 'I pulled a breaker in the pump gallery.', do: { g3k: 'yes' }, go: 'oops' },
        { t: 'I\'ll be there.', go: null },
      ],
    },
    oops: { say: 'Then put it back. Christ. Before two.', opts: [{ t: '[Leave.]', go: null }] },
    bought: { say: 'We\'re packing up. Don\'t look at me like that. You brought the offer.', opts: [
      { if: 'knows', t: 'Who\'s in this relief crew, Sergeant? Name one of them.', do: { kestrel: 'truth' }, go: 'turned' },
      { t: 'Get home safe.', go: null }] },
    turned: { say: 'Oh, you piece of work. You talked me into it, and now you\'re talking me out of it.\n\n[He tears the letter in half.] Osei! Bars!', opts: [{ t: 'Ten past two.', go: null }] },
    paid: { say: 'I\'m still looking at the sea.', opts: [
      { t: 'Your back pay goes in my report. On my licence.', do: { kestrel: 'truth' }, go: 'word' }, { t: 'Carry on.', go: null }] },
    sour: { say: 'You\'ve got the code. What else, my boots?', opts: [{ t: '[Leave.]', go: null }] },
  },
};

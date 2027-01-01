/* The two guides for praying: one for half an hour, one for a family. Only words live here.
   m = minutes, t = title, x = what it says (a blank line starts a new paragraph), v = Bible verse, ref = where it is.
   {theme} is the theme of that half hour, from the Settings tab of the sheet. A paragraph with {theme} is left out when there is none.
   Bible: Berean Standard Bible, in the public domain. */
window.PRAYER_GUIDE = {
  me: {
    intro: 'All through these 24 hours, people from Hillside are praying, and this half hour is yours. Let this help you, but don’t feel tied to it. If you want to stay longer in one part, stay there.',
    night: 'Thank you for giving God this time in the middle of the night.',
    nightVerse: ['When I remember You on my bed, I think of You through the watches of the night.', 'Psalm 63:6'],
    parts: [
      { m: 3, t: 'Come as you are', x: 'Find a quiet place and take a slow breath. Tell God how you really are today, even if you’re tired or your mind is somewhere else. You don’t need special words.', v: 'Be still and know that I am God.', ref: 'Psalm 46:10' },
      { m: 5, t: 'Give thanks', x: 'Think of three good things from this week and thank him for each one out loud. They can be small, like a meal, a phone call or a good night’s sleep.', v: 'Give thanks to the LORD, for He is good.', ref: 'Psalm 136:1' },
      { m: 5, t: 'Be honest', x: 'Tell him what’s heavy on your heart. If there’s something to confess, say it in your own words. He already knows you, and in Jesus he forgives you.', v: 'If we confess our sins, He is faithful and just to forgive us our sins and to cleanse us from all unrighteousness.', ref: '1 John 1:9' },
      { m: 10, t: 'Pray for others', x: 'At this time we’re praying for {theme}. You could begin there.\n\nThen think of one person, say their name to God, and ask for what they need. After that, go on to someone else. Is there someone you’d love to see come to know Jesus? Say their name too.\n\nIf you run out of words, a short prayer is enough: “Lord, be with them. Give them your peace.”', v: 'Pray for each other so that you may be healed.', ref: 'James 5:16' },
      { m: 4, t: 'Listen', x: 'Be quiet with God for a while. If your mind wanders, just come back. If someone comes to mind, write down their name, so you can call or visit them this week.', v: 'Speak, for Your servant is listening.', ref: '1 Samuel 3:10' },
      { m: 3, t: 'Finish in his peace', x: 'Pray the Lord’s Prayer slowly, and leave in his hands everything you’ve told him.', v: 'Our Father in heaven, hallowed be Your name. Your kingdom come, Your will be done, on earth as it is in heaven. Give us this day our daily bread. And forgive us our debts, as we also have forgiven our debtors. And lead us not into temptation, but deliver us from the evil one.', ref: 'Matthew 6:9-13' },
    ],
    end: 'Your half hour is complete. Thank you for praying with us. Stay as long as you like.',
  },
  fam: {
    intro: 'Sit together wherever you’re comfortable. A grown-up reads, and the children answer however they like. It’s fine if they laugh or move around.',
    parts: [
      { m: 2, t: 'God, here we are', x: 'Hold hands, or put your hands together in the middle of the table. Say it all together: “God, here we are.”', v: 'Let the little children come to Me.', ref: 'Mark 10:14' },
      { m: 2, t: 'Thank you, God', x: 'Each person says something good about today. After each one, everybody answers: “Thank you, God.”' },
      { m: 2, t: 'We’re sorry', x: 'Everyone thinks of something they wish they’d done differently. Nobody has to say it out loud. A grown-up prays: “God, forgive us, and help us forgive each other.”' },
      { m: 2, t: 'Someone who needs God’s help', x: 'Choose one person together and say their name. The little ones can draw a picture for them while the others pray.\n\nOur church is praying for {theme}. You can pray for that too.', v: 'Pray for each other.', ref: 'James 5:16' },
      { m: 2, t: 'A blessing', x: 'A grown-up puts a hand on each child’s shoulder and says: “God loves you, and so do we.” Then the children can bless the grown-ups the same way.', v: 'May the LORD bless you and keep you.', ref: 'Numbers 6:24' },
    ],
    end: 'Thank you for praying together. If there’s still time, sing a song you all know or read a Bible story.',
  },
  note: 'Bible verses are from the Berean Standard Bible, which is in the public domain.',
};

/*
 * BUNKER — what the bots say (js/bots.js picks, js/say.js shows).
 * What somebody really says at such a table: they argue, promise, doubt. About one line in five is funny (owner, 22 Dec 2026: not every line).
 * Uzbek first, the way people in Tashkent speak. The ids are also the names of the recordings: a changed line needs a new one.
 * Lines name nobody and never say what is on a card or who got a vote. Same limits as the cards:
 * nothing about religion, nationality, disability, politics or real people. tests/bots.test.js counts and checks them.
 * m: the moment. open_<category>, accused, defense, vote, event.
 */
(function (root, factory) {
  if (typeof module !== "undefined" && module.exports) module.exports = factory();
  else root.BUNKER_LINES = factory();
})(typeof window !== "undefined" ? window : globalThis, function () {
  const L = (m, list) => list.map((x, i) => ({ id: m + i, m, uz: x[0], en: x[1] }));
  return [].concat(
    L("open_profession", [
      ["Mana mening kasbim. O'ylab ko'ringlar, kerak bo'laman.", "This is my job. Think about it, you'll need me."],
      ["Ishimni yaxshi bilaman, bunkerda ham ishlayman.", "I know my job, and I'll work in the bunker too."],
      ["Kasbim shu. Bu yerda qanday foyda berishini aytaman.", "That's my job. Let me tell you how it can help."],
      ["Hamma bir ish qilishi kerak. Men shuni qila olaman.", "Everybody needs a job here. This one is mine."],
      ["Diplomim bor. Faqat yaqindan qaramanglar.", "I have a diploma. Please don't look closely."]
    ]),
    L("open_biology", [
      ["Yoshim shu. Hali kuchim yetadi.", "That's my age. I still have plenty of energy."],
      ["Yosh muhim emas, kim nima qila olishi muhim.", "Age doesn't matter. What you can do does."],
      ["Mana, yashiradigan narsam yo'q.", "There you go, I have nothing to hide."],
      ["Yoshimni ko'rdinglar, endi \"qachon to'y?\" demanglar.", "Now you know my age. No wedding questions, please."]
    ]),
    L("open_health", [
      ["Sog'lig'im shunaqa. Yashirmadim, ochiq aytdim.", "That's my health. I'm telling you openly."],
      ["Buni hisobga olinglar, lekin shunga qarab chiqarmanglar.", "Keep it in mind, but don't throw me out for it."],
      ["Endi sizlar ham sog'lig'ingizni ko'rsatinglar.", "Now show us your health cards too."],
      ["Sog'liq masalasida yolg'on gapirmayman. Bugun.", "I'm completely honest about my health. Today."]
    ]),
    L("open_hobby", [
      ["Bo'sh vaqtimda shu bilan shug'ullanaman.", "This is what I do in my free time."],
      ["Bu shunchaki xobbi emas, foydasi ham tegadi.", "It's more than a hobby. It can be useful."],
      ["Bunkerda vaqt ko'p, sizlarga ham o'rgataman.", "We'll have lots of time. I can teach you."],
      ["Internetdan o'rganganman, demak professionalman.", "I learned it from videos, so I'm a professional."]
    ]),
    L("open_phobia", [
      ["Buni aytish oson emas, lekin bilib qo'yinglar.", "It's not easy to say, but you should know."],
      ["Bu bunkerda hech kimga xalaqit bermaydi.", "This won't bother anybody in the bunker."],
      ["Endi hamma biladi. Faqat kulmanglar.", "Now everybody knows. Just don't laugh."],
      ["Buni maktabdan beri yashirib kelgandim.", "I've been hiding this since school."]
    ]),
    L("open_baggage", [
      ["Shu narsani o'zim bilan olib keldim.", "This is what I brought with me."],
      ["Meni olsangiz, bu ham bunkerga kiradi.", "If you take me, this comes along too."],
      ["Bunkerda bu narsa albatta kerak bo'ladi.", "We're going to need this in the bunker."],
      ["Bozorda bir soat savdolashib olganman, sotilmaydi.", "An hour of haggling got me this. It's not for sale."]
    ]),
    L("open_fact", [
      ["Buni hech kimga aytmagan edim.", "I've never told anybody this."],
      ["Sirim shu. Endi o'zingiz xulosa qiling.", "That's my secret. Make up your own minds."],
      ["Rosti shu. Endi yashirishdan foyda yo'q.", "It's true. There's no point in hiding it now."],
      ["Bu sirni faqat butun mahalla bilardi.", "Only the whole street knew this."]
    ]),
    L("open_trait", [
      ["Xarakterim shunaqa, boricha qabul qilinglar.", "That's my character. Take me as I am."],
      ["Buni yomon deb o'ylamanglar, bunkerda asqotadi.", "Don't think of it as bad. It could help in there."],
      ["Yillab birga yashaymiz, oldindan bilib qo'yinglar.", "We may live together for years, so now you know."],
      ["Ustida ishlayapman. Ertadan boshlab.", "I'm working on it. Starting tomorrow."]
    ]),
    L("accused", [
      ["Nega hamma menga qarayapti? Men hech narsa qilganim yo'q!", "Why is everybody looking at me? I didn't do anything!"],
      ["Bu noto'g'ri. Avval gapimni eshitinglar.", "That's not fair. Hear me out first."],
      ["Meni ayblashdan oldin o'z kartangizni oching.", "Before you blame me, open your own cards."],
      ["Xo'p, lekin bu yerda mendan xavfliroq odam bor.", "Fine, but somebody here is more dangerous than me."],
      ["Isbotingiz bormi? Shunchaki gapiryapsiz.", "Do you have any proof? You're just talking."],
      ["Yaxshi, buni eslab qolaman.", "All right. I'll remember that."],
      ["Men bunkerga foyda keltiraman, buni unutmanglar.", "I can be useful in there, don't forget that."],
      ["Men yomon emasman, chiroq yomon tushyapti.", "I'm not the problem, it's the lighting."]
    ]),
    L("defense", [
      ["Meni qoldiringlar, foydam tegadi, so'z beraman.", "Keep me. I'll be useful, I promise."],
      ["Shoshmanglar. Men ketsam, kim ishlaydi?", "Wait. If I go, who will do the work?"],
      ["Kartalarimni boshqalar bilan solishtirib ko'ringlar.", "Compare my cards with everybody else's."],
      ["Yana bir raund beringlar, hammasini ko'rsataman.", "Give me one more round and I'll show you everything."],
      ["Men hech kimga yomonlik qilganim yo'q.", "I haven't done anything bad to anybody."],
      ["Adashyapsizlar. Keyin pushaymon bo'lasizlar.", "You're making a mistake, and you'll regret it."],
      ["Idishni o'zim yuvaman. Ha, shuni aytdim.", "I'll do the dishes. Yes, you all heard me."],
      ["Onamga nima deyman: bunkerga ham o'tolmadimmi?", "What do I tell Mum? That I failed the bunker too?"]
    ]),
    L("vote", [
      ["Ovozimni berdim. Qarorim aniq.", "I've voted. My mind is made up."],
      ["Qiyin bo'ldi, lekin kimdir ketishi kerak.", "That was hard, but somebody has to go."],
      ["Shaxsiy hech narsa yo'q, joy kam.", "It's nothing personal. There aren't enough beds."],
      ["Eng kam foydasi tegadigan odamni tanladim.", "I picked the person who helps us least."],
      ["Kartalarga qarab ovoz berdim.", "I looked at the cards, and then I voted."],
      ["Kimga ovoz berganimni aytmayman.", "I'm not saying who I voted for."],
      ["Shoshmay o'yladim, keyin ovoz berdim.", "I took my time with this one."],
      ["Umid qilamanki, adashmadim.", "I hope I got that right."],
      ["Ovoz berdim. Endi ko'zimga qaramanglar.", "I voted. Nobody make eye contact."],
      ["Vijdonim qiynaldi. Uch soniyacha.", "My conscience hurt. For about three seconds."]
    ]),
    L("event", [
      ["Buni kutmagandim.", "I didn't see that coming."],
      ["Endi nima qilamiz?", "What do we do now?"],
      ["Tinchlaninglar, bir yo'lini topamiz.", "Stay calm, we'll find a way."],
      ["Bu hammasini o'zgartiradi.", "This changes everything."],
      ["Yaxshi, davom etamiz.", "All right, let's go on."],
      ["Men aralashmadim, shu yerda o'tirgandim.", "It wasn't me. I've been sitting right here."]
    ])
  );
});

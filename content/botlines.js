/*
 * BUNKER — what the bots say (js/bots.js picks, js/say.js shows).
 * What somebody really says at such a table: they argue, promise, doubt. About one line in five is funny (owner, 22 Dec 2026: not every line).
 * Uzbek first, the way people in Tashkent speak. The ids are also the names of the recordings: a changed line needs a new one.
 * Lines name nobody and never say what is on a card or who got a vote. Same limits as the cards:
 * nothing about religion, nationality, disability, politics or real people. tests/bots.test.js counts and checks them.
 * m: the moment. open_<category>, accused, defense, vote, event. During the discussion: talk_<what about>, and reply_bad, reply_health, reply_good of
 * whoever was talked about. Those say "this person" and "that card"; the plate shows the name, so a recording fits everybody.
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
    ]),
    L("talk_danger", [
      ["Bu kartadan xavotirdaman. Hammamiz bir joyda yashaymiz.", "That card worries me. We'll all live in one place."],
      ["Menimcha, buni bunkerga kiritish xavfli.", "I think it's dangerous to let that into the bunker."],
      ["Ochiq aytaman: men bunday tavakkalga rozi emasman.", "I'll be honest: I don't want to take that risk."],
      ["Kartasini ko'rdinglarmi? Nega hamma jim?", "Did you see that card? Why is nobody saying anything?"],
      ["O'zi yaxshi odamdir, lekin kartasi menga yoqmadi.", "A nice person, I'm sure. I just don't like that card."],
      ["Keyin pushaymon bo'lgandan ko'ra hozir o'ylaylik.", "Better to think about it now than be sorry later."],
      ["Avval shu masalani hal qilaylik, keyin boshqasini.", "Let's settle this one first, then the rest."],
      ["Mening karavotimni undan uzoqroqqa qo'yinglar.", "Please put my bed at the other end of the bunker."]
    ]),
    L("talk_useless", [
      ["Bu kasb bunkerda nimaga kerak bo'ladi?", "What would we do with that job in a bunker?"],
      ["Hozircha undan bizga foyda ko'rmayapman.", "So far I don't see how this person helps us."],
      ["Kasbi qiziq, lekin bizga boshqa odam kerak.", "It's an interesting job, but we need somebody else."],
      ["Joy kam. Kirgan odam ish qilishi kerak.", "There aren't many beds. Whoever gets in has to work."],
      ["Bitta sabab ayting: nega aynan uni olamiz?", "Give me one good reason to take this person."],
      ["Balki boshqa kartalari yaxshiroqdir, ko'raylik.", "Maybe the other cards are better. Let's see them."],
      ["Tinch paytda zo'r kasb. Hozir tinch payt emas.", "A great job in normal times. These aren't normal times."]
    ]),
    L("talk_useful", [
      ["Bu odam bizga kerak, uni qoldiraylik.", "We need this person. Let's keep them."],
      ["Shunday odam bo'lsa, omon qolishimiz osonroq.", "With somebody like this it's easier to survive."],
      ["Men uni albatta olardim.", "I'd take this one for sure."],
      ["Uni chiqarsak, keyin o'zimiz qiynalamiz.", "If we throw this one out, we'll suffer for it."],
      ["Falokatni o'ylasak, uning kartasi juda muhim.", "Think about the disaster. That card really matters."],
      ["Unga ovoz bermanglar, foydasi katta.", "Don't vote for this one, they're too useful."],
      ["U bilan bunkerda xotirjam uxlayman.", "I'd sleep well with somebody like this in there."],
      ["Uning yonidagi karavot meniki, kech qoldinglar.", "The bed next to them is mine. Too late, everybody."]
    ]),
    L("talk_health", [
      ["Sog'lig'i haqida hali hech narsa bilmaymiz.", "We still know nothing about their health."],
      ["Nega sog'liq kartasi hali yopiq?", "Why is that health card still closed?"],
      ["Sog'lig'ini ko'rmaguncha bir narsa deyolmayman.", "I can't decide before I see the health card."],
      ["Meni ko'proq yopiq kartalar tashvishga soladi.", "It's the closed cards that worry me."],
      ["Kimdir nimanidir yashiryapti, sezib turibman.", "Somebody is hiding something. I can feel it."]
    ]),
    L("talk_need", [
      ["Bizga muhim narsa yetishmayapti. Kimda bor?", "We're still missing something important. Who has it?"],
      ["Bu tarkib bilan uzoq chidolmaymiz.", "With this group we won't last long."],
      ["Avval bizga nima kerakligini hal qilaylik.", "Let's decide first what we really need."],
      ["Falokatni unutmanglar, shunga qarab tanlaylik.", "Don't forget the disaster. Let's choose with that in mind."],
      ["Kimda foydali karta bo'lsa, hozir aytsin.", "If you have a useful card, now is the time to say so."],
      ["Hozircha bitta rejamiz bor: umid qilish.", "So far we have one plan: hoping."]
    ]),
    L("talk_self", [
      ["Men ishlashga tayyorman, buni hisobga olinglar.", "I'm ready to work. Keep that in mind."],
      ["Kartalarimga qaranglar, men kerakli odamman.", "Look at my cards. You need me."],
      ["Meni chiqarishga shoshilmanglar.", "Don't be in a hurry to throw me out."],
      ["Men janjal qilmayman, men bilan yashash oson.", "I don't start fights. I'm easy to live with."],
      ["Men ochiq o'ynayapman, sizlar ham shunday qiling.", "I'm playing openly. I'd like you to do the same."],
      ["Meni olsangiz, afsuslanmaysizlar.", "Take me and you won't regret it."],
      ["Men kam yeyman. Deyarli.", "I don't eat much. Well, almost."],
      ["Uxlaganda xurrak otmayman. Guvohim yo'q.", "I don't snore. I have no witnesses."]
    ]),
    L("talk_table", [
      ["Shoshilmaylik, yana bir marta o'ylab ko'raylik.", "Let's not rush. Let's think it over again."],
      ["Kim nima deydi? Hamma fikrini aytsin.", "What does everybody think? Speak up."],
      ["Baribir kimdir tashqarida qoladi.", "In the end somebody has to stay outside."],
      ["Men hali bir qarorga kelmadim.", "I haven't made up my mind yet."],
      ["Jim o'tirganlar ham gapirsin.", "The quiet ones should say something too."],
      ["Yuzga emas, kartalarga qaraylik.", "Let's look at the cards, not at faces."],
      ["Bu yerda ikki kishi menga shubhali tuyulyapti.", "Two people here look suspicious to me."],
      ["Kim choy damlaydi? Gap uzoqqa cho'ziladi.", "Who's making tea? This will be a long talk."]
    ]),
    L("reply_bad", [
      ["Meni noto'g'ri tushundingiz. Kartamni qayta o'qing.", "You got me wrong. Read my card again."],
      ["Siz-chi? Avval o'z kartalaringizga qarang.", "What about you? Look at your own cards first."],
      ["Mayli, unda ishni kim qiladi? Sizmi?", "Fine, then who will do the work? You?"],
      ["Bitta kartaga qarab odamni baholamang.", "You can't judge a person by one card."],
      ["Tushunaman, lekin menga imkon beringlar.", "I understand, but give me a chance."],
      ["Buni ovoz berishda eslayman.", "I'll think of that when we vote."],
      ["Meni emas, foydasi yo'q odamni qidiring.", "Don't look at me. Look for somebody useless."],
      ["Rahmat, bugun eshitgan eng iliq gapim shu.", "Thank you, that's the kindest thing I've heard today."]
    ]),
    L("reply_health", [
      ["Shoshilmang, uni ham ochaman.", "Don't rush me. I'll open that one too."],
      ["Vaqti kelsa, hammasini ko'rasizlar.", "When the time comes, you'll see everything."],
      ["Sizning ham yopiq kartalaringiz bor-ku.", "You have closed cards too, you know."],
      ["Shifokorim hammasi joyida, dedi. Telefonda.", "My doctor says I'm fine. On the phone."]
    ]),
    L("reply_good", [
      ["Rahmat, buni unutmayman.", "Thank you. I won't forget it."],
      ["Eshitdinglarmi? To'g'ri gap.", "Did you hear that? Exactly."],
      ["Ishonganingiz uchun rahmat, foydam tegadi.", "Thanks for trusting me. I'll be useful."],
      ["Birga kirsak, bir-birimizga yordam beramiz.", "If we both get in, we'll help each other."],
      ["Maqtovni yaxshi ko'raman, davom etavering.", "I like compliments. Please go on."]
    ])
  );
});

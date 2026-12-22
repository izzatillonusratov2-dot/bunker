/*
 * BUNKER — what the bots say (js/bots.js picks, js/say.js shows).
 * What somebody really says at such a table: they argue, promise, doubt. About one line in five is funny (owner, 22 Dec 2026: not every line).
 * Uzbek first, the way people in Tashkent speak. The ids are also the names of the recordings: a changed line needs a new one.
 * Lines name nobody and never say what is on a card or who got a vote. Same limits as the cards:
 * nothing about religion, nationality, disability, politics or real people. tests/bots.test.js counts and checks them.
 * m: the moment. When something happens: open_<category>, accused, defense, vote, event, event_good, event_bad, tie, gone (somebody was voted out),
 * card (a special card), room_good, room_bad, change_good, change_bad (a new card changed this bot's mind).
 * During the discussion: talk_<what about>, need_<area> (nobody has it), good_<area> (only this person has it), agree, disagree, grudge, thanks,
 * and reply_bad, reply_health, reply_closed, reply_good of whoever was meant. chat_<what>: answers to what a person wrote in the chat.
 * Lines about somebody say "this person" and "that card"; the plate shows the name, so a recording fits everybody. An area (medicine, food) may be
 * named, a card never.
 * The third value, for a few lines: age, only a "young" (to 40) or an "old" voice says it, so it is recorded for two voices instead of four; under and
 * over, somebody surely so young or so old, by what lies open; mood, only a bot with this temperament; joke. Lines without age fit everybody.
 * Every letter costs money when it is recorded: short lines, 220 at the most. An id is moment + place in the list, and the name of its recording:
 * new lines go to the end of their list, and a recorded line is never moved or replaced by another meaning.
 */
(function (root, factory) {
  if (typeof module !== "undefined" && module.exports) module.exports = factory();
  else root.BUNKER_LINES = factory();
})(typeof window !== "undefined" ? window : globalThis, function () {
  const L = (m, list) => list.map((x, i) => Object.assign({ id: m + i, m, uz: x[0], en: x[1] }, x[2]));
  const joke = true;
  return [].concat(
    L("open_profession", [
      ["Kasbim shu. Kerak bo'laman.", "That's my job. You'll need me."],
      ["Ishimni yaxshi bilaman.", "I'm good at my job."],
      ["Bunkerda ham shu ishni qilaman.", "I'll do the same job in the bunker."],
      ["Diplomim bor. Faqat yaqindan qaramanglar.", "I have a diploma. Don't look too closely.", { joke }],
      ["Ishga chaqqonman, ko'rasizlar.", "I work fast, you'll see.", { age: "young" }],
      ["Shu ishda ko'p yil ishlaganman.", "I've done this job for years.", { age: "old" }],
      ["Sochim shu ishda oqargan.", "My hair went grey in this job.", { age: "old", over: 60 }]
    ]),
    L("open_biology", [
      ["Yosh muhim emas, ish muhim.", "Age doesn't matter, work does."],
      ["Mana, yashiradigan narsam yo'q.", "There you go, nothing to hide."],
      ["Meni ko'rdinglar, endi sizlar oching.", "Now you've seen mine. Your turn."],
      ["Yoshim shu, lekin kuchim yetadi.", "That's my age, but I'm still strong.", { age: "old" }],
      ["Endi \"qachon to'y?\" demanglar.", "No wedding questions, please.", { joke, age: "young" }]
    ]),
    L("open_health", [
      ["Sog'lig'im shu. Yashirmadim.", "That's my health. I'm not hiding it."],
      ["Shunga qarab meni chiqarmanglar.", "Don't throw me out because of this."],
      ["Endi sizlar ham ko'rsatinglar.", "Now show us yours."],
      ["Sog'liq haqida yolg'on gapirmayman. Bugun.", "I never lie about my health. Today.", { joke }]
    ]),
    L("open_hobby", [
      ["Bo'sh vaqtimda shu bilan bandman.", "That's what I do in my free time."],
      ["Bundan sizlarga ham foyda bor.", "This can help you too."],
      ["Xohlasangiz, sizlarga ham o'rgataman.", "I can teach you, if you like."],
      ["Internetdan o'rganganman, demak ustaman.", "I learned it online, so I'm an expert.", { joke }]
    ]),
    L("open_phobia", [
      ["Aytish oson emas, lekin shunaqa.", "It's not easy to say, but it's true."],
      ["Bu hech kimga xalaqit bermaydi.", "This won't bother anybody."],
      ["Faqat kulmanglar, iltimos.", "Please don't laugh."],
      ["Buni ko'pdan beri yashirib yurgandim.", "I've been hiding this for a long time."]
    ]),
    L("open_baggage", [
      ["Mana, shuni olib keldim.", "This is what I brought."],
      ["Bunkerda bu albatta kerak bo'ladi.", "We're going to need this in there."],
      ["Meni olsangiz, buni ham olasiz.", "Take me and you get this too."],
      ["Bozorda bir soat savdolashganman.", "I haggled for an hour to get this.", { joke }]
    ]),
    L("open_fact", [
      ["Buni hech kimga aytmagandim.", "I've never told anybody this."],
      ["Sirim shu. O'zingiz xulosa qiling.", "That's my secret. You be the judge."],
      ["Ha, rost. Yashirib nima qilaman.", "Yes, it's true. Why hide it?"],
      ["Bu sirni faqat butun mahalla bilardi.", "Only the whole street knew this.", { joke }]
    ]),
    L("open_trait", [
      ["Fe'lim shunaqa, nima qilay.", "That's my character. What can I do?"],
      ["Bunkerda bu ham asqotadi.", "This could help in the bunker."],
      ["Birga yashaymiz, bilib qo'yinglar.", "We'll live together, so now you know."],
      ["Ustida ishlayapman. Ertadan.", "I'm working on it. From tomorrow.", { joke }]
    ]),
    L("accused", [
      ["Nega hamma menga qarayapti?", "Why is everybody looking at me?"],
      ["Avval gapimni eshitinglar.", "Hear me out first."],
      ["Oldin o'z kartangizni oching.", "Open your own card first."],
      ["Mendan xavfliroqlar ham bor bu yerda.", "There are more dangerous people here."],
      ["Isbotingiz bormi?", "Do you have any proof?"],
      ["Xo'p, buni eslab qolaman.", "All right, I'll remember that."],
      ["Men sizga nima yomonlik qildim?", "What have I ever done to you?"],
      ["Men yomon emasman, chiroq yomon tushyapti.", "It's not me, it's the lighting.", { joke }],
      ["Yosh bo'lsam ham, gapimni eshitinglar.", "I'm young, but hear me out.", { age: "young", under: 30 }],
      ["Men bola emasman, qo'rqitolmaysiz.", "I'm not a child. You can't scare me.", { age: "old" }],
      ["Keling, tinch gaplashaylik.", "Come on, let's stay calm.", { mood: "calm" }]
    ]),
    L("defense", [
      ["Meni qoldiringlar, foydam tegadi.", "Keep me. I'll be useful."],
      ["Men ketsam, ishni kim qiladi?", "If I go, who does the work?"],
      ["Boshqalarning kartasiga ham qaranglar.", "Look at the other cards too."],
      ["Yana bir raund beringlar.", "Give me one more round."],
      ["Men hech kimga yomonlik qilmadim.", "I haven't hurt anybody."],
      ["Adashyapsizlar, keyin afsus qilasizlar.", "You're wrong, and you'll regret it."],
      ["Idishlarni men yuvaman. Ha, eshitdinglar.", "I'll wash the dishes. Yes, you heard me.", { joke }],
      ["Onamga endi nima deyman?", "What am I going to tell Mum?", { joke, age: "young" }],
      ["Hali rejalarim ko'p, chiqarmanglar.", "I still have so many plans. Keep me.", { age: "young" }],
      ["Ko'pni ko'rganman, maslahatim asqotadi.", "I've seen a lot. My advice will help you.", { age: "old" }]
    ]),
    L("vote", [
      ["Ovoz berdim. Qarorim qat'iy.", "I've voted. I'm sure."],
      ["Qiyin, lekin kimdir ketishi kerak.", "It's hard, but somebody has to go."],
      ["Xafa bo'lmanglar, joy kam.", "Nothing personal. There isn't enough room."],
      ["Kartalarga qarab ovoz berdim.", "I looked at the cards and voted."],
      ["Kimga berganimni aytmayman.", "I won't say who I voted for."],
      ["Ishqilib, adashmagan bo'lay.", "I hope I got it right."],
      ["Ovoz berdim. Ko'zimga qaramanglar.", "I voted. Don't look me in the eye.", { joke }],
      ["Vijdonim qiynaldi. Uch soniyacha.", "I felt guilty. For three seconds.", { joke }]
    ]),
    L("event", [
      ["Buni kutmagandim.", "I didn't see that coming."],
      ["Endi nima qilamiz?", "What do we do now?"],
      ["Vahima qilmanglar, yo'li topiladi.", "Don't panic, we'll find a way."],
      ["Ana xolos.", "Well, that's just great."],
      ["Men emas, shu yerda o'tirgandim.", "It wasn't me. I was sitting here.", { joke }],
      ["Shuncha yo'l bosib shunga keldimmi?", "I came all this way for this?", { joke, mood: "joker" }]
    ]),
    L("event_good", [
      ["Xayriyat, bitta yaxshi xabar.", "Finally, some good news."],
      ["Bu bizga juda kerak edi.", "We really needed that."]
    ]),
    L("event_bad", [
      ["Shusiz ham qiyin edi.", "It was hard enough already."],
      ["Endi ehtiyot bo'laylik.", "Let's be careful now."]
    ]),
    L("tie", [
      ["Ovozlar teng. Diqqat bilan eshitaylik.", "It's a tie. Let's listen carefully."],
      ["Demak, hali kelisholmadik.", "So we still don't agree."],
      ["Yana ovozmi? Qo'lim charchadi.", "Vote again? My hand is tired.", { joke }]
    ]),
    L("gone", [
      ["Qiyin bo'ldi, lekin iloji yo'q edi.", "That was hard, but we had no choice."],
      ["Ishqilib, keyingisi men bo'lmay.", "I just hope I'm not next."],
      ["Balki adashgandirmiz.", "Maybe we were wrong."],
      ["Umrimda bunaqa qaror qilmaganman.", "I've never had to decide anything like that.", { age: "young" }],
      ["Ko'p xayrlashganman, baribir og'ir.", "I've said many goodbyes. It's still hard.", { age: "old" }]
    ]),
    L("card", [
      ["Bu kartani kutmagandim.", "I didn't expect that card."],
      ["Nega aynan hozir?", "Why now?"],
      ["Ana endi qizidi.", "Now it's getting interesting."]
    ]),
    L("room_good", [
      ["Yaxshi, bu asqotadi.", "Good, that will help."],
      ["Bu bilan osonroq bo'ladi.", "That makes things easier."]
    ]),
    L("room_bad", [
      ["Endi buni ham o'ylash kerak.", "Now we have to think about that too."],
      ["Bunker ham charchagan ekan.", "Even the bunker is tired.", { joke }]
    ]),
    L("talk_danger", [
      ["Bu karta meni xavotirga solyapti.", "That card worries me."],
      ["Buni ichkariga kiritish xavfli.", "It's dangerous to let that in."],
      ["Men bunga tavakkal qilmasdim.", "I wouldn't take that risk."],
      ["Kartasini ko'rdinglarmi? Nega hamma jim?", "Did you see that card? Why so quiet?"],
      ["O'zi yaxshi odamdir, lekin kartasi yomon.", "A nice person, maybe. But that's a bad card."],
      ["Karavotimni undan uzoqroqqa qo'yinglar.", "Put my bed far away from this one.", { joke }]
    ]),
    L("talk_contagious", [
      ["Bu hammamizga yuqadi.", "We'll all catch it."],
      ["Avval tuzalsin, keyin gaplashamiz.", "Get well first, then we'll talk."]
    ]),
    L("talk_sick", [
      ["Buni davolay olamizmi?", "Can we treat that?"],
      ["Achinaman, lekin dori kam.", "I'm sorry, but we're short of medicine."]
    ]),
    L("talk_useless", [
      ["Bu kasb bunkerda nimaga kerak?", "What good is that job in a bunker?"],
      ["Undan hozircha foyda ko'rmayapman.", "I don't see how this one helps us."],
      ["Kirgan odam ishlashi kerak.", "Whoever gets in has to work."],
      ["Nega aynan uni olamiz?", "Why take this one?"],
      ["Tinch paytda zo'r kasb edi.", "It was a great job in normal times.", { joke }]
    ]),
    L("talk_useful", [
      ["Bu odam bizga kerak.", "We need this person."],
      ["Men uni albatta olardim.", "I'd take this one for sure."],
      ["Uni chiqarsak, o'zimizga qiyin bo'ladi.", "Without this one we'll struggle."],
      ["Bunaqa odam bilan omon qolamiz.", "With somebody like this we'll survive."],
      ["Unga ovoz bermanglar.", "Don't vote for this one."],
      ["Foydasi katta, qoldiraylik.", "Very useful. Let's keep this one."],
      ["Uning yonidagi karavot meniki.", "The bed next to this one is mine.", { joke }]
    ]),
    L("talk_health", [
      ["Nega sog'liq kartasi hali yopiq?", "Why is that health card still closed?"],
      ["Sog'lig'ini ham bilaylik.", "Let's find out about their health too."],
      ["Sog'lig'ini ko'rmay, bir narsa demayman.", "I'll say nothing before I see the health card."],
      ["Nimadir yashiryapti, sezyapman.", "This one is hiding something. I can feel it."]
    ]),
    L("talk_closed", [
      ["Yopiq kartasi ko'p, o'zi jim.", "So many closed cards, and so quiet."],
      ["Yopiq kartalari haqida ham gapirsin.", "I'd like to hear about those closed cards."],
      ["Yomon bo'lmasa, nega indamayapti?", "If it's nothing bad, why so quiet?"]
    ]),
    L("talk_need", [
      ["Muhim narsa yetishmayapti.", "We're still missing something important."],
      ["Bu tarkib bilan uzoqqa bormaymiz.", "We won't get far with this group."],
      ["Falokatni unutmanglar.", "Don't forget the disaster."],
      ["Bitta rejamiz bor: umid qilish.", "We have one plan: hoping.", { joke }]
    ]),
    L("need_med", [
      ["Kasal bo'lsak, kim davolaydi?", "If we get ill, who will treat us?"],
      ["Davolaydigan odam hali yo'q.", "We still have nobody to treat people."]
    ]),
    L("need_food", [
      ["Ertaga nima yeymiz?", "What will we eat tomorrow?"],
      ["Ovqat masalasi hali ochiq.", "We still have no plan for food."]
    ]),
    L("need_build", [
      ["Biror narsa buzilsa, kim tuzatadi?", "If something breaks, who fixes it?"],
      ["Bizga qo'li gul usta kerak.", "We need somebody good at repairs."]
    ]),
    L("need_def", [
      ["Bizni kim himoya qiladi?", "Who's going to protect us?"],
      ["Eshikni birov buzsa-chi?", "What if somebody breaks the door down?"]
    ]),
    L("need_sci", [
      ["Bizga ilmi bor odam kerak.", "We need somebody who knows science."],
      ["Nima bo'lganini kim tushuntiradi?", "Who can explain what happened?"]
    ]),
    L("good_med", [
      ["Kasal bo'lsak, shu odam kerak.", "If we get ill, we'll need this one."],
      ["Davolashda umidimiz shu odamdan.", "If somebody gets ill, this one is our hope."]
    ]),
    L("good_food", [
      ["U bilan och qolmaymiz.", "With this one we won't go hungry."],
      ["Ovqat masalasini u hal qiladi.", "This one solves our food problem."]
    ]),
    L("good_build", [
      ["Buzilganini shu odam tuzatadi.", "This is who will fix things."],
      ["Ish biladigan odam, qoldiraylik.", "This one can build things. Let's keep them."]
    ]),
    L("good_def", [
      ["U bo'lsa, tinch uxlaymiz.", "With this one we can sleep in peace."],
      ["Bizni shu odam himoya qiladi.", "This person can protect us."]
    ]),
    L("good_sci", [
      ["Bizga bilimli odam kerak, mana u.", "We need somebody with knowledge. Here they are."],
      ["Nima qilishni shu odam biladi.", "This one knows what to do."]
    ]),
    L("agree", [
      ["Men ham shunday o'ylayapman.", "I think so too."],
      ["To'g'ri gap.", "That's right."],
      ["Qo'shilaman.", "I agree."],
      ["Kartalar ham shuni aytyapti.", "The cards say the same."],
      ["Qo'shilaman. O'zim ham hayronman.", "I agree. I'm surprised too.", { joke }]
    ]),
    L("disagree", [
      ["Qo'shilmayman.", "I don't agree."],
      ["Yo'q, men boshqacha o'ylayman.", "No, I see it differently."],
      ["Kartasiga yana bir qaranglar.", "Look at that card again."],
      ["Shoshilib xulosa qilmaylik.", "Let's not judge too quickly."],
      ["Qiziq fikr. Noto'g'ri, lekin qiziq.", "Interesting idea. Wrong, but interesting.", { joke }]
    ]),
    L("grudge", [
      ["Bu odam meni ayblagandi, esimda.", "This one blamed me. I remember."],
      ["Menga qarshi gapirdi, qanday ishonay?", "This one spoke against me. Why trust them?"],
      ["Avval u meni aybladi.", "This one blamed me first."]
    ]),
    L("thanks", [
      ["U yonimni oldi, men ham yonini olaman.", "This one took my side, so I take theirs."],
      ["Menga ishondi, men ham ishonaman.", "This one trusted me. I trust them too."],
      ["Yaxshilikni unutmayman. U qolsin.", "I don't forget a kindness. Keep this one."]
    ]),
    L("change_good", [
      ["Fikrim o'zgardi, u qolsin.", "I've changed my mind. Keep this one."],
      ["Adashibman, kartasi yaxshi ekan.", "I was wrong. That's a good card."],
      ["Mana bu boshqa gap!", "Now that's different!"]
    ]),
    L("change_bad", [
      ["Yonini olgandim, endi bilmayman.", "I took this one's side. Now I don't know."],
      ["Bu kartadan keyin fikrim o'zgardi.", "That card changed my mind."],
      ["Gapimni qaytarib olaman.", "I take it back."]
    ]),
    L("talk_self", [
      ["Men ishlashga tayyorman.", "I'm ready to work."],
      ["Kartalarimga qaranglar, kerakman.", "Look at my cards. You need me."],
      ["Men janjal qilmayman.", "I don't start fights."],
      ["Meni olsangiz, afsuslanmaysiz.", "Take me, you won't regret it."],
      ["Men kam yeyman. Ba'zan.", "I don't eat much. Sometimes.", { joke }],
      ["Tungi navbatchilik menga oson.", "Night shifts are easy for me.", { age: "young" }],
      ["Telefonsiz ham yashayman. Menimcha.", "I can live without my phone. I think.", { joke, age: "young" }],
      ["Og'ir kunlarni ko'rganman, qo'rqmayman.", "I've seen hard times. I'm not afraid.", { age: "old" }],
      ["Men erta turaman. Sizlar ham.", "I get up early. So will you.", { joke, age: "old" }]
    ]),
    L("talk_table", [
      ["Shoshilmaylik, o'ylab ko'raylik.", "Let's not rush. Let's think."],
      ["Kim nima deydi?", "What does everybody think?"],
      ["Men hali qaror qilmadim.", "I haven't decided yet."],
      ["Jim o'tirganlar ham gapirsin.", "The quiet ones should speak too."],
      ["Yuzga emas, kartaga qaraylik.", "Look at the cards, not the faces."],
      ["Choyni kim damlaydi?", "Who's making tea?", { joke }],
      ["Shoshmanglar, bolalarim.", "Slow down, my dears.", { age: "old", over: 60 }],
      ["Baqirmasdan gaplashaylik.", "Let's talk without shouting.", { mood: "calm" }],
      ["Kimdir hammasini aytmayapti.", "Somebody isn't telling us everything.", { mood: "suspicious" }],
      ["Ovqat qachon?", "When do we eat?", { joke, mood: "joker" }],
      ["Yordam kerak bo'lsa, aytinglar.", "If you need help, tell me.", { mood: "helper" }],
      ["Men gapga emas, kartaga ishonaman.", "I trust cards, not words.", { mood: "stubborn" }]
    ]),
    L("reply_bad", [
      ["Kartamni yana bir o'qing.", "Read my card again."],
      ["Siz-chi? O'zingizga qarang.", "What about you? Look at yourself."],
      ["Bitta kartaga qarab baho bermang.", "Don't judge me by one card."],
      ["Tushunaman, lekin imkon bering.", "I understand, but give me a chance."],
      ["Ovoz berishda buni eslayman.", "I'll remember this when we vote."],
      ["Rahmat, juda iliq gap bo'ldi.", "Thank you, how very kind.", { joke }],
      ["Yoshligim ayb emas.", "Being young isn't a crime.", { age: "young", under: 30 }],
      ["Kattaga shunday gapiriladimi, bolam?", "Is that how you talk to your elders?", { age: "old", over: 60 }],
      ["Xafa emasman. Foydam tegadi.", "No hard feelings. I can help.", { mood: "helper" }],
      ["Gapiravering, men shu yerdaman.", "Keep talking. I'm staying.", { mood: "stubborn" }]
    ]),
    L("reply_good", [
      ["Rahmat, unutmayman.", "Thank you. I won't forget it."],
      ["Eshitdinglarmi? To'g'ri gap.", "Did you hear that? Exactly."],
      ["Ishonchingiz uchun rahmat.", "Thanks for trusting me."],
      ["Yana maqtang, yoqyapti.", "Go on, I like compliments.", { joke }],
      ["Nega maqtayapsiz?", "Why are you praising me?", { mood: "suspicious" }]
    ]),
    L("reply_health", [
      ["Shoshmang, ochaman.", "Be patient, I'll open it."],
      ["Hamma sog'lig'ini ochdimi?", "Has everybody else shown theirs?"],
      ["Shifokor hammasi joyida dedi. Telefonda.", "My doctor says I'm fine. On the phone.", { joke }]
    ]),
    L("reply_closed", [
      ["Navbatim kelsa, ochaman.", "I'll open it when it's my turn."],
      ["Hammada yopiq karta bor.", "Everybody has closed cards."]
    ]),
    L("chat_hello", [
      ["Salom! Kartalarni gaplashamizmi?", "Hi! Shall we talk about the cards?"],
      ["Salom! Meni chiqarmaysiz-a?", "Hi! You won't vote me out, will you?", { joke }]
    ]),
    L("chat_fine", [
      ["Yaxshi, rahmat. Hozircha joyim bor.", "Fine, thanks. I still have my seat."]
    ]),
    L("chat_bot", [
      ["Ha, botman. Bu sir emas.", "Yes, I'm a bot. It's no secret."]
    ]),
    L("chat_who", [
      ["Menimcha, shu odam ketsin.", "I think this one should go."],
      ["Men shu odamdan shubhalanaman.", "This is the one I don't trust."]
    ]),
    L("chat_open", [
      ["Ochiq turibdi, qarang.", "It's open. Have a look."]
    ]),
    L("chat_yes", [
      ["Xo'p, sizga ovoz bermayman.", "All right, I won't vote for you."]
    ]),
    L("chat_no", [
      ["Va'da bermayman.", "I can't promise that."]
    ]),
    L("chat_thanks", [
      ["Arzimaydi.", "You're welcome."]
    ]),
    L("chat_unsure", [
      ["Hozir bir narsa deyolmayman.", "I can't say right now."],
      ["Biroz o'ylab ko'ray.", "Let me think about it."],
      ["Yaxshi savol. Boshqasini bering.", "Good question. Ask another one.", { joke }]
    ]),
    L("chat_secret", [
      ["Ovozim sir.", "My vote is a secret."]
    ])
  );
});

/*
 * BUNKER — what the bots say (js/bots.js picks, js/say.js shows).
 * Uzbek first, as a quick-tongued 20-year-old in Tashkent would say it; the English line is its own joke, not a translation.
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
      ["Diplomim bor. Faqat yaqindan qaramanglar", "I have a diploma. Please don't look closely"],
      ["Onam bu kasbni hammaga maqtab yuradi, siz ham boshlang", "Mum has been bragging about this job for years. Your turn"],
      ["Stajim bor: uch kun va bitta tushlik", "Work experience: three days and one lunch break"],
      ["Mana kasbim. Oylikni so'ramanglar", "That's my job. Salary questions are closed"],
      ["Rezyumega \"stressga chidamli\" deb ham yozganman", "My CV also says \"team player\". It lies a little"]
    ]),
    L("open_biology", [
      ["Yoshimni ko'rdinglar, endi \"qachon to'y?\" demanglar", "Now you know my age. No wedding questions"],
      ["Pasportda shunaqa. Tizzamda boshqacha", "My passport says one thing, my knees say another"],
      ["Yoshga emas, energiyaga qarang. Hozir bir uxlab olay", "Judge my energy, not my age. Right after my nap"],
      ["Bu ma'lumotni qo'shnilar allaqachon biladi", "The neighbours already had all of this"]
    ]),
    L("open_health", [
      ["Tibbiy kartam qalin, o'qishga bir kecha ketadi", "My medical file has a sequel"],
      ["Xolam bunga bitta giyoh buyurgan, ichyapman", "An aunt prescribed a herbal tea. We're all watching"],
      ["Spravka bor. Spravkani tog'am bergan", "I have a doctor's note. The doctor is my cousin"],
      ["Sog'liq masalasida yolg'on gapirmayman. Bugun", "I'm completely honest about my health. Today"]
    ]),
    L("open_hobby", [
      ["Bu hobbi emas, hayot tarzi. Onam \"bekorchilik\" deydi", "It's a lifestyle. Mum calls it \"doing nothing\""],
      ["Men bor joyda zerikmaysiz, ogohlantirdim", "Nobody gets bored around me. You've been warned"],
      ["Bunga shuncha pul ketganki, endi foydasi tegishi shart", "I've spent too much on this for it to be useless"],
      ["YouTube'dan o'rganganman, demak professionalman", "Learned it from videos, so basically a professional"]
    ]),
    L("open_phobia", [
      ["Kulmanglar, jiddiy gap. Mayli, ozgina kulinglar", "Don't laugh. Fine, one small laugh"],
      ["Endi zaif joyimni bildingiz. Foydalanmang, iltimos", "Now you know my weak spot. Please don't use it"],
      ["Qo'rqaman, lekin chiroyli qo'rqaman", "I'm scared, but I do it with style"],
      ["Buni maktabdan beri yashirib kelgandim", "I've been hiding this since primary school"]
    ]),
    L("open_baggage", [
      ["Chorsudan bir soat savdolashib olganman, sotilmaydi", "An hour of haggling got me this. Not for sale"],
      ["\"Kerakli narsa oling\" deyishdi. Mana, keraklisi", "They said pack light. I packed important"],
      ["Tegmanglar, hali bo'lib to'lashi tugamagan", "Hands off, I'm still paying for it monthly"],
      ["Bu sumkani hatto buvim ham titkilolmagan", "Not even my nosiest aunt has searched this bag"]
    ]),
    L("open_fact", [
      ["Bu sirni faqat butun mahalla bilardi", "Only the whole street knew this"],
      ["Telegram guruhga yozmanglar, iltimos", "Please don't put this in the group chat"],
      ["Ha, shunaqa bo'lgan. Uzun gap, osh ustida aytaman", "Yes, it happened. Long story, needs snacks"],
      ["O'zim ham hozir birinchi marta eshitgandek bo'ldim", "I'm as surprised as you are"]
    ]),
    L("open_trait", [
      ["Xarakterim shunaqa, almashtirib beradigan do'kon yo'q", "That's my personality. No returns"],
      ["O'rtoqlarim ko'nikkan, siz ham ko'nikasiz", "My friends got used to it. You have years to learn"],
      ["Kamchilik emas, uslub deb qabul qilinglar", "Think of it as a feature, not a bug"],
      ["Ustida ishlayapman. Ertadan boshlab", "I'm working on it. Starting tomorrow"]
    ]),
    L("accused", [
      ["E, menda nima alamingiz bor? Kecha salom bergandim-ku", "What did I do to you? I even said hello"],
      ["Muhrni boshqaga bosing, men toza odamman", "Go stamp someone else, I've just been ironed"],
      ["Bu tuhmat! Guvohlarim choyxonada o'tiribdi", "Slander. My witnesses are at the teahouse"],
      ["Yaxshi, yodimda qoldi. Alamga xotiram zo'r", "Noted. I forget birthdays, but never this"],
      ["Aka, sekinroq, hali sumkamni ham ochmadim", "Easy, I haven't even unpacked yet"],
      ["Men yomon emasman, chiroq yomon tushyapti", "I'm not the problem, it's the lighting"],
      ["Ko'nglim qoldi. Somsa bilan tuzaladi", "That hurt. A snack may save our friendship"],
      ["Kim gapiryapti o'zi? Avval o'zingizga qarang", "Big words from someone who also needs a bed"]
    ]),
    L("defense", [
      ["Meni chiqarsangiz, oshga kim qarab turadi?", "Throw me out and who watches the rice?"],
      ["Bitta imkon bering, ertadan boshqa odam bo'laman", "One more chance. The new me starts tomorrow"],
      ["Tashqari sovuq, kurtkam esa uyda qolgan", "It's cold out there and I brought no jacket"],
      ["Idishni o'zim yuvaman. Ha, shuni aytdim", "I'll do the dishes. Yes, you all heard me"],
      ["Men ketsam, g'iybatni kim yuritadi?", "If I go, who keeps the gossip running?"],
      ["Onamga nima deyman: bunkerga ham o'tolmadimmi?", "What do I tell Mum? I failed the bunker too?"],
      ["Karovat shartmas, ko'rpacha ham bo'ladi, qoldiring", "Forget the bed, I'll take the floor. Keep me"],
      ["Eng zo'r kartam hali ochilmagan. Balki", "You haven't seen my best card. Possibly"]
    ]),
    L("vote", [
      ["Shaxsiy hech narsa yo'q, hammasi karovat uchun", "Nothing personal. It's about the bed"],
      ["Ovoz berdim. Endi ko'zimga qaramanglar", "I voted. Nobody make eye contact"],
      ["Vijdonim qiynaldi. Uch soniyacha", "That was hard. For about three seconds"],
      ["Uzoq o'yladim, keyin yuragim aytganini qildim", "I thought long and hard, then went with my gut"],
      ["Kimligini aytmayman, to'yimga kelmay qo'yadi", "Not saying who. I still want them at my party"],
      ["Mantiq bilan ovoz berdim, kamdan-kam bo'ladi", "I voted with logic. Frame this moment"],
      ["Tanga tashlamadim. Rostdan. Deyarli", "I did not flip a coin. Mostly"],
      ["Buni keyin osh ustida urishib olamiz", "We can fight about this over dinner"],
      ["Ovozim maxfiy, yuzim esa sotib qo'yyapti", "My vote is secret. My face is not"],
      ["Karovatlarni sanadim. Kimgadir yetmadi", "I counted the beds. Somebody didn't fit"]
    ]),
    L("event", [
      ["Boshlandi... Tinchgina o'tiruvdik-a", "And we were having such a quiet evening"],
      ["Bizning mahallada har kuni shunaqa", "This is just a normal day on my street"],
      ["Men aralashmadim, shu yerda o'tirgandim", "Wasn't me. I've been sitting right here"],
      ["Kim javobgar? Faqat men emas, iltimos", "Who's in charge of this? Please say not me"],
      ["Choy qo'yinglar, bu gap uzoqqa cho'ziladi", "Put the kettle on, this will take a while"],
      ["Rejam bor edi, lekin boshqa kunga", "I had a plan for this. For a different day"]
    ])
  );
});

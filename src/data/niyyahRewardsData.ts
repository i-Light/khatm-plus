export interface NiyyahIntentionItem {
  id: string;
  titleAr: string;
  titleEn: string;
  descAr: string;
  descEn: string;
  evidenceAr: string;
  evidenceEn: string;
  sourceAr: string;
  sourceEn: string;
  accentColor: string;
}

export type HadithGradingAr = "صحيح" | "حسن صحيح";
export type HadithGradingEn = "Sahih" | "Hasan Sahih";

export interface SpecialQuranReward {
  id: string;
  pages: number[];
  surahIds: number[];
  targetSurahId: number;
  targetAyah: number;
  titleAr: string;
  titleEn: string;
  rewardAr: string;
  rewardEn: string;
  hadithAr: string;
  hadithEn: string;
  citationAr: string;
  citationEn: string;
  gradingAr: HadithGradingAr;
  gradingEn: HadithGradingEn;
  fridayHighlight?: boolean;
  /** True when the virtue applies to specific verse(s)/pages rather than every page of the Surah */
  verseSpecific?: boolean;
}

export interface DetectContextualRewardsParams {
  surahId: number;
  activePages?: number[];
  currentPage: number;
  isFriday?: boolean;
}

export interface ContextualRewardsResult {
  matchedRewards: SpecialQuranReward[];
  otherRewards: SpecialQuranReward[];
}

const STORAGE_KEY_SAVED_NIYYAH_IDS = "quran_app_saved_niyyah_ids_v1";
const STORAGE_KEY_NIYYAH_RENEWED_DATE = "quran_app_niyyah_renewed_date_v1";

export const NIYYAH_FOUNDATION_HADITH = {
  arabic: "«إِنَّمَا الأَعْمَالُ بِالنِّيَّاتِ، وَإِنَّمَا لِكُلِّ امْرِئٍ مَا نَوَى»",
  english:
    '"Actions are judged only by intentions, and every person shall have only what they intended."',
  sourceAr: "متفق عليه: صحيح البخاري (1) • صحيح مسلم (1907)",
  sourceEn: "Agreed upon: Sahih al-Bukhari 1; Sahih Muslim 1907",
} as const;

export const NIYYAH_INTENTIONS: NiyyahIntentionItem[] = [
  {
    id: "letter_hasanat",
    titleAr: "تحصيل عشر حسنات بكل حرف",
    titleEn: "Ten Good Deeds for Every Single Letter",
    descAr:
      "أحتسب عند الله أجر كل حرف أتلوه بعشر حسنات مضاعفة من فضل الله الواسع.",
    descEn:
      "Seeking ten multiplied good deeds (hasanat) from Allah's bounty for every single letter recited.",
    evidenceAr:
      "«مَنْ قَرَأَ حَرْفًا مِنْ كِتَابِ اللَّهِ فَلَهُ بِهِ حَسَنَةٌ، وَالحَسَنَةُ بِعَشْرِ أَمْثَالِهَا، لَا أَقُولُ الم حَرْفٌ، وَلَكِنْ أَلِفٌ حَرْفٌ وَلَامٌ حَرْفٌ وَمِيمٌ حَرْفٌ»",
    evidenceEn:
      '"Whoever recites a letter from the Book of Allah will be credited with a good deed, and a good deed receives a tenfold reward. I do not say that Alif-Lam-Mim is one letter, rather Alif is a letter, Lam is a letter, and Mim is a letter."',
    sourceAr: "جامع الترمذي (2910) — صحيح",
    sourceEn: "Jami' at-Tirmidhi 2910 — Sahih",
    accentColor: "#10B981",
  },
  {
    id: "tadabbur_understanding",
    titleAr: "تدبُّر كلام الله وفهم معانيه",
    titleEn: "Pondering & Understanding Allah's Book",
    descAr:
      "أنوي حضور القلب وإعمال الفكر في فهم آيات الله والاتعاظ بهداياتها.",
    descEn:
      "Engaging the heart and mind to reflect deeply upon Allah's verses, meanings, and guidance.",
    evidenceAr:
      "﴿كِتَٰبٌ أَنزَلۡنَٰهُ إِلَيۡكَ مُبَٰرَكٞ لِّيَدَّبَّرُوٓاْ ءَايَٰتِهِۦ وَلِيَتَذَكَّرَ أُوْلُواْ ٱلۡأَلۡبَٰبِ﴾ • ﴿أَفَلَا يَتَدَبَّرُونَ ٱلۡقُرۡءَانَ أَمۡ عَلَىٰ قُلُوبٍ أَقۡفَالُهَآ﴾",
    evidenceEn:
      '"[This is] a blessed Book which We have revealed to you, [O Muhammad], that they might reflect upon its verses and that those of understanding would be reminded." • "Then do they not reflect upon the Qur\'an?"',
    sourceAr: "سورة ص (29) • سورة محمد (24)",
    sourceEn: "Qur'an 38:29 & 47:24",
    accentColor: "#0EA5E9",
  },
  {
    id: "learn_and_teach",
    titleAr: "الدخول في خيرية التعلُّم والتعليم",
    titleEn: "Prophetic Excellence of Learning & Teaching",
    descAr:
      "أنوي تعلُّم كتاب الله وإتقان تلاوته ومعانيه، ومشاركة ما أستفيده مع أهلي ومن حولي.",
    descEn:
      "Entering the Prophetic rank of the best of people by learning the Qur'an and sharing what I learn with family and others.",
    evidenceAr: "«خَيْرُكُمْ مَنْ تَعَلَّمَ القُرْآنَ وَعَلَّمَهُ»",
    evidenceEn:
      '"The best among you are those who learn the Qur\'an and teach it."',
    sourceAr: "صحيح البخاري (5027)",
    sourceEn: "Sahih al-Bukhari 5027",
    accentColor: "#D97706",
  },
  {
    id: "act_upon_quran",
    titleAr: "العمل بالقرآن والتخلُّق بأخلاقه",
    titleEn: "Living by the Qur'an & Embodying Its Ethics",
    descAr:
      "أنوي امتثال أوامره واجتناب نواهيه والتأسي بأخلاق النبي ﷺ التي كانت ترجمةً حية للقرآن.",
    descEn:
      "Following its commands, heeding its prohibitions, and embodying its noble character in daily conduct.",
    evidenceAr:
      "سُئِلَتْ عَائِشَةُ رَضِيَ اللَّهُ عَنْهَا عَنْ خُلُقِ نَبِيِّ اللَّهِ ﷺ فَقَالَتْ: «فَإِنَّ خُلُقَ نَبِيِّ اللَّهِ ﷺ كَانَ القُرْآنَ»",
    evidenceEn:
      'When \'A\'ishah (may Allah be pleased with her) was asked about the character of the Prophet of Allah ﷺ, she said: "Verily, the character of the Prophet of Allah ﷺ was the Qur\'an."',
    sourceAr: "صحيح مسلم (746)",
    sourceEn: "Sahih Muslim 746",
    accentColor: "#059669",
  },
  {
    id: "prophetic_sunnah",
    titleAr: "اتباع السنة في الورد والترتيل والتفاعل",
    titleEn: "Following the Prophetic Sunnah in Recitation",
    descAr:
      "أنوي المداومة على الورد اليومي، والترتيل بتؤدة، وسؤال الله عند آيات الرحمة والاستعاذة عند آيات العذاب.",
    descEn:
      "Keeping a consistent daily Wird with measured tartil, asking Allah at verses of mercy, and seeking refuge at verses of punishment.",
    evidenceAr:
      "«يَقْرَأُ مُتَرَسِّلًا، إِذَا مَرَّ بِآيَةٍ فِيهَا تَسْبِيحٌ سَبَّحَ، وَإِذَا مَرَّ بِسُؤَالٍ سَأَلَ، وَإِذَا مَرَّ بِتَعَوُّذٍ تَعَوَّذَ»",
    evidenceEn:
      '"He ﷺ recited in an unhurried, measured tone: whenever he passed by a verse glorifying Allah he glorified Him, whenever he passed by a verse of supplication he asked, and whenever he passed by a verse of seeking refuge he sought refuge."',
    sourceAr: "صحيح مسلم (772 و681)",
    sourceEn: "Sahih Muslim 772 & 681",
    accentColor: "#14B8A6",
  },
  {
    id: "shafaah_elevation",
    titleAr: "شفاعة القرآن ورفعة الدرجات في الجنة",
    titleEn: "Qur'anic Intercession & Elevation in Paradise",
    descAr:
      "أرجو أن يأتي القرآن شفيعاً لي يوم القيامة، وسبباً للارتقاء في درجات الجنة.",
    descEn:
      "Seeking the Qur'an's intercession (Shafa'ah) on the Day of Resurrection and ascending the degrees of Paradise.",
    evidenceAr:
      "«اقْرَءُوا القُرْآنَ فَإِنَّهُ يَأْتِي يَوْمَ القِيَامَةِ شَفِيعًا لِأَصْحَابِهِ» • «يُقَالُ لِصَاحِبِ القُرْآنِ: اقْرَأْ وَارْتَقِ وَرَتِّلْ كَمَا كُنْتَ تُرَتِّلُ فِي الدُّنْيَا، فَإِنَّ مَنْزِلَتَكَ عِنْدَ آخِرِ آيَةٍ تَقْرَؤُهَا»",
    evidenceEn:
      '"Recite the Qur\'an, for on the Day of Resurrection it will come as an intercessor for its companions." • "It will be said to the companion of the Qur\'an: Recite, ascend, and recite with tartil as you used to in the world, for your station is at the last verse you recite."',
    sourceAr: "صحيح مسلم (804) • سنن أبي داود (1464 — صحيح)",
    sourceEn: "Sahih Muslim 804; Sunan Abi Dawud 1464 — Sahih",
    accentColor: "#F59E0B",
  },
  {
    id: "healing_sakina",
    titleAr: "استنزال السكينة والرحمة وشفاء القلب",
    titleEn: "Tranquility, Enveloping Mercy & Heart Healing",
    descAr:
      "أستشفي بالقرآن لأمراض القلب، طلباً للسكينة وغشيان الرحمة وحفوف الملائكة وذكر الله في الملأ الأعلى.",
    descEn:
      "Seeking tranquility (Sakinah), enveloping mercy, angelic company, and healing for the heart.",
    evidenceAr:
      "﴿وَنُنَزِّلُ مِنَ ٱلۡقُرۡءَانِ مَا هُوَ شِفَآءٞ وَرَحۡمَةٞ لِّلۡمُؤۡمِنِينَ﴾ • «إِلَّا نَزَلَتْ عَلَيْهِمِ السَّكِينَةُ، وَغَشِيَتْهُمُ الرَّحْمَةُ وَحَفَّتْهُمُ المَلَائِكَةُ، وَذَكَرَهُمُ اللَّهُ فِيمَنْ عِنْدَهُ»",
    evidenceEn:
      '"And We send down of the Qur\'an that which is healing and mercy for the believers." • "...Tranquility descends upon them, mercy envelops them, the angels surround them, and Allah mentions them among those with Him."',
    sourceAr: "سورة الإسراء (82) • صحيح مسلم (2699)",
    sourceEn: "Qur'an 17:82; Sahih Muslim 2699",
    accentColor: "#6366F1",
  },
  {
    id: "ahl_al_quran",
    titleAr: "التشرُّف بولاية أهل القرآن وخاصَّة الله",
    titleEn: "Being Among Allah's Special People of the Qur'an",
    descAr:
      "أنوي ملازمة كتاب الله محبةً وتعظيماً لأُكتَب من أهل القرآن الذين هم أهل الله وخاصته.",
    descEn:
      "Devoting myself to Allah's Book so as to be counted among the People of the Qur'an, who are Allah's special people.",
    evidenceAr:
      "«إِنَّ لِلَّهِ أَهْلِينَ مِنَ النَّاسِ» قَالُوا: يَا رَسُولَ اللَّهِ، مَنْ هُمْ؟ قَالَ: «هُمْ أَهْلُ القُرْآنِ، أَهْلُ اللَّهِ وَخَاصَّتُهُ»",
    evidenceEn:
      '"Indeed, Allah has His own special people among mankind." They asked: "O Messenger of Allah, who are they?" He said: "They are the People of the Qur\'an—the people of Allah and those closest to Him."',
    sourceAr: "سنن ابن ماجه (215 — صحيح)",
    sourceEn: "Sunan Ibn Majah 215 — Sahih",
    accentColor: "#8B5CF6",
  },
];

const DEFAULT_NIYYAH_IDS: string[] = NIYYAH_INTENTIONS.map((item) => item.id);
const VALID_NIYYAH_ID_SET: Set<string> = new Set(DEFAULT_NIYYAH_IDS);

function getLocalTodayKey(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function getSavedNiyyahIds(): string[] {
  if (typeof window === "undefined") {
    return [...DEFAULT_NIYYAH_IDS];
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_SAVED_NIYYAH_IDS);
    if (!raw) {
      return [...DEFAULT_NIYYAH_IDS];
    }
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [...DEFAULT_NIYYAH_IDS];
    }
    const filtered = parsed.filter(
      (id): id is string => typeof id === "string" && VALID_NIYYAH_ID_SET.has(id)
    );
    return filtered.length > 0 ? filtered : [...DEFAULT_NIYYAH_IDS];
  } catch {
    return [...DEFAULT_NIYYAH_IDS];
  }
}

export function saveNiyyahIds(ids: string[]): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    const validIds = Array.from(
      new Set(ids.filter((id) => VALID_NIYYAH_ID_SET.has(id)))
    );
    window.localStorage.setItem(
      STORAGE_KEY_SAVED_NIYYAH_IDS,
      JSON.stringify(validIds)
    );
  } catch {
    // Ignore storage quota or private-mode restrictions
  }
}

export function hasRenewedNiyyahToday(): boolean {
  if (typeof window === "undefined") {
    return false;
  }
  try {
    const storedDate = window.localStorage.getItem(
      STORAGE_KEY_NIYYAH_RENEWED_DATE
    );
    return storedDate === getLocalTodayKey();
  } catch {
    return false;
  }
}

export function markNiyyahRenewedToday(): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.localStorage.setItem(
      STORAGE_KEY_NIYYAH_RENEWED_DATE,
      getLocalTodayKey()
    );
  } catch {
    // Ignore storage quota or private-mode restrictions
  }
}

const PAGES_ZAHRAWAN: number[] = Array.from({ length: 75 }, (_, i) => i + 2);
const PAGES_AL_KAHF: number[] = Array.from({ length: 12 }, (_, i) => 293 + i);
const PAGES_ISRA_ZUMAR: number[] = [
  ...Array.from({ length: 12 }, (_, i) => 282 + i),
  ...Array.from({ length: 10 }, (_, i) => 458 + i),
];

export const AUTHENTIC_SPECIAL_REWARDS: SpecialQuranReward[] = [
  {
    id: "al_fatihah",
    surahIds: [1],
    pages: [1],
    targetSurahId: 1,
    targetAyah: 1,
    titleAr: "سورة الفاتحة — أعظم سورة في القرآن",
    titleEn: "Surah Al-Fatihah — Greatest Surah in the Qur'an",
    rewardAr:
      "السبع المثاني والقرآن العظيم، ونورٌ لم يُؤتَه نبيٌّ قبل النبي ﷺ، قسَمها الله بينه وبين عبده ولعبده ما سأل.",
    rewardEn:
      "Al-Sab' al-Mathani and the Grand Qur'an—a light never granted to any prophet before, divided between Allah and His servant, granting the servant what they ask.",
    hadithAr:
      "«الحَمْدُ لِلَّهِ رَبِّ العَالَمِينَ هِيَ السَّبْعُ المَثَانِي، وَالقُرْآنُ العَظِيمُ الَّذِي أُوتِيتُهُ» • «أَبْشِرْ بِنُورَيْنِ أُوتِيتَهُمَا لَمْ يُؤْتَهُمَا نَبِيٌّ قَبْلَكَ: فَاتِحَةُ الكِتَابِ، وَخَوَاتِيمُ سُورَةِ البَقَرَةِ، لَنْ تَقْرَأَ بِحَرْفٍ مِنْهُمَا إِلَّا أُعْطِيتَهُ»",
    hadithEn:
      '"Al-Hamdu lillahi Rabbil-\'Alamin is the Seven Oft-Repeated Verses and the Grand Qur\'an which I have been given." • "Rejoice in two lights given to you which were not given to any prophet before you: the Opening of the Book and the concluding verses of Surat al-Baqarah; you will never recite a letter from them except that you will be granted it."',
    citationAr: "صحيح البخاري (4474) • صحيح مسلم (395 و806)",
    citationEn: "Sahih al-Bukhari 4474; Sahih Muslim 395 & 806",
    gradingAr: "صحيح",
    gradingEn: "Sahih",
  },
  {
    id: "al_zahrawan",
    surahIds: [2, 3],
    pages: PAGES_ZAHRAWAN,
    targetSurahId: 2,
    targetAyah: 1,
    titleAr: "الزهراوان: سورتا البقرة وآل عمران",
    titleEn: "Al-Zahrawan: Al-Baqarah & Ali 'Imran",
    rewardAr:
      "تأتيان يوم القيامة كأنهما غمامتان تحاجّان عن صاحبهما، وأخذُ سورة البقرة بركةٌ وتَركُها حسرة، وينفر الشيطان من البيت الذي تُقرأ فيه.",
    rewardEn:
      "Two luminous clouds pleading on behalf of their companion on the Day of Judgment; taking hold of Al-Baqarah brings barakah and drives Shaytan out of the home.",
    hadithAr:
      "«اقْرَءُوا الزَّهْرَاوَيْنِ البَقَرَةَ وَسُورَةَ آلِ عِمْرَانَ، فَإِنَّهُمَا تَأْتِيَانِ يَوْمَ القِيَامَةِ كَأَنَّهُمَا غَمَامَتَانِ... تُحَاجَّانِ عَنْ أَصْحَابِهِمَا، اقْرَءُوا سُورَةَ البَقَرَةِ، فَإِنَّ أَخْذَهَا بَرَكَةٌ، وَتَرْكَهَا حَسْرَةٌ، وَلَا تَسْتَطِيعُهَا البَطَلَةُ» • «إِنَّ الشَّيْطَانَ يَنْفِرُ مِنَ البَيْتِ الَّذِي تُقْرَأُ فِيهِ سُورَةُ البَقَرَةِ»",
    hadithEn:
      '"Recite the two luminous ones, Al-Baqarah and Ali \'Imran, for on the Day of Resurrection they will come like two clouds... pleading for their companions. Recite Surat al-Baqarah, for holding fast to it is a blessing and forsaking it is a regret, and sorcerers cannot withstand it." • "Verily, Shaytan flees from the house in which Surat al-Baqarah is recited."',
    citationAr: "صحيح مسلم (804 و780)",
    citationEn: "Sahih Muslim 804 & 780",
    gradingAr: "صحيح",
    gradingEn: "Sahih",
  },
  {
    id: "ayat_al_kursi",
    surahIds: [2],
    pages: [42],
    targetSurahId: 2,
    targetAyah: 255,
    verseSpecific: true,
    titleAr: "آية الكرسي (البقرة: 255) — أعظم آية",
    titleEn: "Ayat al-Kursi (2:255) — Greatest Verse in Allah's Book",
    rewardAr:
      "أعظم آية في كتاب الله؛ من قرأها عند النوم لم يزل عليه من الله حافظ ولا يقربه شيطان حتى يصبح، ومن قرأها دبر كل صلاة مكتوبة لم يمنعه من دخول الجنة إلا الموت.",
    rewardEn:
      "Greatest verse in the Book of Allah; protection from Shaytan until morning when recited at bedtime, and reciting it after every obligatory prayer leaves nothing between the believer and entering Paradise except death.",
    hadithAr:
      "«يَا أَبَا المُنْذِرِ، أَتَدْرِي أَيُّ آيَةٍ مِنْ كِتَابِ اللَّهِ مَعَكَ أَعْظَمُ؟» قَالَ: ﴿ٱللَّهُ لَآ إِلَٰهَ إِلَّا هُوَ ٱلۡحَيُّ ٱلۡقَيُّومُ﴾، فَضَرَبَ فِي صَدْرِي وَقَالَ: «وَاللَّهِ لِيَهْنِكَ العِلْمُ أَبَا المُنْذِرِ» • «مَنْ قَرَأَ آيَةَ الكُرْسِيِّ فِي دُبُرِ كُلِّ صَلَاةٍ مَكْتُوبَةٍ لَمْ يَمْنَعْهُ مِنْ دُخُولِ الجَنَّةِ إِلَّا أَنْ يَمُوتَ»",
    hadithEn:
      '"O Abu al-Mundhir, do you know which verse from the Book of Allah with you is greatest?" He recited Ayat al-Kursi, so the Prophet ﷺ patted his chest and said: "By Allah, may knowledge bring you joy, O Abu al-Mundhir!" • "Whoever recites Ayat al-Kursi after every obligatory prayer, nothing prevents him from entering Paradise except death."',
    citationAr:
      "صحيح مسلم (810) • صحيح البخاري (2311) • النسائي في السنن الكبرى (9848 — صحيح)",
    citationEn:
      "Sahih Muslim 810; Sahih al-Bukhari 2311; Al-Nasa'i in As-Sunan al-Kubra 9848 — Sahih",
    gradingAr: "صحيح",
    gradingEn: "Sahih",
  },
  {
    id: "baqarah_last_two",
    surahIds: [2],
    pages: [49],
    targetSurahId: 2,
    targetAyah: 285,
    verseSpecific: true,
    titleAr: "خواتيم سورة البقرة (285–286)",
    titleEn: "Last Two Verses of Al-Baqarah (2:285–286)",
    rewardAr:
      "نورٌ أُوتيه النبي ﷺ من كنز تحت العرش، ومن قرأ بهما في ليلةٍ كفَتاه الشرور والآفات أو قيام الليل، ولا يُقرأ بحرف منهما إلا أُعطيه.",
    rewardEn:
      "A light granted from beneath the Throne; whoever recites these two concluding verses at night, they will suffice and protect him.",
    hadithAr:
      "«مَنْ قَرَأَ بِالآيَتَيْنِ مِنْ آخِرِ سُورَةِ البَقَرَةِ فِي لَيْلَةٍ كَفَتَاهُ»",
    hadithEn:
      '"Whoever recites the last two verses of Surat al-Baqarah at night, they will suffice him."',
    citationAr: "صحيح البخاري (5009) • صحيح مسلم (806 و808)",
    citationEn: "Sahih al-Bukhari 5009; Sahih Muslim 806 & 808",
    gradingAr: "صحيح",
    gradingEn: "Sahih",
  },
  {
    id: "al_kahf",
    surahIds: [18],
    pages: PAGES_AL_KAHF,
    targetSurahId: 18,
    targetAyah: 1,
    fridayHighlight: true,
    titleAr: "سورة الكهف وعشر آيات من أولها",
    titleEn: "Surah Al-Kahf & Its Opening 10 Verses",
    rewardAr:
      "حفظُ عشر آيات من أولها عصمةٌ من فتنة المسيح الدجال، وقراءةُ سورة الكهف يوم الجمعة تُضيء لقارئها من النور ما بين الجمعتين.",
    rewardEn:
      "Memorizing and reciting the opening ten verses protects from the trial of ad-Dajjal, and reciting Surat al-Kahf on Friday illuminates the believer with light between the two Fridays.",
    hadithAr:
      "«مَنْ حَفِظَ عَشْرَ آيَاتٍ مِنْ أَوَّلِ سُورَةِ الكَهْفِ عُصِمَ مِنَ الدَّجَّالِ» • «مَنْ قَرَأَ سُورَةَ الكَهْفِ فِي يَوْمِ الجُمُعَةِ أَضَاءَ لَهُ مِنَ النُّورِ مَا بَيْنَ الجُمُعَتَيْنِ»",
    hadithEn:
      '"Whoever memorizes ten verses from the beginning of Surat al-Kahf will be protected from ad-Dajjal." • "Whoever recites Surat al-Kahf on Friday, a light will shine for him between the two Fridays."',
    citationAr: "صحيح مسلم (809) • المستدرك للحاكم (2/399) والبيهقي — صحيح",
    citationEn: "Sahih Muslim 809; Al-Hakim 2/399 & Al-Bayhaqi — Sahih",
    gradingAr: "صحيح",
    gradingEn: "Sahih",
  },
  {
    id: "isra_zumar",
    surahIds: [17, 39],
    pages: PAGES_ISRA_ZUMAR,
    targetSurahId: 17,
    targetAyah: 1,
    titleAr: "الورد النبوي الليلي: الإسراء والزُّمر",
    titleEn: "Nightly Prophetic Wird: Al-Isra' & Az-Zumar",
    rewardAr:
      "سنةٌ نبوية ثابتة كان النبي ﷺ يواظب عليها كل ليلة قبل نومه لما جمعتاه من التوحيد والإخلاص والبعث.",
    rewardEn:
      "An authentic nightly Sunnah: the Prophet ﷺ used not to sleep until he recited Bani Isra'il (Al-Isra') and Az-Zumar.",
    hadithAr:
      "عَنْ عَائِشَةَ رَضِيَ اللَّهُ عَنْهَا قَالَتْ: «كَانَ النَّبِيُّ ﷺ لَا يَنَامُ حَتَّى يَقْرَأَ بَنِي إِسْرَائِيلَ وَالزُّمَرَ»",
    hadithEn:
      '\'A\'ishah (may Allah be pleased with her) reported: "The Prophet ﷺ used not to sleep until he recited Bani Isra\'il (Al-Isra\') and Az-Zumar."',
    citationAr: "جامع الترمذي (2920 — صحيح)",
    citationEn: "Jami' at-Tirmidhi 2920 — Sahih",
    gradingAr: "صحيح",
    gradingEn: "Sahih",
  },
  {
    id: "sajdah_mulk",
    surahIds: [32, 67],
    pages: [415, 416, 417, 562, 563, 564],
    targetSurahId: 67,
    targetAyah: 1,
    titleAr: "الورد الليلي والشفاعة: السجدة والمُلك",
    titleEn: "Nightly Wird & Intercession: As-Sajdah & Al-Mulk",
    rewardAr:
      "سورة الملك ثلاثون آية شفعت لصاحبها حتى غُفر له، وكان النبي ﷺ لا ينام حتى يقرأ (الم تنزيل) السجدة و(تبارك الذي بيده الملك).",
    rewardEn:
      "A Surah of thirty verses (Al-Mulk) interceded for its companion until he was forgiven, and the Prophet ﷺ did not sleep until reciting As-Sajdah and Al-Mulk.",
    hadithAr:
      "«إِنَّ سُورَةً مِنَ القُرْآنِ ثَلَاثُونَ آيَةً شَفَعَتْ لِرَجُلٍ حَتَّى غُفِرَ لَهُ، وَهِيَ سُورَةُ تَبَارَكَ الَّذِي بِيَدِهِ المُلْكُ» • «كَانَ النَّبِيُّ ﷺ لَا يَنَامُ حَتَّى يَقْرَأَ الم تَنْزِيلُ، وَتَبَارَكَ الَّذِي بِيَدِهِ المُلْكُ»",
    hadithEn:
      '"Verily, a Surah in the Qur\'an of thirty verses interceded for a man until he was forgiven; it is Surat Tabarak alladhi bi-yadihi al-mulk." • "The Prophet ﷺ used not to sleep until he recited Alif-Lam-Mim Tanzil (As-Sajdah) and Tabarak alladhi bi-yadihi al-mulk."',
    citationAr:
      "سنن أبي داود (1400) والترمذي (2891 — حسن) • جامع الترمذي (2892 — صحيح)",
    citationEn:
      "Sunan Abi Dawud 1400 & Tirmidhi 2891 — Hasan; Jami' at-Tirmidhi 2892 — Sahih",
    gradingAr: "حسن صحيح",
    gradingEn: "Hasan Sahih",
  },
  {
    id: "al_fath",
    surahIds: [48],
    pages: [511, 512, 513, 514, 515],
    targetSurahId: 48,
    targetAyah: 1,
    titleAr: "سورة الفتح — أحبُّ إلى النبي ﷺ مما طلعت عليه الشمس",
    titleEn: "Surah Al-Fath — Dearer Than All the Sun Rises Upon",
    rewardAr:
      "سورة البشارة والمغفرة والرضوان، أخبر النبي ﷺ أنها أحبُّ إليه من الدنيا وما طلعت عليه الشمس.",
    rewardEn:
      "Revealed with glad tidings of forgiveness and divine pleasure—more beloved to the Prophet ﷺ than everything upon which the sun rises.",
    hadithAr:
      "«لَقَدْ أُنْزِلَتْ عَلَيَّ اللَّيْلَةَ سُورَةٌ لَهِيَ أَحَبُّ إِلَيَّ مِمَّا طَلَعَتْ عَلَيْهِ الشَّمْسُ»، ثُمَّ قَرَأَ: ﴿إِنَّا فَتَحۡنَا لَكَ فَتۡحٗا مُّبِينٗا﴾",
    hadithEn:
      '"Tonight a Surah has been revealed to me that is dearer to me than everything upon which the sun rises," then he recited: "Indeed, We have given you a clear conquest" (48:1).',
    citationAr: "صحيح البخاري (4177)",
    citationEn: "Sahih al-Bukhari 4177",
    gradingAr: "صحيح",
    gradingEn: "Sahih",
  },
  {
    id: "al_kafirun",
    surahIds: [109],
    pages: [603],
    targetSurahId: 109,
    targetAyah: 1,
    titleAr: "سورة الكافرون — براءة من الشرك",
    titleEn: "Surah Al-Kafirun — Exoneration from Shirk",
    rewardAr:
      "سورة التوحيد الخالص؛ أوصى النبي ﷺ بقراءتها عند النوم والختم بها فإنها براءة من الشرك.",
    rewardEn:
      "The declaration of pure monotheism; reciting it before sleeping and concluding the night with it is an exoneration from shirk.",
    hadithAr:
      "«اقْرَأْ ﴿قُلۡ يَٰٓأَيُّهَا ٱلۡكَٰفِرُونَ﴾ ثُمَّ نَمْ عَلَى خَاتِمَتِهَا، فَإِنَّهَا بَرَاءَةٌ مِنَ الشِّرْكِ»",
    hadithEn:
      '"Recite \'Say: O disbelievers\' (Surat al-Kafirun) and then sleep upon concluding it, for verily it is an exoneration from shirk."',
    citationAr: "سنن أبي داود (5055) وجامع الترمذي (3403 — صحيح)",
    citationEn: "Sunan Abi Dawud 5055 & Jami' at-Tirmidhi 3403 — Sahih",
    gradingAr: "صحيح",
    gradingEn: "Sahih",
  },
  {
    id: "al_ikhlas",
    surahIds: [112],
    pages: [604],
    targetSurahId: 112,
    targetAyah: 1,
    titleAr: "سورة الإخلاص — تعدل ثلث القرآن",
    titleEn: "Surah Al-Ikhlas — Equal to One-Third of the Qur'an",
    rewardAr:
      "والذي نفسي بيده إنها لتعدل ثلث القرآن، وحبُّها لما اشتملت عليه من صفة الرحمن يُوجب محبة الله ودخول الجنة.",
    rewardEn:
      "Equal in reward to one-third of the Qur'an, and loving it for its pure description of the Most Merciful brings Allah's love and entry into Paradise.",
    hadithAr:
      "«وَالَّذِي نَفْسِي بِيَدِهِ إِنَّهَا لَتَعْدِلُ ثُلُثَ القُرْآنِ» • «حُبُّكَ إِيَّاهَا أَدْخَلَكَ الجَنَّةَ»",
    hadithEn:
      '"By the One in Whose Hand is my soul, it is surely equivalent to one-third of the Qur\'an." • "Your love for it has admitted you into Paradise."',
    citationAr: "صحيح البخاري (5013 و7375 و774)",
    citationEn: "Sahih al-Bukhari 5013, 7375 & 774",
    gradingAr: "صحيح",
    gradingEn: "Sahih",
  },
  {
    id: "al_muawwidhatayn",
    surahIds: [113, 114],
    pages: [604],
    targetSurahId: 113,
    targetAyah: 1,
    titleAr: "المعوِّذتان: سورتا الفلق والناس",
    titleEn: "Al-Mu'awwidhatayn: Al-Falaq & An-Nas",
    rewardAr:
      "آياتٌ لم يُرَ مثلهن قط في الاستعاذة والتحصُّن بالله دبر الصلوات، وفي الصباح والمساء وعند النوم.",
    rewardEn:
      "Verses unlike anything revealed before for seeking Allah's protection after obligatory prayers, morning and evening, and before sleep.",
    hadithAr:
      "«أَلَمْ تَرَ آيَاتٍ أُنْزِلَتِ اللَّيْلَةَ لَمْ يُرَ مِثْلُهُنَّ قَطُّ: ﴿قُلۡ أَعُوذُ بِرَبِّ ٱلۡفَلَقِ﴾ وَ﴿قُلۡ أَعُوذُ بِرَبِّ ٱلنَّاسِ﴾»",
    hadithEn:
      '"Have you not seen verses revealed tonight the like of which has never been seen before: \'Say: I seek refuge in the Lord of daybreak\' and \'Say: I seek refuge in the Lord of mankind\'?"',
    citationAr: "صحيح مسلم (814) • سنن أبي داود (1523 — صحيح)",
    citationEn: "Sahih Muslim 814; Sunan Abi Dawud 1523 — Sahih",
    gradingAr: "صحيح",
    gradingEn: "Sahih",
  },
  {
    id: "sajdah_tilawah",
    surahIds: [7, 13, 16, 17, 19, 22, 25, 27, 32, 38, 41, 53, 84, 96],
    pages: [
      176, 251, 272, 293, 309, 334, 337, 365, 379, 416, 454, 480, 528, 589, 597,
    ],
    targetSurahId: 96,
    targetAyah: 19,
    verseSpecific: true,
    titleAr: "مواضع سجود التلاوة (15 سجدة في المصحف)",
    titleEn: "Prostration of Recitation (15 Sajdah Verses)",
    rewardAr:
      "إذا قرأ ابن آدم السجدة فسجد اعتزل الشيطان يبكي ويقول: يا ويله، أُمر ابن آدم بالسجود فسجد فله الجنة.",
    rewardEn:
      "When the believer recites a verse of Sajdah and prostrates to Allah, Shaytan withdraws weeping and Paradise is decreed for the one who prostrated.",
    hadithAr:
      "«إِذَا قَرَأَ ابْنُ آدَمَ السَّجْدَةَ فَسَجَدَ اعْتَزَلَ الشَّيْطَانُ يَبْكِي، يَقُولُ: يَا وَيْلَهُ، أُمِرَ ابْنُ آدَمَ بِالسُّجُودِ فَسَجَدَ فَلَهُ الجَنَّةُ، وَأُمِرْتُ بِالسُّجُودِ فَأَبَيْتُ فَلِيَ النَّارُ»",
    hadithEn:
      '"When the son of Adam recites a verse of Sajdah and prostrates, Shaytan withdraws weeping, saying: Woe to me! The son of Adam was commanded to prostrate and he prostrated, so Paradise is his; and I was commanded to prostrate and refused, so the Fire is mine."',
    citationAr: "صحيح مسلم (81)",
    citationEn: "Sahih Muslim 81",
    gradingAr: "صحيح",
    gradingEn: "Sahih",
  },
];

export function detectContextualRewards({
  surahId,
  activePages,
  currentPage,
  isFriday = typeof Date !== "undefined" && new Date().getDay() === 5,
}: DetectContextualRewardsParams): ContextualRewardsResult {
  const pagesToCheck =
    activePages && activePages.length > 0 ? activePages : [currentPage];
  const pageSet = new Set<number>(pagesToCheck);

  const matchedRewards: SpecialQuranReward[] = [];
  const otherRewards: SpecialQuranReward[] = [];

  for (const reward of AUTHENTIC_SPECIAL_REWARDS) {
    const matchesPage = reward.pages.some((p) => pageSet.has(p));
    const matchesSurah =
      !reward.verseSpecific && reward.surahIds.includes(surahId);
    const matchesFriday = Boolean(reward.fridayHighlight && isFriday);

    if (matchesPage || matchesSurah || matchesFriday) {
      matchedRewards.push(reward);
    } else {
      otherRewards.push(reward);
    }
  }

  return { matchedRewards, otherRewards };
}

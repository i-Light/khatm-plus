import type { AppThemeId } from "./themes";
import { APP_THEMES } from "./themes";
import type { SurahInfo } from "./quranRepository";

export type AppLanguageCode = "system" | "ar" | "en";

export function resolveIsArabic(language: AppLanguageCode): boolean {
  if (language === "ar") return true;
  if (language === "en") return false;
  if (typeof navigator !== "undefined") {
    return (navigator.language || "ar").toLowerCase().startsWith("ar");
  }
  return true;
}

/**
 * Always format numbers with standard Arabic numerals (0-9), never Eastern Arabic-Indic (Indian) numerals.
 */
export function toWesternNumerals(input: number | string): string {
  return String(input).replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (ch) => {
    const cp = ch.charCodeAt(0);
    return String(cp >= 0x06f0 ? cp - 0x06f0 : cp - 0x0660);
  });
}

export function toArabicDigits(num: number | string): string {
  return toWesternNumerals(num);
}

export const ENGLISH_SURAH_NAMES: readonly string[] = [
  "Al-Fatihah", "Al-Baqarah", "Ali 'Imran", "An-Nisa", "Al-Ma'idah", "Al-An'am",
  "Al-A'raf", "Al-Anfal", "At-Tawbah", "Yunus", "Hud", "Yusuf",
  "Ar-Ra'd", "Ibrahim", "Al-Hijr", "An-Nahl", "Al-Isra", "Al-Kahf",
  "Maryam", "Taha", "Al-Anbya", "Al-Hajj", "Al-Mu'minun", "An-Nur",
  "Al-Furqan", "Ash-Shu'ara", "An-Naml", "Al-Qasas", "Al-'Ankabut", "Ar-Rum",
  "Luqman", "As-Sajdah", "Al-Ahzab", "Saba", "Fatir", "Ya-Sin",
  "As-Saffat", "Sad", "Az-Zumar", "Ghafir", "Fussilat", "Ash-Shura",
  "Az-Zukhruf", "Ad-Dukhan", "Al-Jathiyah", "Al-Ahqaf", "Muhammad", "Al-Fath",
  "Al-Hujurat", "Qaf", "Adh-Dhariyat", "At-Tur", "An-Najm", "Al-Qamar",
  "Ar-Rahman", "Al-Waqi'ah", "Al-Hadid", "Al-Mujadila", "Al-Hashr", "Al-Mumtahanah",
  "As-Saf", "Al-Jumu'ah", "Al-Munafiqun", "At-Taghabun", "At-Talaq", "At-Tahrim",
  "Al-Mulk", "Al-Qalam", "Al-Haqqah", "Al-Ma'arij", "Nuh", "Al-Jinn",
  "Al-Muzzammil", "Al-Muddaththir", "Al-Qiyamah", "Al-Insan", "Al-Mursalat", "An-Naba",
  "An-Nazi'at", "'Abasa", "At-Takwir", "Al-Infitar", "Al-Mutaffifin", "Al-Inshiqaq",
  "Al-Buruj", "At-Tariq", "Al-A'la", "Al-Ghashiyah", "Al-Fajr", "Al-Balad",
  "Ash-Shams", "Al-Layl", "Ad-Duhaa", "Ash-Sharh", "At-Tin", "Al-'Alaq",
  "Al-Qadr", "Al-Bayyinah", "Az-Zalzalah", "Al-'Adiyat", "Al-Qari'ah", "At-Takathur",
  "Al-'Asr", "Al-Humazah", "Al-Fil", "Quraysh", "Al-Ma'un", "Al-Kawthar",
  "Al-Kafirun", "An-Nasr", "Al-Masad", "Al-Ikhlas", "Al-Falaq", "An-Nas",
];

export interface TajweedRuleText {
  title: string;
  subtitle: string;
  description: string;
  example: string;
}

export interface AppStrings {
  isArabic: boolean;
  appTitle: string;
  subtitleTajweed: string;
  subtitleNormal: string;
  fridayKahfTitle: string;
  fridayKahfSubtitle: string;
  readNowArrow: string;
  continueReadingPrefix: (name: string) => string;
  continueSubtext: (page: number, verse: number) => string;
  continueArrow: string;
  searchPlaceholder: string;
  surahsTabTitle: (count: number) => string;
  bookmarksTabTitle: (count: number) => string;
  surahTitlePrefix: (name: string) => string;
  meccanLabel: string;
  medinanLabel: string;
  versesAndPageMeta: (count: number, startPage: number) => string;
  pageShort: (page: number) => string;
  matchingSurahsTitle: (count: number) => string;
  matchingVersesTitle: (count: number, capped: boolean) => string;
  noSearchResults: string;
  searchVerseHeader: (sid: number, name: string, vnum: number) => string;
  searchVerseMeta: (page: number, juz: number) => string;
  noBookmarksTitle: string;
  noBookmarksHint: string;
  bookmarkItemTitle: (name: string, verse: number) => string;
  removeLabel: string;
  surahStartLabel: string;
  surahEndLabel: string;
  prevSurahButton: (prevName: string) => string;
  nextSurahButton: (nextName: string) => string;
  surahsBackButton: string;
  readerTopSurahTitle: (id: number, name: string) => string;
  readerTopSubinfo: (page: number, juz: number, verse: number) => string;
  autoScrollPause: string;
  autoScrollStart: string;
  speedLabel: (speed: string) => string;
  ayahModalTitle: (name: string, verse: number) => string;
  removeBookmarkAction: string;
  saveBookmarkAction: string;
  quickJumpTitle: string;
  quickJumpFilterPlaceholder: string;
  verseNumberLabel: (v: number) => string;
  openSurahStart: (name: string) => string;
  settingsTitle: string;
  settingsSubtitle: string;
  languageSectionTitle: string;
  langSystem: string;
  langArabic: string;
  langEnglish: string;
  appearanceSectionTitle: string;
  mushafSectionTitle: string;
  tajweedModeTitle: string;
  tajweedModeDesc: string;
  normalModeTitle: string;
  normalModeDesc: string;
  tajweedGuideButton: string;
  viewArrow: string;
  fontSizeTitle: string;
  fontSizeUnit: (pt: number) => string;
  autoScrollSpeedTitle: string;
  keepScreenOnTitle: string;
  keepScreenOnDesc: string;
  enabledBadge: string;
  supportSectionTitle: string;
  buyMeACoffeeTitle: string;
  buyMeACoffeeSubtitle: string;
  saveAndBackButton: string;
  tajweedGuideHeader: string;
  tajweedGuideSubheader: string;
  closeGuideButton: string;
  tajweedRules: TajweedRuleText[];
  bookmarkAddedToast: string;
  bookmarkRemovedToast: string;
  themeTitle: (theme: AppThemeId) => string;
  themeDesc: (theme: AppThemeId) => string;
  voiceSectionTitle: string;
  voiceFollowTitle: string;
  voiceFollowDesc: string;
  voiceMistakesTitle: string;
  voiceMistakesDesc: string;
  voiceModelTitle: string;
  voiceModelOfflineDesc: string;
  voiceModelReady: string;
  voiceModelRequiredHint: string;
  voiceNoInternetError: string;
  voiceDownloadFailedError: string;
  voiceModelDownloadBtn: string;
  voiceModelDownloading: (pct: number) => string;
  voiceModelCancelBtn: string;
  voiceModelDeleteBtn: string;
  voiceStartBtn: string;
  voiceStopBtn: string;
  voiceInitializing: string;
  voiceListening: string;
  voiceTrackingAyah: (ayah: number) => string;
  voiceMicPermissionRequired: string;
  voiceDownloadFirstToast: string;
  voiceMistakeLabel: (cls: string) => string;
  voiceMistakesCount: (n: number) => string;
  voiceClearMistakes: string;
  voiceHighlightOpacityTitle: string;
  voiceVibrateToggleTitle: string;
  voiceVibrateToggleDesc: string;
  voiceAutoSurahTitle: string;
  voiceAutoSurahDesc: string;
  voiceVibrateStrengthTitle: string;
  voiceLegendTrack: string;
  voiceLegendSkip: string;
  voiceLegendWrong: string;
  directReciteBtn: string;
  directReciteListening: string;
  directReciteStarting: string;
  backupSectionTitle: string;
  backupSectionDesc: string;
  backupExportBtn: string;
  backupImportBtn: string;
  cloudSectionTitle: string;
  cloudSectionDesc: string;
  cloudSignInBtn: string;
  cloudSignOutBtn: string;
  cloudSyncNowBtn: string;
  cloudAutoSync: string;
  cloudAutoSyncOn: string;
  cloudAutoSyncOff: string;
  cloudPending: (n: number) => string;
  cloudAllSynced: string;
  sourceAndroid: string;
  sourceWeb: string;
  cloudSigningIn: string;
  cloudSyncing: string;
  cloudSyncedAt: (time: string) => string;
  cloudErrorOffline: string;
  cloudErrorGeneric: (code: string) => string;
  cloudSignedOutNote: string;
  settingsBack: string;
  settingsGroupAccount: string;
  settingsGroupDisplay: string;
  settingsGroupReading: string;
  settingsGroupVoice: string;
  settingsGroupData: string;
  settingsGroupAbout: string;
  historyTitle: string;
  historySubtitle: string;
  historyEmpty: string;
  historyEmptyHint: string;
  historyToday: string;
  historyYesterday: string;
  historyVerse: (n: number) => string;
  historyVerseRange: (from: number, to: number) => string;
  historyParts: (n: number) => string;
  historyClearAll: string;
  historyDelete: string;
  historyClearConfirm: string;
  historyClearYes: string;
  historyCancel: string;
  backupExportSuccessToast: string;
  backupExportErrorToast: string;
  backupImportSuccessToast: (count: number) => string;
  backupImportErrorToast: string;
  privacyPolicyTitle: string;
  privacyPolicyDesc: string;
  privacyPolicyOpenBtn: string;
  fullscreenEnterBtn: string;
  fullscreenExitBtn: string;
  fullscreenIosHint: string;
  offlineSectionTitle: string;
  offlineTitle: string;
  offlineDesc: string;
  offlineReady: string;
  offlineDownloadBtn: string;
  offlineDownloading: (pct: number, done: number, total: number) => string;
  offlineDeleteBtn: string;
  offlineInstallPwaBtn: string;
  offlineNoInternetError: string;
  offlineDownloadFailedError: string;
  formatNumber: (num: number) => string;
  surahName: (surah: SurahInfo) => string;
}

export const ArabicStrings: AppStrings = {
  isArabic: true,
  appTitle: "القرآن الكريم",
  subtitleTajweed: "مصحف التجويد الملون • القراءة المستمرة",
  subtitleNormal: "المصحف الشريف (لون موحد) • القراءة المستمرة",
  fridayKahfTitle: "يوم الجمعة • اقرأ سورة الكهف",
  fridayKahfSubtitle: "«نورٌ ما بين الجمعتين» • اضغط للقراءة الآن",
  readNowArrow: "قراءة ◀",
  continueReadingPrefix: (name) => `إكمال القراءة: سورة ${name}`,
  continueSubtext: (page, verse) => `صفحة ${toArabicDigits(page)} • آية ${toArabicDigits(verse)}`,
  continueArrow: "متابعة ◀",
  searchPlaceholder: "ابحث باسم السورة، رقم الصفحة، أو نص الآية (مثال: الكرسي، 2:255)...",
  surahsTabTitle: (count) => `سور القرآن (${toArabicDigits(count)})`,
  bookmarksTabTitle: (count) => `العلامات المرجعية (${toArabicDigits(count)})`,
  surahTitlePrefix: (name) => `سورة ${name}`,
  meccanLabel: "مكية",
  medinanLabel: "مدنية",
  versesAndPageMeta: (count) => `آياتها: ${toArabicDigits(count)}`,
  pageShort: (page) => `ص ${toArabicDigits(page)}`,
  matchingSurahsTitle: (count) => `السور المطابقة (${toArabicDigits(count)})`,
  matchingVersesTitle: (count, capped) => `الآيات المطابقة (${toArabicDigits(count)}${capped ? "+" : ""})`,
  noSearchResults: "لا توجد نتائج مطابقة للبحث",
  searchVerseHeader: (sid, name, vnum) => `${toArabicDigits(sid)}. سورة ${name} • آية ${toArabicDigits(vnum)}`,
  searchVerseMeta: (page, juz) => `الصفحة ${toArabicDigits(page)} • الجزء ${toArabicDigits(juz)}`,
  noBookmarksTitle: "لا توجد علامات مرجعية محفوظة حالياً",
  noBookmarksHint: "اضغط على رقم أي آية أو اضغط مطولاً على الآية أثناء القراءة لحفظها هنا.",
  bookmarkItemTitle: (name, verse) => `سورة ${name} • الآية ${toArabicDigits(verse)}`,
  removeLabel: "حذف",
  surahStartLabel: "بداية المصحف",
  surahEndLabel: "نهاية المصحف",
  prevSurahButton: (prevName) => `▶  السابقة: ${prevName}`,
  nextSurahButton: (nextName) => `التالية: ${nextName}  ◀`,
  surahsBackButton: "السور",
  readerTopSurahTitle: (id, name) => `${toArabicDigits(id)}. سورة ${name}`,
  readerTopSubinfo: (page, juz, verse) =>
    `صفحة ${toArabicDigits(page)} • جزء ${toArabicDigits(juz)} • آية ${toArabicDigits(verse)}`,
  autoScrollPause: "⏸ إيقاف",
  autoScrollStart: "▼ نزول تلقائي",
  speedLabel: (speed) => `السرعة ${speed}`,
  ayahModalTitle: (name, verse) => `سورة ${name} • آية ${toArabicDigits(verse)}`,
  removeBookmarkAction: "إزالة العلامة المرجعية ✕",
  saveBookmarkAction: "حفظ علامة مرجعية 🔖",
  quickJumpTitle: "الانتقال السريع للسورة والآية",
  quickJumpFilterPlaceholder: "تصفية السور بالاسم أو الرقم...",
  verseNumberLabel: (v) => `آية ${toArabicDigits(v)}`,
  openSurahStart: (name) => `فتح بداية سورة ${name}`,
  settingsTitle: "الإعدادات والمظهر",
  settingsSubtitle: "اللغة، المظهر، نمط المصحف والخط",
  languageSectionTitle: "لغة التطبيق",
  langSystem: "النظام (تلقائي)",
  langArabic: "العربية",
  langEnglish: "English",
  appearanceSectionTitle: "سمة التطبيق وألوان القراءة",
  mushafSectionTitle: "المصحف والقراءة",
  tajweedModeTitle: "مصحف التجويد الملون",
  tajweedModeDesc: "تلوين الحروف وفق نظام التجويد المعتمد في Quran.com (8 أحكام)",
  normalModeTitle: "المصحف العادي",
  normalModeDesc: "لون واحد موحد لكافة الحروف",
  tajweedGuideButton: "دليل ألوان أحكام التجويد",
  viewArrow: "عرض ◀",
  fontSizeTitle: "حجم خط الآيات (Aa)",
  fontSizeUnit: (pt) => `${toArabicDigits(pt)} نقطة`,
  autoScrollSpeedTitle: "سرعة النزول التلقائي",
  keepScreenOnTitle: "إبقاء الشاشة مضاءة دائماً",
  keepScreenOnDesc: "مفعل تلقائياً أثناء التلاوة",
  enabledBadge: "مفعل ✓",
  supportSectionTitle: "الدعم والمساهمة",
  buyMeACoffeeTitle: "ادعم المطور (Buy Me a Coffee)",
  buyMeACoffeeSubtitle: "buymeacoffee.com/ksa402",
  saveAndBackButton: "تم الحفظ والرجوع",
  tajweedGuideHeader: "دليل ألوان التجويد (Quran.com)",
  tajweedGuideSubheader: "الأحكام الثمانية المعتمدة في مصحف التجويد ومؤسسة القرآن (Quran.com)",
  closeGuideButton: "إغلاق الدليل",
  tajweedRules: [
    {
      title: "حرف لا يُنطق (وصل وإدغام)",
      subtitle: "رمادي • لا صوت له وصلاً",
      description: "همزة الوصل في درج الكلام، واللام الشمسية، والألفات الساقطة، والإدغام الكامل بغير غنة.",
      example: "مثل: وَٱلَّذِينَ، ءَامَنُواْ، يَكُن لَّهُۥ",
    },
    {
      title: "مدّ طبيعي (حركتان)",
      subtitle: "ذهبي نهاري / وردي فاتح ليلي",
      description: "المد الطبيعي الأصلي والألف الخنجرية ومد الصلة الصغرى بمقدار حركتين.",
      example: "مثل: مَٰلِكِ، ذَٰلِكَ، لَّهُۥ",
    },
    {
      title: "المد المنفصل والعارض (2 / 4 / 6 حركات)",
      subtitle: "برتقالي • مد جائز وعارض للسكون",
      description: "المد الجائز بمقدار 2 أو 4 أو 6 حركات كالمد العارض للسكون ومد اللين عند الوقف.",
      example: "مثل: نَسۡتَعِينُ، ٱلۡعَٰلَمِينَ، يُؤۡمِنُونَ",
    },
    {
      title: "المد المتصل والهمز (4 أو 5 حركات)",
      subtitle: "أحمر قرمزي / وردي داكن ليلي",
      description: "المد بسبب الهمز بمقدار 4 أو 5 حركات في رواية حفص من طريق الشاطبية.",
      example: "مثل: سَوَآءٌ، بِمَآ أُنزِلَ، أُوْلَٰٓئِكَ",
    },
    {
      title: "المد اللازم (6 حركات)",
      subtitle: "أحمر داكن • أطول المدود لزوماً",
      description: "المد اللازم الكلمي والحرفي، المثقل والمخفف.",
      example: "مثل: ٱلضَّآلِّينَ، حَآجَّ، الٓمٓ",
    },
    {
      title: "غنة / إخفاء (حركتان)",
      subtitle: "أخضر • غنن وإخفاء وإدغام بغنة وإقلاب",
      description: "النون والميم المشددتان، والإخفاء الحقيقي والشفوي، والإدغام بغنة، والإقلاب.",
      example: "مثل: إِنَّ، أُنزِلَ، مِنۢ بَعۡدِ",
    },
    {
      title: "قلقلة (ق - ط - ب - ج - د)",
      subtitle: "سماوي • اهتزاز حروف قطب جد عند السكون",
      description: "قلقلة صغرى في وسط الكلمة، وقلقلة كبرى عند الوقف.",
      example: "مثل: أَحَدٌ، يَلِدۡ، قَبۡلِكَ، ٱلۡفَلَقِ",
    },
    {
      title: "تفخيم الصوت",
      subtitle: "أزرق نيلي • استعلاء وتفخيم",
      description: "حروف الاستعلاء السبعة (خُصَّ ضَغْطٍ قِظْ)، والراء المفخمة، ولام لفظ الجلالة المفخمة.",
      example: "مثل: غَيۡرِ، ٱلصِّرَٰطَ، قُلۡ، رَبِّ",
    },
  ],
  bookmarkAddedToast: "تم حفظ الآية الكريمة في العلامات المرجعية",
  bookmarkRemovedToast: "تمت إزالة العلامة المرجعية",
  themeTitle: (theme) => APP_THEMES.find((t) => t.id === theme)?.titleArabic ?? theme,
  themeDesc: (theme) => APP_THEMES.find((t) => t.id === theme)?.descriptionArabic ?? "",
  voiceSectionTitle: "متابعة التلاوة بالصوت (ذكاء اصطناعي محلي)",
  voiceFollowTitle: "التمرير بالصوت بدلاً من النزول التلقائي",
  voiceFollowDesc: "ينزل المصحف تلقائياً مع قراءتك كلمة بكلمة بناءً على صوتك فقط",
  voiceMistakesTitle: "تنبيهات أخطاء القراءة والتجاوز",
  voiceMistakesDesc: "إظهار تنبيه عند الخطأ في كلمة أو تجاوز كلمة أو آية",
  voiceModelTitle: "نموذج تتبع القراءة بدون اتصال (Tilawa v2 • 65 MB)",
  voiceModelOfflineDesc: "يُحمَّل لمرة واحدة فقط، وبعدها يعمل محلياً بالكامل لتتبع قراءتك وتمرير المصحف بدون إنترنت.",
  voiceModelReady: "محمّل وجاهز — يعمل محلياً بالكامل بدون اتصال بالإنترنت ✓",
  voiceModelRequiredHint: "قم بتحميل النموذج المحلي أولاً لتفعيل التتبع بالصوت تلقائياً",
  voiceNoInternetError: "لا يوجد اتصال بالإنترنت. يرجى الاتصال بالإنترنت لتحميل النموذج لمرة واحدة فقط.",
  voiceDownloadFailedError: "تعذّر تحميل النموذج. يرجى المحاولة مرة أخرى.",
  voiceModelDownloadBtn: "تحميل النموذج المحلي (65 MB)",
  voiceModelDownloading: (pct) => `جاري التحميل... ${toArabicDigits(pct)}%`,
  voiceModelCancelBtn: "إلغاء",
  voiceModelDeleteBtn: "حذف",
  voiceStartBtn: "🎙 متابعة بالصوت",
  voiceStopBtn: "⏹ إيقاف المتابعة",
  voiceInitializing: "جاري تشغيل النموذج المحلي...",
  voiceListening: "يستمع لتلاوتك...",
  voiceTrackingAyah: (ayah) => `متابعة الآية ${toArabicDigits(ayah)}`,
  voiceMicPermissionRequired: "يلزم السماح باستخدام الميكروفون لمتابعة التلاوة بالصوت",
  voiceDownloadFirstToast: "جاري تحميل النموذج المحلي (65 MB) لأول مرة...",
  voiceMistakeLabel: (cls) => {
    switch (cls) {
      case "wrong_word": return "كلمة خاطئة";
      case "omitted_word": return "كلمة متجاوزة";
      case "added_word": return "كلمة زائدة";
      case "skipped_passage": return "تجاوز آيات";
      default: return "تنبيه قراءة";
    }
  },
  voiceMistakesCount: (n) => `تنبيهات: ${toArabicDigits(n)}`,
  voiceClearMistakes: "مسح",
  voiceHighlightOpacityTitle: "شفافية التظليل (المتتبع والأخطاء)",
  voiceVibrateToggleTitle: "اهتزاز عند الخطأ أو التجاوز",
  voiceAutoSurahTitle: "الانتقال التلقائي للسورة التالية",
  voiceAutoSurahDesc: "عند قراءة آخر كلمة أو كلمتين من آخر آية في السورة بالمايك، ينتقل التطبيق تلقائياً إلى السورة التالية",
  voiceVibrateToggleDesc: "يهتز الجهاز تلقائياً عند نطق كلمة خطأ أو تجاوز كلمة أو آية",
  voiceVibrateStrengthTitle: "قوة الاهتزاز",
  voiceLegendTrack: "موضع القراءة",
  voiceLegendSkip: "تجاوز",
  voiceLegendWrong: "خطأ",
  directReciteBtn: "🎙 قراءة مباشرة",
  directReciteListening: "⏹ يستمع...",
  directReciteStarting: "جاري التشغيل...",
  backupSectionTitle: "سجل القراءة والنسخ الاحتياطي (XML)",
  backupSectionDesc: "حمّل موضع آخر قراءة وجميع العلامات المرجعية كملف XML بتاريخ ووقت الحفظ، أو استعدها في أي وقت.",
  backupExportBtn: "تحميل السجل (XML)",
  backupImportBtn: "استعادة من XML",
  cloudSectionTitle: "الحساب والمزامنة السحابية",
  cloudSectionDesc: "سجّل الدخول بحساب جوجل لمزامنة موضع آخر قراءة والعلامات المرجعية وسجل القراءة تلقائيًا بين الجوال والويب. تُحفظ نسخة XML خاصة بك فقط، ولا يراها أحد غيرك.",
  cloudSignInBtn: "تسجيل الدخول بحساب جوجل",
  cloudSignOutBtn: "تسجيل الخروج",
  cloudSyncNowBtn: "مزامنة الآن",
  cloudAutoSync: "المزامنة التلقائية",
  cloudAutoSyncOn: "تُرسل التغييرات وتُستلم تلقائيًا عند توفر الإنترنت.",
  cloudAutoSyncOff: "المزامنة يدوية فقط: اضغط «مزامنة الآن» عند الانتهاء من القراءة.",
  cloudPending: (n) => `تغييرات بانتظار المزامنة: ${toArabicDigits(n)}`,
  cloudAllSynced: "كل شيء متزامن",
  sourceAndroid: "أندرويد",
  sourceWeb: "ويب",
  cloudSigningIn: "جارٍ تسجيل الدخول...",
  cloudSyncing: "جارٍ المزامنة...",
  cloudSyncedAt: (time) => `تمت المزامنة ${time}`,
  cloudErrorOffline: "لا يوجد اتصال بالإنترنت. ستُعاد المزامنة تلقائيًا عند عودته.",
  cloudErrorGeneric: (code) => `تعذّرت المزامنة (${code})`,
  cloudSignedOutNote: "بياناتك تبقى على هذا الجهاز حتى بعد تسجيل الخروج.",
  settingsBack: "رجوع",
  settingsGroupAccount: "الحساب",
  settingsGroupDisplay: "المظهر واللغة",
  settingsGroupReading: "القراءة",
  settingsGroupVoice: "التلاوة الصوتية",
  settingsGroupData: "البيانات والاستخدام دون إنترنت",
  settingsGroupAbout: "حول التطبيق",
  historyTitle: "سجل القراءة",
  historySubtitle: "ما قرأته وتواريخه، يُسجَّل تلقائيًا",
  historyEmpty: "لا توجد قراءات مسجّلة بعد",
  historyEmptyHint: "ابدأ القراءة وسيُسجَّل هنا تلقائيًا نطاق الآيات التي قرأتها وتاريخ ووقت كل جلسة، دون أي تدخل منك.",
  historyToday: "اليوم",
  historyYesterday: "أمس",
  historyVerse: (n) => `الآية ${toArabicDigits(n)}`,
  historyVerseRange: (a, b) => `الآيات ${toArabicDigits(a)} – ${toArabicDigits(b)}`,
  historyParts: (n) => (n === 2 ? "جلستا قراءة" : n >= 3 && n <= 10 ? `${toArabicDigits(n)} جلسات قراءة` : `${toArabicDigits(n)} جلسة قراءة`),
  historyClearAll: "مسح الكل",
  historyDelete: "حذف هذه القراءة",
  historyClearConfirm: "مسح كل سجل القراءة نهائيًا (على كل أجهزتك)؟",
  historyClearYes: "مسح",
  historyCancel: "إلغاء",
  backupExportSuccessToast: "تم حفظ سجل القراءة والعلامات المرجعية كملف XML بنجاح",
  backupExportErrorToast: "تعذّر حفظ ملف XML",
  backupImportSuccessToast: (count) => `تمت استعادة سجل القراءة (${toArabicDigits(count)} علامة مرجعية)`,
  backupImportErrorToast: "تعذّرت قراءة ملف XML أو أن الملف غير صالح",
  privacyPolicyTitle: "الخصوصية والسياسات",
  privacyPolicyDesc: "صوتك لا يغادر جهازك أبدًا، ولا إعلانات ولا تتبع. المزامنة السحابية اختيارية: تحفظ فقط آخر قراءة والعلامات المرجعية وسجل القراءة في حسابك.",
  privacyPolicyOpenBtn: "عرض سياسة الخصوصية",
  fullscreenEnterBtn: "⛶ ملء الشاشة",
  fullscreenExitBtn: "⛶ إنهاء ملء الشاشة",
  fullscreenIosHint: "سفاري على الآيفون يمنع ملء الشاشة بالزر — اضغط المشاركة ثم «إضافة إلى الشاشة الرئيسية» للعرض بملء الشاشة",
  offlineSectionTitle: "العمل بدون إنترنت (تطبيق ويب متكامل)",
  offlineTitle: "تنزيل المصحف الكامل على جهازك (604 صفحة)",
  offlineDesc: "يحفظ كامل الموقع وجميع خطوط المصحف الـ 604 والبيانات محلياً، لتتمكن من فتح الموقع والقراءة بدون إنترنت تماماً.",
  offlineReady: "المصحف الكامل محفوظ وجاهز — يعمل الموقع بالكامل بدون إنترنت ✓",
  offlineDownloadBtn: "📥 تنزيل المصحف للعمل بدون إنترنت",
  offlineDownloading: (pct, done, total) =>
    `جاري حفظ المصحف... ${toArabicDigits(pct)}% (${toArabicDigits(done)}/${toArabicDigits(total)})`,
  offlineDeleteBtn: "حذف النسخة المحفوظة",
  offlineInstallPwaBtn: "📲 تثبيت على الشاشة الرئيسية",
  offlineNoInternetError: "لا يوجد اتصال بالإنترنت. يرجى الاتصال لتنزيل المصحف مرة واحدة فقط.",
  offlineDownloadFailedError: "تعذّر إكمال التنزيل. يمكنك الضغط مجدداً لاستكمال ما تبقى.",
  formatNumber: (num) => toArabicDigits(num),
  surahName: (surah) => surah.nameArabic,
};

export const EnglishStrings: AppStrings = {
  isArabic: false,
  appTitle: "The Noble Quran",
  subtitleTajweed: "Color-Coded Tajweed • Continuous Reading",
  subtitleNormal: "Standard Mushaf (Monochrome) • Continuous Reading",
  fridayKahfTitle: "Friday • Read Surah Al-Kahf",
  fridayKahfSubtitle: "«A light between the two Fridays» • Tap to read now",
  readNowArrow: "Read ▶",
  continueReadingPrefix: (name) => `Continue Reading: ${name}`,
  continueSubtext: (page, verse) => `Page ${page} • Ayah ${verse}`,
  continueArrow: "Resume ▶",
  searchPlaceholder: "Search by Surah name, page number, or Ayah text (e.g. 2:255)...",
  surahsTabTitle: (count) => `Surahs (${count})`,
  bookmarksTabTitle: (count) => `Bookmarks (${count})`,
  surahTitlePrefix: (name) => name,
  meccanLabel: "Meccan",
  medinanLabel: "Medinan",
  versesAndPageMeta: (count) => `${count} Ayahs`,
  pageShort: (page) => `p. ${page}`,
  matchingSurahsTitle: (count) => `Matching Surahs (${count})`,
  matchingVersesTitle: (count, capped) => `Matching Ayahs (${count}${capped ? "+" : ""})`,
  noSearchResults: "No matching results found",
  searchVerseHeader: (sid, name, vnum) => `${sid}. ${name} • Ayah ${vnum}`,
  searchVerseMeta: (page, juz) => `Page ${page} • Juz ${juz}`,
  noBookmarksTitle: "No saved bookmarks yet",
  noBookmarksHint: "Tap any Ayah number or long-press an Ayah while reading to save it here.",
  bookmarkItemTitle: (name, verse) => `${name} • Ayah ${verse}`,
  removeLabel: "Remove",
  surahStartLabel: "Start of Mushaf",
  surahEndLabel: "End of Mushaf",
  prevSurahButton: (prevName) => `◀  Prev: ${prevName}`,
  nextSurahButton: (nextName) => `Next: ${nextName}  ▶`,
  surahsBackButton: "Surahs",
  readerTopSurahTitle: (id, name) => `${id}. ${name}`,
  readerTopSubinfo: (page, juz, verse) => `Page ${page} • Juz ${juz} • Ayah ${verse}`,
  autoScrollPause: "⏸ Pause",
  autoScrollStart: "▼ Auto-Scroll",
  speedLabel: (speed) => `Speed ${speed}`,
  ayahModalTitle: (name, verse) => `${name} • Ayah ${verse}`,
  removeBookmarkAction: "Remove Bookmark ✕",
  saveBookmarkAction: "Save Bookmark 🔖",
  quickJumpTitle: "Quick Jump to Surah & Ayah",
  quickJumpFilterPlaceholder: "Filter Surahs by name or number...",
  verseNumberLabel: (v) => `Ayah ${v}`,
  openSurahStart: (name) => `Open start of ${name}`,
  settingsTitle: "Settings & Appearance",
  settingsSubtitle: "Language, Theme, Mushaf style & Font",
  languageSectionTitle: "App Language",
  langSystem: "System",
  langArabic: "العربية",
  langEnglish: "English",
  appearanceSectionTitle: "Theme & Reading Colors",
  mushafSectionTitle: "Mushaf & Reading",
  tajweedModeTitle: "Color-Coded Tajweed",
  tajweedModeDesc: "Color letters using Quran.com's official 8 Tajweed rules",
  normalModeTitle: "Standard Mushaf",
  normalModeDesc: "Uniform single color for all text",
  tajweedGuideButton: "Tajweed Color Guide",
  viewArrow: "View ▶",
  fontSizeTitle: "Ayah Font Size (Aa)",
  fontSizeUnit: (pt) => `${pt} pt`,
  autoScrollSpeedTitle: "Auto-Scroll Speed",
  keepScreenOnTitle: "Keep Screen Always On",
  keepScreenOnDesc: "Enabled automatically while reading",
  enabledBadge: "Active ✓",
  supportSectionTitle: "Support",
  buyMeACoffeeTitle: "Support Developer (Buy Me a Coffee)",
  buyMeACoffeeSubtitle: "buymeacoffee.com/ksa402",
  saveAndBackButton: "Save & Close",
  tajweedGuideHeader: "Tajweed Color Guide (Quran.com)",
  tajweedGuideSubheader: "Official 8-rule QCF V4 Tajweed system by Quran Foundation (Quran.com)",
  closeGuideButton: "Close Guide",
  tajweedRules: [
    {
      title: "Silent letter",
      subtitle: "Grey • Unpronounced in flow",
      description: "Hamzat al-wasl in connected flow, Lam shamsiyyah, silent letters, and complete Idgham without ghunnah.",
      example: "e.g.: وَٱلَّذِينَ، ءَامَنُواْ، يَكُن لَّهُۥ",
    },
    {
      title: "Normal madd (2)",
      subtitle: "Golden Ochre (Light) / Soft Pink (Dark)",
      description: "Natural two-count elongation (Madd Tabi'i, dagger alif, and minor Silah).",
      example: "e.g.: مَٰلِكِ، ذَٰلِكَ، لَّهُۥ",
    },
    {
      title: "Separated madd (2/4/6)",
      subtitle: "Orange • Permissible 2, 4, or 6 counts",
      description: "Permissible elongation such as Madd 'Arid Lissukun and Madd Lin when stopping.",
      example: "e.g.: نَسۡتَعِينُ، ٱلۡعَٰلَمِينَ، يُؤۡمِنُونَ",
    },
    {
      title: "Connected madd (4/5)",
      subtitle: "Crimson Red (Light) / Rose (Dark)",
      description: "4–5 count elongation before Hamzah in Hafs 'an 'Asim (Muttasil, Munfasil, Major Silah).",
      example: "e.g.: سَوَآءٌ، بِمَآ أُنزِلَ، أُوْلَٰٓئِكَ",
    },
    {
      title: "Necessary madd (6)",
      subtitle: "Deep Red • Mandatory 6 counts",
      description: "Necessary word & opening-letter elongation before permanent sukoon or shaddah.",
      example: "e.g.: ٱلضَّآلِّينَ، حَآجَّ، الٓمٓ",
    },
    {
      title: "Ghunna/ikhfa'",
      subtitle: "Green • 2-count nasalization",
      description: "Noon/Meem Mushaddadah, Ikhfa', Ikhfa' Shafawi, Idgham with Ghunnah, and Iqlab.",
      example: "e.g.: إِنَّ، أُنزِلَ، مِنۢ بَعۡدِ",
    },
    {
      title: "Qalqala (echo)",
      subtitle: "Sky Cyan • Echoing bounce on ق ط ب ج د",
      description: "Minor Qalqalah mid-word and major Qalqalah when stopping on sukoon.",
      example: "e.g.: أَحَدٌ، يَلِدۡ، قَبۡلِكَ، ٱلۡفَلَقِ",
    },
    {
      title: "Tafkhim (heavy)",
      subtitle: "Indigo Blue • Heavy articulation",
      description: "Elevated Isti'la letters (خص ضغط قظ), heavy Ra', and heavy Lam in Allah's name.",
      example: "e.g.: غَيۡرِ، ٱلصِّرَٰطَ، قُلۡ، رَبِّ",
    },
  ],
  bookmarkAddedToast: "Ayah saved to bookmarks",
  bookmarkRemovedToast: "Bookmark removed",
  themeTitle: (theme) => APP_THEMES.find((t) => t.id === theme)?.titleEnglish ?? theme,
  themeDesc: (theme) => APP_THEMES.find((t) => t.id === theme)?.descriptionEnglish ?? "",
  voiceSectionTitle: "AI Voice Recitation Tracking (Offline)",
  voiceFollowTitle: "Voice-Driven Scrolling",
  voiceFollowDesc: "Scrolls automatically with your voice word-by-word instead of fixed speed",
  voiceMistakesTitle: "Highlight Reading Mistakes",
  voiceMistakesDesc: "Alert on wrong, skipped, or extra words while reciting",
  voiceModelTitle: "Offline Recitation Tracking Model (Tilawa v2 • 65 MB)",
  voiceModelOfflineDesc: "Downloaded once, then runs 100% offline on your device to follow your voice without internet.",
  voiceModelReady: "Downloaded & ready — works 100% offline ✓",
  voiceModelRequiredHint: "Download the offline model first to enable voice tracking",
  voiceNoInternetError: "No internet connection. Please connect once to download the offline model.",
  voiceDownloadFailedError: "Download failed. Please check your connection and try again.",
  voiceModelDownloadBtn: "Download Offline Model (65 MB)",
  voiceModelDownloading: (pct) => `Downloading... ${pct}%`,
  voiceModelCancelBtn: "Cancel",
  voiceModelDeleteBtn: "Delete",
  voiceStartBtn: "🎙 Voice Follow",
  voiceStopBtn: "⏹ Stop Voice",
  voiceInitializing: "Loading local AI model...",
  voiceListening: "Listening to recitation...",
  voiceTrackingAyah: (ayah) => `Following Ayah ${ayah}`,
  voiceMicPermissionRequired: "Microphone permission is required for voice tracking",
  voiceDownloadFirstToast: "Downloading local AI model (65 MB) for first use...",
  voiceMistakeLabel: (cls) => {
    switch (cls) {
      case "wrong_word": return "Wrong word";
      case "omitted_word": return "Skipped word";
      case "added_word": return "Extra word";
      case "skipped_passage": return "Skipped passage";
      default: return "Recitation alert";
    }
  },
  voiceMistakesCount: (n) => `Alerts: ${n}`,
  voiceClearMistakes: "Clear",
  voiceHighlightOpacityTitle: "Highlight Opacity (Tracker & Alerts)",
  voiceVibrateToggleTitle: "Vibrate on Mistake or Skip",
  voiceAutoSurahTitle: "Auto-advance to the next surah",
  voiceAutoSurahDesc: "When you recite the last word or two of the last ayah of a surah by voice, the app moves to the next surah",
  voiceVibrateToggleDesc: "Gently vibrate when a word is mispronounced or skipped",
  voiceVibrateStrengthTitle: "Vibration Strength",
  voiceLegendTrack: "Reading",
  voiceLegendSkip: "Skipped",
  voiceLegendWrong: "Mistake",
  directReciteBtn: "🎙 Recite",
  directReciteListening: "⏹ Listening...",
  directReciteStarting: "Starting...",
  backupSectionTitle: "Reading History Backup (XML)",
  backupSectionDesc: "Export your last reading position and all bookmarks as a timestamped XML file, or restore a saved backup.",
  backupExportBtn: "Export XML",
  backupImportBtn: "Restore XML",
  cloudSectionTitle: "Account & Cloud Sync",
  cloudSectionDesc: "Sign in with Google to keep your last reading position, bookmarks and reading history in sync between your phone and the web. Your XML backup is stored privately; only you can read it.",
  cloudSignInBtn: "Sign in with Google",
  cloudSignOutBtn: "Sign out",
  cloudSyncNowBtn: "Sync now",
  cloudAutoSync: "Automatic sync",
  cloudAutoSyncOn: "Changes are sent and received automatically when online.",
  cloudAutoSyncOff: "Manual sync only: tap \"Sync now\" when you finish reading.",
  cloudPending: (n) => `Changes waiting to sync: ${n}`,
  cloudAllSynced: "Everything is synced",
  sourceAndroid: "Android",
  sourceWeb: "Web",
  cloudSigningIn: "Signing in...",
  cloudSyncing: "Syncing...",
  cloudSyncedAt: (time) => `Synced ${time}`,
  cloudErrorOffline: "You are offline. Sync will resume automatically when you reconnect.",
  cloudErrorGeneric: (code) => `Sync failed (${code})`,
  cloudSignedOutNote: "Your data stays on this device after you sign out.",
  settingsBack: "Back",
  settingsGroupAccount: "Account",
  settingsGroupDisplay: "Appearance & language",
  settingsGroupReading: "Reading",
  settingsGroupVoice: "Voice recitation",
  settingsGroupData: "Data & offline use",
  settingsGroupAbout: "About",
  historyTitle: "Reading History",
  historySubtitle: "What you read and when, recorded automatically",
  historyEmpty: "No reading recorded yet",
  historyEmptyHint: "Start reading and each session, with its verse range and exact date and time, is recorded here automatically.",
  historyToday: "Today",
  historyYesterday: "Yesterday",
  historyVerse: (n) => `Ayah ${n}`,
  historyVerseRange: (a, b) => `Ayahs ${a} – ${b}`,
  historyParts: (n) => `${n} reading sessions`,
  historyClearAll: "Clear all",
  historyDelete: "Delete this entry",
  historyClearConfirm: "Permanently clear the whole reading history (on all your devices)?",
  historyClearYes: "Clear",
  historyCancel: "Cancel",
  backupExportSuccessToast: "Reading history & bookmarks saved as XML",
  backupExportErrorToast: "Failed to save XML backup",
  backupImportSuccessToast: (count) => `Reading history restored (${count} bookmarks)`,
  backupImportErrorToast: "Invalid or unreadable XML backup file",
  privacyPolicyTitle: "Privacy & Policies",
  privacyPolicyDesc: "Your voice never leaves your device; no ads, no tracking. Cloud sync is optional and stores only your last reading position, bookmarks and reading history in your account.",
  privacyPolicyOpenBtn: "View Privacy Policy",
  fullscreenEnterBtn: "⛶ Fullscreen",
  fullscreenExitBtn: "⛶ Exit Fullscreen",
  fullscreenIosHint: "iPhone Safari blocks fullscreen — tap Share → 'Add to Home Screen' for true fullscreen",
  offlineSectionTitle: "Offline Access (Full Web App)",
  offlineTitle: "Download Full Mushaf to Device (604 Pages)",
  offlineDesc: "Saves the entire site, all 604 Madinah Mushaf fonts, and data locally so the whole site works 100% offline.",
  offlineReady: "Full Mushaf saved & ready — entire site works 100% offline ✓",
  offlineDownloadBtn: "📥 Download Mushaf for Offline Use",
  offlineDownloading: (pct, done, total) => `Saving Mushaf... ${pct}% (${done}/${total})`,
  offlineDeleteBtn: "Delete Offline Copy",
  offlineInstallPwaBtn: "📲 Install to Home Screen",
  offlineNoInternetError: "No internet connection. Connect once to save the Mushaf offline.",
  offlineDownloadFailedError: "Download interrupted. Tap again to resume remaining files.",
  formatNumber: (num) => String(num),
  surahName: (surah) => ENGLISH_SURAH_NAMES[surah.id - 1] ?? surah.nameArabic,
};

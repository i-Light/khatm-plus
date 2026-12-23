import type { AppThemeId } from "./themes";
import { APP_THEMES } from "./themes";
import type { SurahInfo } from "./quranRepository";
import { getTilawaMistakeShortLabel } from "../engine/tilawaMistakeGuide";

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

export interface CentralizedUiCopy {
  brandTitle: string;
  homeNavLabel: string;
  khatmTrackLabel: string;
  trackTilawa: string;
  trackTadabbur: string;
  sectionsLabel: string;
  tabWird: string;
  tabMushaf: string;
  tabPlan: string;
  quickJumpNav: string;
  videoClipsNav: string;
  themeButton: string;
  settingsButton: string;
  backHome: string;
  mushafView: string;
  tadabburView: string;
  tafsirTab: string;
  reciterTab: string;
  speedTab: string;
  displayTab: string;
  niyyahTab: string;
  onboardingTitle: string;
  onboardingSubtitle: string;
  onboardingStep1Title: string;
  onboardingStep1Sub: string;
  onboardingStep2Title: string;
  onboardingStep2Sub: string;
  onboardingStep3Title: string;
  onboardingStep3Sub: string;
  onboardingStep4Title: string;
  onboardingStep4Sub: string;
  onboardingStartBtn: string;
  fontSmall: string;
  fontMedium: string;
  fontLarge: string;
  fontXLarge: string;
  reminderPromptTitle: string;
  reminderPromptBody: string;
  reminderEnableBtn: string;
  reminderLaterBtn: string;
  savingMushafOffline: (pct: number) => string;
  savingWordAudioOffline: (pct: number) => string;
}

export interface AppStrings {
  isArabic: boolean;
  ui: CentralizedUiCopy;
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
  voiceJumpConfirmPrompt: (surahName: string, ayah: number) => string;
  voiceJumpConfirmSubtitle: string;
  voiceJumpConfirmAction: string;
  voiceJumpStayAction: string;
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
  ui: {
    brandTitle: "القرآن والورد",
    homeNavLabel: "التنقل الرئيسي",
    khatmTrackLabel: "الختمة الحالية",
    trackTilawa: "ختمة التلاوة",
    trackTadabbur: "ختمة التدبر",
    sectionsLabel: "الأقسام",
    tabWird: "ورد اليوم",
    tabMushaf: "المصحف",
    tabPlan: "خطة الختمة",
    quickJumpNav: "انتقال سريع",
    videoClipsNav: "مقاطع التلاوة",
    themeButton: "المظهر",
    settingsButton: "الإعدادات",
    backHome: "الرئيسية",
    mushafView: "المصحف",
    tadabburView: "التدبر",
    tafsirTab: "التفسير",
    reciterTab: "القارئ",
    speedTab: "التمرير",
    displayTab: "العرض",
    niyyahTab: "النية",
    onboardingTitle: "إعداد المصحف والورد",
    onboardingSubtitle: "اختر اللغة وحجم الخط المناسب للقراءة",
    onboardingStep1Title: "اللغة وحجم الخط",
    onboardingStep1Sub: "لغة الواجهة وحجم خط الآيات",
    onboardingStep2Title: "المظهر والمواقيت",
    onboardingStep2Sub: "لون الصفحة ومواقيت الصلاة لمدينتك",
    onboardingStep3Title: "مقدار الورد اليومي",
    onboardingStep3Sub: "توزيع الصفحات على الصلوات الخمس",
    onboardingStep4Title: "القراءة دون اتصال",
    onboardingStep4Sub: "حفظ المصحف والتفاسير على جهازك",
    onboardingStartBtn: "البدء بالقراءة",
    fontSmall: "صغير",
    fontMedium: "متوسط",
    fontLarge: "كبير",
    fontXLarge: "كبير جداً",
    reminderPromptTitle: "تفعيل تذكير الورد بعد الصلاة",
    reminderPromptBody: "تذكير هادئ بموعد وردك بعد كل صلاة حسب مواقيت مدينتك",
    reminderEnableBtn: "تفعيل التذكير",
    reminderLaterBtn: "لاحقاً",
    savingMushafOffline: (pct) => `حفظ المصحف دون اتصال ${toArabicDigits(pct)}%`,
    savingWordAudioOffline: (pct) => `حفظ صوت الكلمات ${toArabicDigits(pct)}%`,
  },
  appTitle: "القرآن الكريم",
  subtitleTajweed: "مصحف التجويد الملون",
  subtitleNormal: "المصحف الشريف",
  fridayKahfTitle: "سورة الكهف يوم الجمعة",
  fridayKahfSubtitle: "«نورٌ ما بين الجمعتين»",
  readNowArrow: "قراءة",
  continueReadingPrefix: (name) => `متابعة القراءة: سورة ${name}`,
  continueSubtext: (page, verse) => `صفحة ${toArabicDigits(page)} • آية ${toArabicDigits(verse)}`,
  continueArrow: "متابعة",
  searchPlaceholder: "بحث في السور والآيات",
  surahsTabTitle: (count) => `السور (${toArabicDigits(count)})`,
  bookmarksTabTitle: (count) => `العلامات (${toArabicDigits(count)})`,
  surahTitlePrefix: (name) => `سورة ${name}`,
  meccanLabel: "مكية",
  medinanLabel: "مدنية",
  versesAndPageMeta: (count) => `${toArabicDigits(count)} آية`,
  pageShort: (page) => `ص ${toArabicDigits(page)}`,
  matchingSurahsTitle: (count) => `السور (${toArabicDigits(count)})`,
  matchingVersesTitle: (count, capped) => `الآيات (${toArabicDigits(count)}${capped ? "+" : ""})`,
  noSearchResults: "لا توجد نتائج مطابقة",
  searchVerseHeader: (sid, name, vnum) => `${toArabicDigits(sid)}. سورة ${name} • آية ${toArabicDigits(vnum)}`,
  searchVerseMeta: (page, juz) => `صفحة ${toArabicDigits(page)} • الجزء ${toArabicDigits(juz)}`,
  noBookmarksTitle: "لا توجد علامات محفوظة",
  noBookmarksHint: "اضغط على رقم الآية أثناء القراءة لحفظها هنا",
  bookmarkItemTitle: (name, verse) => `سورة ${name} • آية ${toArabicDigits(verse)}`,
  removeLabel: "حذف",
  surahStartLabel: "أول المصحف",
  surahEndLabel: "آخر المصحف",
  prevSurahButton: (prevName) => `السابقة: ${prevName}`,
  nextSurahButton: (nextName) => `التالية: ${nextName}`,
  surahsBackButton: "السور",
  readerTopSurahTitle: (id, name) => `${toArabicDigits(id)}. سورة ${name}`,
  readerTopSubinfo: (page, juz, verse) =>
    `صفحة ${toArabicDigits(page)} • جزء ${toArabicDigits(juz)} • آية ${toArabicDigits(verse)}`,
  autoScrollPause: "إيقاف",
  autoScrollStart: "تمرير تلقائي",
  speedLabel: (speed) => `السرعة ${speed}`,
  ayahModalTitle: (name, verse) => `سورة ${name} • آية ${toArabicDigits(verse)}`,
  removeBookmarkAction: "إزالة العلامة",
  saveBookmarkAction: "حفظ علامة",
  quickJumpTitle: "الانتقال إلى سورة أو آية",
  quickJumpFilterPlaceholder: "بحث باسم السورة أو رقمها",
  verseNumberLabel: (v) => `آية ${toArabicDigits(v)}`,
  openSurahStart: (name) => `فتح سورة ${name}`,
  settingsTitle: "الإعدادات",
  settingsSubtitle: "المظهر، الخط، الورد، والمتابعة الصوتية",
  languageSectionTitle: "اللغة",
  langSystem: "تلقائي",
  langArabic: "العربية",
  langEnglish: "English",
  appearanceSectionTitle: "المظهر",
  mushafSectionTitle: "المصحف والقراءة",
  tajweedModeTitle: "تلوين أحكام التجويد",
  tajweedModeDesc: "تلوين الحروف وفق أحكام التجويد الثمانية المعتمدة",
  normalModeTitle: "لون موحد",
  normalModeDesc: "عرض نص المصحف بلون واحد دون تلوين التجويد",
  tajweedGuideButton: "دليل ألوان التجويد",
  viewArrow: "عرض",
  fontSizeTitle: "حجم خط المصحف",
  fontSizeUnit: (pt) => `${toArabicDigits(pt)} نقطة`,
  autoScrollSpeedTitle: "سرعة التمرير التلقائي",
  keepScreenOnTitle: "إبقاء الشاشة مضاءة",
  keepScreenOnDesc: "يمنع انطفاء الشاشة أثناء القراءة",
  enabledBadge: "مفعل",
  supportSectionTitle: "المساهمة",
  buyMeACoffeeTitle: "دعم تطوير التطبيق",
  buyMeACoffeeSubtitle: "buymeacoffee.com/ksa402",
  saveAndBackButton: "حفظ ورجوع",
  tajweedGuideHeader: "دليل ألوان التجويد",
  tajweedGuideSubheader: "الأحكام الثمانية المعتمدة في مصحف التجويد",
  closeGuideButton: "إغلاق",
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
      subtitle: "سماوي • قلقلة حروف قطب جد عند السكون",
      description: "قلقلة صغرى في وسط الكلمة، وقلقلة كبرى عند الوقف.",
      example: "مثل: أَحَدٌ، يَلِدۡ، قَبۡلِكَ، ٱلۡفَلَقِ",
    },
    {
      title: "تفخيم",
      subtitle: "أزرق نيلي • استعلاء وتفخيم",
      description: "حروف الاستعلاء السبعة (خُصَّ ضَغْطٍ قِظْ)، والراء المفخمة، ولام لفظ الجلالة المفخمة.",
      example: "مثل: غَيۡرِ، ٱلصِّرَٰطَ، قُلۡ، رَبِّ",
    },
  ],
  bookmarkAddedToast: "تم حفظ العلامة",
  bookmarkRemovedToast: "تمت إزالة العلامة",
  themeTitle: (theme) => APP_THEMES.find((t) => t.id === theme)?.titleArabic ?? theme,
  themeDesc: (theme) => APP_THEMES.find((t) => t.id === theme)?.descriptionArabic ?? "",
  voiceSectionTitle: "المتابعة الصوتية والتجويد",
  voiceFollowTitle: "التمرير الصوتي مع التلاوة",
  voiceFollowDesc: "يتحرك المصحف تلقائياً مع قراءتك كلمة بكلمة",
  voiceMistakesTitle: "التنبيه على أخطاء الحفظ والتجويد",
  voiceMistakesDesc: "ينبه على خطأ الكلمة أو التشكيل أو المدود والغنة والقلقلة",
  voiceModelTitle: "ملف المتابعة الصوتية دون اتصال",
  voiceModelOfflineDesc: "يُحفظ مرة واحدة على جهازك لتعمل المتابعة الصوتية دون إنترنت",
  voiceModelReady: "محفوظ وجاهز للعمل دون اتصال",
  voiceModelRequiredHint: "نزّل ملف المتابعة الصوتية أولاً لتفعيل الميزة",
  voiceNoInternetError: "يلزم الاتصال بالإنترنت لتنزيل الملف أول مرة",
  voiceDownloadFailedError: "تعذّر التنزيل، أعد المحاولة",
  voiceModelDownloadBtn: "تنزيل ملف المتابعة الصوتية (70 ميجا)",
  voiceModelDownloading: (pct) => `جارٍ التنزيل ${toArabicDigits(pct)}%`,
  voiceModelCancelBtn: "إلغاء",
  voiceModelDeleteBtn: "حذف",
  voiceStartBtn: "متابعة بالصوت",
  voiceStopBtn: "إيقاف المتابعة",
  voiceInitializing: "جارٍ تجهيز المتابعة الصوتية",
  voiceListening: "يستمع للتلاوة",
  voiceTrackingAyah: (ayah) => `الآية ${toArabicDigits(ayah)}`,
  voiceMicPermissionRequired: "يلزم السماح باستخدام الميكروفون للمتابعة الصوتية",
  voiceDownloadFirstToast: "جارٍ تجهيز المتابعة الصوتية لأول مرة",
  voiceMistakeLabel: (cls) => getTilawaMistakeShortLabel(cls, true),
  voiceMistakesCount: (n) => `تنبيهات: ${toArabicDigits(n)}`,
  voiceClearMistakes: "مسح",
  voiceHighlightOpacityTitle: "وضوح التظليل",
  voiceVibrateToggleTitle: "اهتزاز عند التنبيه",
  voiceAutoSurahTitle: "الانتقال التلقائي للسورة التالية",
  voiceAutoSurahDesc: "ينتقل إلى السورة التالية عند إتمام قراءة آخر آية",
  voiceJumpConfirmPrompt: (surahName, ayah) =>
    `الانتقال إلى سورة ${surahName} • آية ${toArabicDigits(ayah)}؟`,
  voiceJumpConfirmSubtitle: "رُصدت تلاوة في موضع آخر أثناء القراءة المتسلسلة",
  voiceJumpConfirmAction: "انتقال",
  voiceJumpStayAction: "البقاء هنا",
  voiceVibrateToggleDesc: "اهتزاز خفيف عند الخطأ أو تجاوز كلمة",
  voiceVibrateStrengthTitle: "شدة الاهتزاز",
  voiceLegendTrack: "الموضع",
  voiceLegendSkip: "تجاوز",
  voiceLegendWrong: "خطأ",
  directReciteBtn: "تسميع",
  directReciteListening: "يستمع",
  directReciteStarting: "جارٍ التشغيل",
  backupSectionTitle: "النسخ الاحتياطي",
  backupSectionDesc: "حفظ سجل القراءة والعلامات في ملف على جهازك أو استعادته",
  backupExportBtn: "تصدير ملف النسخة",
  backupImportBtn: "استعادة من ملف",
  cloudSectionTitle: "المزامنة السحابية",
  cloudSectionDesc: "مزامنة آخر موضع قراءة والعلامات بين أجهزتك",
  cloudSignInBtn: "تسجيل الدخول بحساب Google",
  cloudSignOutBtn: "تسجيل الخروج",
  cloudSyncNowBtn: "مزامنة الآن",
  cloudAutoSync: "مزامنة تلقائية",
  cloudAutoSyncOn: "تُحدَّث البيانات تلقائياً عند الاتصال بالإنترنت",
  cloudAutoSyncOff: "مزامنة يدوية عند الضغط على مزامنة الآن",
  cloudPending: (n) => `بانتظار المزامنة: ${toArabicDigits(n)}`,
  cloudAllSynced: "متزامن",
  sourceAndroid: "أندرويد",
  sourceWeb: "ويب",
  cloudSigningIn: "جارٍ تسجيل الدخول",
  cloudSyncing: "جارٍ المزامنة",
  cloudSyncedAt: (time) => `آخر مزامنة ${time}`,
  cloudErrorOffline: "لا يوجد اتصال بالإنترنت",
  cloudErrorGeneric: (code) => `تعذّرت المزامنة (${code})`,
  cloudSignedOutNote: "تبقى بياناتك محفوظة على هذا الجهاز بعد تسجيل الخروج",
  settingsBack: "رجوع",
  settingsGroupAccount: "الحساب",
  settingsGroupDisplay: "المظهر واللغة",
  settingsGroupReading: "القراءة",
  settingsGroupVoice: "المتابعة الصوتية",
  settingsGroupData: "البيانات والتنزيل",
  settingsGroupAbout: "حول التطبيق",
  historyTitle: "سجل القراءة",
  historySubtitle: "جلسات القراءة المسجلة تلقائياً",
  historyEmpty: "لا توجد جلسات مسجلة بعد",
  historyEmptyHint: "تُسجَّل جلسات القراءة ونطاق الآيات هنا تلقائياً عند القراءة",
  historyToday: "اليوم",
  historyYesterday: "أمس",
  historyVerse: (n) => `الآية ${toArabicDigits(n)}`,
  historyVerseRange: (a, b) => `الآيات ${toArabicDigits(a)} – ${toArabicDigits(b)}`,
  historyParts: (n) =>
    n === 2
      ? "جلستان"
      : n >= 3 && n <= 10
        ? `${toArabicDigits(n)} جلسات`
        : `${toArabicDigits(n)} جلسة`,
  historyClearAll: "مسح السجل",
  historyDelete: "حذف",
  historyClearConfirm: "هل تريد مسح سجل القراءة كاملاً؟",
  historyClearYes: "مسح",
  historyCancel: "إلغاء",
  backupExportSuccessToast: "تم حفظ النسخة الاحتياطية",
  backupExportErrorToast: "تعذّر حفظ الملف",
  backupImportSuccessToast: (count) => `تمت الاستعادة (${toArabicDigits(count)} علامة)`,
  backupImportErrorToast: "تعذّرت قراءة الملف",
  privacyPolicyTitle: "الخصوصية",
  privacyPolicyDesc: "تعمل المتابعة الصوتية على جهازك فقط دون إرسال التسجيلات، ولا توجد إعلانات أو تتبع.",
  privacyPolicyOpenBtn: "سياسة الخصوصية",
  fullscreenEnterBtn: "ملء الشاشة",
  fullscreenExitBtn: "إنهاء ملء الشاشة",
  fullscreenIosHint: "للعرض بملء الشاشة على آيفون اختر مشاركة ثم إضافة إلى الشاشة الرئيسية",
  offlineSectionTitle: "القراءة دون اتصال",
  offlineTitle: "حفظ المصحف كاملاً على الجهاز (604 صفحات)",
  offlineDesc: "يحفظ خطوط وصفحات المصحف على جهازك لتفتحها في أي وقت دون إنترنت",
  offlineReady: "المصحف محفوظ وجاهز دون اتصال",
  offlineDownloadBtn: "تنزيل المصحف للقراءة دون اتصال",
  offlineDownloading: (pct, done, total) =>
    `جارٍ الحفظ ${toArabicDigits(pct)}% (${toArabicDigits(done)}/${toArabicDigits(total)})`,
  offlineDeleteBtn: "حذف النسخة المحفوظة",
  offlineInstallPwaBtn: "تثبيت التطبيق على الجهاز",
  offlineNoInternetError: "يلزم الاتصال بالإنترنت لتنزيل المصحف أول مرة",
  offlineDownloadFailedError: "توقف التنزيل، اضغط مرة أخرى للاستكمال",
  formatNumber: (num) => toArabicDigits(num),
  surahName: (surah) => surah.nameArabic,
};

export const EnglishStrings: AppStrings = {
  isArabic: false,
  ui: {
    brandTitle: "Quran & Wird",
    homeNavLabel: "Primary navigation",
    khatmTrackLabel: "Active Khatm",
    trackTilawa: "Tilawa Khatm",
    trackTadabbur: "Tadabbur Khatm",
    sectionsLabel: "Sections",
    tabWird: "Today's Wird",
    tabMushaf: "Mushaf",
    tabPlan: "Khatm Plan",
    quickJumpNav: "Quick jump",
    videoClipsNav: "Video clips",
    themeButton: "Theme",
    settingsButton: "Settings",
    backHome: "Home",
    mushafView: "Mushaf",
    tadabburView: "Tadabbur",
    tafsirTab: "Tafsir",
    reciterTab: "Reciter",
    speedTab: "Scroll",
    displayTab: "Display",
    niyyahTab: "Intention",
    onboardingTitle: "Set up Quran & daily wird",
    onboardingSubtitle: "Choose your interface language and reading size",
    onboardingStep1Title: "Language & text size",
    onboardingStep1Sub: "Interface language and Mushaf font scale",
    onboardingStep2Title: "Theme & prayer times",
    onboardingStep2Sub: "Page surface and local prayer schedule",
    onboardingStep3Title: "Daily wird pace",
    onboardingStep3Sub: "Pages distributed across the five prayers",
    onboardingStep4Title: "Offline reading",
    onboardingStep4Sub: "Save Mushaf pages and tafsir on your device",
    onboardingStartBtn: "Start reading",
    fontSmall: "Small",
    fontMedium: "Medium",
    fontLarge: "Large",
    fontXLarge: "Extra large",
    reminderPromptTitle: "Enable post-prayer wird reminders",
    reminderPromptBody: "Quiet notifications after each prayer based on your city's schedule",
    reminderEnableBtn: "Enable reminders",
    reminderLaterBtn: "Not now",
    savingMushafOffline: (pct) => `Saving Mushaf offline ${pct}%`,
    savingWordAudioOffline: (pct) => `Saving word audio ${pct}%`,
  },
  appTitle: "The Noble Quran",
  subtitleTajweed: "Color-coded Tajweed Mushaf",
  subtitleNormal: "Standard Madinah Mushaf",
  fridayKahfTitle: "Surah Al-Kahf on Friday",
  fridayKahfSubtitle: "«A light between the two Fridays»",
  readNowArrow: "Read",
  continueReadingPrefix: (name) => `Continue reading: ${name}`,
  continueSubtext: (page, verse) => `Page ${page} • Ayah ${verse}`,
  continueArrow: "Resume",
  searchPlaceholder: "Search surahs or ayahs",
  surahsTabTitle: (count) => `Surahs (${count})`,
  bookmarksTabTitle: (count) => `Bookmarks (${count})`,
  surahTitlePrefix: (name) => name,
  meccanLabel: "Meccan",
  medinanLabel: "Medinan",
  versesAndPageMeta: (count) => `${count} ayahs`,
  pageShort: (page) => `p. ${page}`,
  matchingSurahsTitle: (count) => `Surahs (${count})`,
  matchingVersesTitle: (count, capped) => `Ayahs (${count}${capped ? "+" : ""})`,
  noSearchResults: "No matching results",
  searchVerseHeader: (sid, name, vnum) => `${sid}. ${name} • Ayah ${vnum}`,
  searchVerseMeta: (page, juz) => `Page ${page} • Juz ${juz}`,
  noBookmarksTitle: "No saved bookmarks",
  noBookmarksHint: "Tap any ayah number while reading to save it here",
  bookmarkItemTitle: (name, verse) => `${name} • Ayah ${verse}`,
  removeLabel: "Remove",
  surahStartLabel: "Start of Mushaf",
  surahEndLabel: "End of Mushaf",
  prevSurahButton: (prevName) => `Previous: ${prevName}`,
  nextSurahButton: (nextName) => `Next: ${nextName}`,
  surahsBackButton: "Surahs",
  readerTopSurahTitle: (id, name) => `${id}. ${name}`,
  readerTopSubinfo: (page, juz, verse) => `Page ${page} • Juz ${juz} • Ayah ${verse}`,
  autoScrollPause: "Pause",
  autoScrollStart: "Auto-scroll",
  speedLabel: (speed) => `Speed ${speed}`,
  ayahModalTitle: (name, verse) => `${name} • Ayah ${verse}`,
  removeBookmarkAction: "Remove bookmark",
  saveBookmarkAction: "Save bookmark",
  quickJumpTitle: "Jump to surah or ayah",
  quickJumpFilterPlaceholder: "Search surah or number",
  verseNumberLabel: (v) => `Ayah ${v}`,
  openSurahStart: (name) => `Open ${name}`,
  settingsTitle: "Settings",
  settingsSubtitle: "Theme, typography, wird schedule, and offline data",
  languageSectionTitle: "Language",
  langSystem: "System",
  langArabic: "العربية",
  langEnglish: "English",
  appearanceSectionTitle: "Theme",
  mushafSectionTitle: "Mushaf & reading",
  tajweedModeTitle: "Color-coded Tajweed",
  tajweedModeDesc: "Highlight letters using the 8 standard Tajweed rules",
  normalModeTitle: "Single ink color",
  normalModeDesc: "Uniform ink across all Mushaf letters",
  tajweedGuideButton: "Tajweed color guide",
  viewArrow: "View",
  fontSizeTitle: "Mushaf font size",
  fontSizeUnit: (pt) => `${pt} pt`,
  autoScrollSpeedTitle: "Auto-scroll speed",
  keepScreenOnTitle: "Keep screen awake",
  keepScreenOnDesc: "Prevents screen sleep during reading",
  enabledBadge: "Active",
  supportSectionTitle: "Support",
  buyMeACoffeeTitle: "Support development",
  buyMeACoffeeSubtitle: "buymeacoffee.com/ksa402",
  saveAndBackButton: "Save & close",
  tajweedGuideHeader: "Tajweed color guide",
  tajweedGuideSubheader: "The 8 color rules used in the Tajweed Mushaf",
  closeGuideButton: "Close",
  tajweedRules: [
    {
      title: "Silent letter",
      subtitle: "Grey • Unpronounced in connected flow",
      description: "Hamzat al-wasl in connected flow, Lam shamsiyyah, silent letters, and complete Idgham without ghunnah.",
      example: "e.g.: وَٱلَّذِينَ، ءَامَنُواْ، يَكُن لَّهُۥ",
    },
    {
      title: "Normal madd (2)",
      subtitle: "Warm ochre (Light) / Soft rose (Dark)",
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
      subtitle: "Crimson (Light) / Rose (Dark)",
      description: "4–5 count elongation before Hamzah in Hafs 'an 'Asim.",
      example: "e.g.: سَوَآءٌ، بِمَآ أُنزِلَ، أُوْلَٰٓئِكَ",
    },
    {
      title: "Necessary madd (6)",
      subtitle: "Deep red • Mandatory 6 counts",
      description: "Necessary word and opening-letter elongation before permanent sukoon or shaddah.",
      example: "e.g.: ٱلضَّآلِّينَ، حَآجَّ، الٓمٓ",
    },
    {
      title: "Ghunna / Ikhfa'",
      subtitle: "Green • 2-count nasalization",
      description: "Noon and Meem Mushaddadah, Ikhfa', Ikhfa' Shafawi, Idgham with Ghunnah, and Iqlab.",
      example: "e.g.: إِنَّ، أُنزِلَ، مِنۢ بَعۡدِ",
    },
    {
      title: "Qalqala",
      subtitle: "Cyan • Bounce on ق ط ب ج د",
      description: "Minor Qalqalah mid-word and major Qalqalah when stopping on sukoon.",
      example: "e.g.: أَحَدٌ، يَلِدۡ، قَبۡلِكَ، ٱلۡفَلَقِ",
    },
    {
      title: "Tafkhim",
      subtitle: "Blue • Heavy articulation",
      description: "Elevated Isti'la letters (خص ضغط قظ), heavy Ra', and heavy Lam in Allah's name.",
      example: "e.g.: غَيۡرِ، ٱلصِّرَٰطَ، قُلۡ، رَبِّ",
    },
  ],
  bookmarkAddedToast: "Bookmark saved",
  bookmarkRemovedToast: "Bookmark removed",
  themeTitle: (theme) => APP_THEMES.find((t) => t.id === theme)?.titleEnglish ?? theme,
  themeDesc: (theme) => APP_THEMES.find((t) => t.id === theme)?.descriptionEnglish ?? "",
  voiceSectionTitle: "Voice tracking & Tajweed",
  voiceFollowTitle: "Scroll with recitation",
  voiceFollowDesc: "Moves along word by word with your voice",
  voiceMistakesTitle: "Highlight memorization & tajweed slips",
  voiceMistakesDesc: "Detects word slips, vowels, shadda, madd, ghunna, tafkheem, and qalqalah on device",
  voiceModelTitle: "Offline voice tracking data",
  voiceModelOfflineDesc: "Saved once on your device for offline recitation tracking",
  voiceModelReady: "Saved for offline use",
  voiceModelRequiredHint: "Download the offline voice file first to enable tracking",
  voiceNoInternetError: "Connect to the internet once to download the voice file",
  voiceDownloadFailedError: "Download failed, try again",
  voiceModelDownloadBtn: "Download voice file (70 MB)",
  voiceModelDownloading: (pct) => `Downloading ${pct}%`,
  voiceModelCancelBtn: "Cancel",
  voiceModelDeleteBtn: "Delete",
  voiceStartBtn: "Voice follow",
  voiceStopBtn: "Stop voice",
  voiceInitializing: "Starting voice tracking",
  voiceListening: "Listening",
  voiceTrackingAyah: (ayah) => `Ayah ${ayah}`,
  voiceMicPermissionRequired: "Microphone access is required for voice tracking",
  voiceDownloadFirstToast: "Preparing voice tracking",
  voiceMistakeLabel: (cls) => getTilawaMistakeShortLabel(cls, false),
  voiceMistakesCount: (n) => `Notes: ${n}`,
  voiceClearMistakes: "Clear",
  voiceHighlightOpacityTitle: "Highlight opacity",
  voiceVibrateToggleTitle: "Vibrate on note",
  voiceAutoSurahTitle: "Continue to next surah",
  voiceAutoSurahDesc: "Moves to the next surah after you recite the final ayah",
  voiceJumpConfirmPrompt: (surahName, ayah) =>
    `Jump to Surah ${surahName} • Ayah ${ayah}?`,
  voiceJumpConfirmSubtitle: "Detected recitation elsewhere while following your current ayah",
  voiceJumpConfirmAction: "Jump",
  voiceJumpStayAction: "Stay here",
  voiceVibrateToggleDesc: "Brief vibration when a word is missed or misread",
  voiceVibrateStrengthTitle: "Vibration strength",
  voiceLegendTrack: "Position",
  voiceLegendSkip: "Skipped",
  voiceLegendWrong: "Note",
  directReciteBtn: "Recite",
  directReciteListening: "Listening",
  directReciteStarting: "Starting",
  backupSectionTitle: "Backup",
  backupSectionDesc: "Export or restore your reading history and bookmarks as a local file",
  backupExportBtn: "Export backup",
  backupImportBtn: "Restore backup",
  cloudSectionTitle: "Cloud sync",
  cloudSectionDesc: "Keep your reading position and bookmarks synced across devices",
  cloudSignInBtn: "Sign in with Google",
  cloudSignOutBtn: "Sign out",
  cloudSyncNowBtn: "Sync now",
  cloudAutoSync: "Automatic sync",
  cloudAutoSyncOn: "Syncs automatically when online",
  cloudAutoSyncOff: "Manual sync only",
  cloudPending: (n) => `Waiting to sync: ${n}`,
  cloudAllSynced: "Synced",
  sourceAndroid: "Android",
  sourceWeb: "Web",
  cloudSigningIn: "Signing in",
  cloudSyncing: "Syncing",
  cloudSyncedAt: (time) => `Last synced ${time}`,
  cloudErrorOffline: "Offline",
  cloudErrorGeneric: (code) => `Sync failed (${code})`,
  cloudSignedOutNote: "Your data stays on this device after signing out",
  settingsBack: "Back",
  settingsGroupAccount: "Account",
  settingsGroupDisplay: "Appearance & language",
  settingsGroupReading: "Reading",
  settingsGroupVoice: "Voice tracking",
  settingsGroupData: "Data & offline",
  settingsGroupAbout: "About",
  historyTitle: "Reading history",
  historySubtitle: "Recorded reading sessions",
  historyEmpty: "No sessions yet",
  historyEmptyHint: "Reading sessions and ayah ranges appear here automatically as you read",
  historyToday: "Today",
  historyYesterday: "Yesterday",
  historyVerse: (n) => `Ayah ${n}`,
  historyVerseRange: (a, b) => `Ayahs ${a} – ${b}`,
  historyParts: (n) => `${n} sessions`,
  historyClearAll: "Clear all",
  historyDelete: "Delete",
  historyClearConfirm: "Clear all reading history?",
  historyClearYes: "Clear",
  historyCancel: "Cancel",
  backupExportSuccessToast: "Backup saved",
  backupExportErrorToast: "Could not save backup",
  backupImportSuccessToast: (count) => `Backup restored (${count} bookmarks)`,
  backupImportErrorToast: "Invalid backup file",
  privacyPolicyTitle: "Privacy",
  privacyPolicyDesc: "Voice audio stays on your device. No ads or tracking.",
  privacyPolicyOpenBtn: "Privacy policy",
  fullscreenEnterBtn: "Fullscreen",
  fullscreenExitBtn: "Exit fullscreen",
  fullscreenIosHint: "On iPhone Safari, use Share -> Add to Home Screen for fullscreen",
  offlineSectionTitle: "Offline reading",
  offlineTitle: "Save full Mushaf on device (604 pages)",
  offlineDesc: "Saves all 604 Mushaf page fonts and data for offline reading",
  offlineReady: "Mushaf saved for offline reading",
  offlineDownloadBtn: "Download Mushaf for offline use",
  offlineDownloading: (pct, done, total) => `Saving ${pct}% (${done}/${total})`,
  offlineDeleteBtn: "Delete saved copy",
  offlineInstallPwaBtn: "Install app",
  offlineNoInternetError: "Connect once to download the Mushaf for offline use",
  offlineDownloadFailedError: "Download paused, tap again to resume",
  formatNumber: (num) => String(num),
  surahName: (surah) => ENGLISH_SURAH_NAMES[surah.id - 1] ?? surah.nameArabic,
};

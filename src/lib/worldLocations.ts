import {
  CalculationMethod,
  CalculationParameters,
  Coordinates,
  HighLatitudeRule,
  Madhab,
} from "adhan";

export type PrayerCalcMethodId =
  | "auto"
  | "mwl"
  | "isna"
  | "egyptian"
  | "umm_al_qura"
  | "karachi"
  | "dubai"
  | "qatar"
  | "kuwait"
  | "singapore"
  | "turkey"
  | "moonsighting"
  | "tehran";

export type ConcretePrayerCalcMethodId = Exclude<PrayerCalcMethodId, "auto">;

export type AsrMadhabId = "shafi" | "hanafi";

export type WorldRegionId =
  | "gulf"
  | "mena"
  | "europe"
  | "americas"
  | "south_asia"
  | "se_east_asia"
  | "africa"
  | "oceania";

export interface WorldCityPreset {
  id: string;
  lat: number;
  lng: number;
  tz: string;
  labelEn: string;
  labelAr: string;
  countryEn: string;
  countryAr: string;
  region: WorldRegionId;
  calcMethod: ConcretePrayerCalcMethodId;
}

export interface PrayerCalcMethodOption {
  id: PrayerCalcMethodId;
  labelEn: string;
  labelAr: string;
  shortEn: string;
  shortAr: string;
  alAdhanMethodId: number;
}

export const PRAYER_CALC_METHODS: ReadonlyArray<PrayerCalcMethodOption> = [
  {
    id: "auto",
    labelEn: "Auto (Regional Standard)",
    labelAr: "تلقائي (حسب المنطقة والدولة)",
    shortEn: "Auto",
    shortAr: "تلقائي",
    alAdhanMethodId: 3,
  },
  {
    id: "mwl",
    labelEn: "Muslim World League (MWL)",
    labelAr: "رابطة العالم الإسلامي",
    shortEn: "MWL",
    shortAr: "رابطة العالم",
    alAdhanMethodId: 3,
  },
  {
    id: "isna",
    labelEn: "North America (ISNA)",
    labelAr: "أمريكا الشمالية (ISNA)",
    shortEn: "ISNA",
    shortAr: "ISNA",
    alAdhanMethodId: 2,
  },
  {
    id: "umm_al_qura",
    labelEn: "Umm al-Qura (Makkah)",
    labelAr: "أم القرى (مكة المكرمة)",
    shortEn: "Umm al-Qura",
    shortAr: "أم القرى",
    alAdhanMethodId: 4,
  },
  {
    id: "egyptian",
    labelEn: "Egyptian General Authority",
    labelAr: "الهيئة المصرية العامة للمساحة",
    shortEn: "Egyptian",
    shortAr: "الهيئة المصرية",
    alAdhanMethodId: 5,
  },
  {
    id: "karachi",
    labelEn: "Univ. of Islamic Sciences, Karachi",
    labelAr: "جامعة العلوم الإسلامية بكراتشي",
    shortEn: "Karachi",
    shortAr: "كراتشي",
    alAdhanMethodId: 1,
  },
  {
    id: "moonsighting",
    labelEn: "Moonsighting Committee (UK & Global)",
    labelAr: "لجنة تحري الهلال (بريطانيا والعالم)",
    shortEn: "Moonsighting",
    shortAr: "تحري الهلال",
    alAdhanMethodId: 15,
  },
  {
    id: "turkey",
    labelEn: "Diyanet (Turkey)",
    labelAr: "رئاسة الشؤون الدينية التركية",
    shortEn: "Turkey",
    shortAr: "تركيا",
    alAdhanMethodId: 13,
  },
  {
    id: "dubai",
    labelEn: "UAE / Dubai",
    labelAr: "الإمارات / دبي",
    shortEn: "Dubai",
    shortAr: "الإمارات",
    alAdhanMethodId: 16,
  },
  {
    id: "qatar",
    labelEn: "Qatar Calendar House",
    labelAr: "دار التقويم القطري",
    shortEn: "Qatar",
    shortAr: "قطر",
    alAdhanMethodId: 10,
  },
  {
    id: "kuwait",
    labelEn: "Kuwait",
    labelAr: "الكويت",
    shortEn: "Kuwait",
    shortAr: "الكويت",
    alAdhanMethodId: 9,
  },
  {
    id: "singapore",
    labelEn: "MUIS Singapore / SE Asia",
    labelAr: "سنغافورة وجنوب شرق آسيا",
    shortEn: "Singapore",
    shortAr: "سنغافورة",
    alAdhanMethodId: 11,
  },
  {
    id: "tehran",
    labelEn: "Univ. of Tehran",
    labelAr: "جامعة طهران",
    shortEn: "Tehran",
    shortAr: "طهران",
    alAdhanMethodId: 7,
  },
];

export const WORLD_CITY_PRESETS: ReadonlyArray<WorldCityPreset> = [
  // Holy Cities & Gulf
  { id: "makkah", lat: 21.4225, lng: 39.8262, tz: "Asia/Riyadh", labelEn: "Makkah", labelAr: "مكة المكرمة", countryEn: "Saudi Arabia", countryAr: "السعودية", region: "gulf", calcMethod: "umm_al_qura" },
  { id: "madinah", lat: 24.4672, lng: 39.6111, tz: "Asia/Riyadh", labelEn: "Madinah", labelAr: "المدينة المنورة", countryEn: "Saudi Arabia", countryAr: "السعودية", region: "gulf", calcMethod: "umm_al_qura" },
  { id: "riyadh", lat: 24.7136, lng: 46.6753, tz: "Asia/Riyadh", labelEn: "Riyadh", labelAr: "الرياض", countryEn: "Saudi Arabia", countryAr: "السعودية", region: "gulf", calcMethod: "umm_al_qura" },
  { id: "jeddah", lat: 21.5433, lng: 39.1728, tz: "Asia/Riyadh", labelEn: "Jeddah", labelAr: "جدة", countryEn: "Saudi Arabia", countryAr: "السعودية", region: "gulf", calcMethod: "umm_al_qura" },
  { id: "dammam", lat: 26.4207, lng: 50.0888, tz: "Asia/Riyadh", labelEn: "Dammam", labelAr: "الدمام", countryEn: "Saudi Arabia", countryAr: "السعودية", region: "gulf", calcMethod: "umm_al_qura" },
  { id: "dubai", lat: 25.2048, lng: 55.2708, tz: "Asia/Dubai", labelEn: "Dubai", labelAr: "دبي", countryEn: "UAE", countryAr: "الإمارات", region: "gulf", calcMethod: "dubai" },
  { id: "abu_dhabi", lat: 24.4539, lng: 54.3773, tz: "Asia/Dubai", labelEn: "Abu Dhabi", labelAr: "أبوظبي", countryEn: "UAE", countryAr: "الإمارات", region: "gulf", calcMethod: "dubai" },
  { id: "doha", lat: 25.2854, lng: 51.531, tz: "Asia/Qatar", labelEn: "Doha", labelAr: "الدوحة", countryEn: "Qatar", countryAr: "قطر", region: "gulf", calcMethod: "qatar" },
  { id: "kuwait_city", lat: 29.3759, lng: 47.9774, tz: "Asia/Kuwait", labelEn: "Kuwait City", labelAr: "الكويت", countryEn: "Kuwait", countryAr: "الكويت", region: "gulf", calcMethod: "kuwait" },
  { id: "manama", lat: 26.2285, lng: 50.586, tz: "Asia/Bahrain", labelEn: "Manama", labelAr: "المنامة", countryEn: "Bahrain", countryAr: "البحرين", region: "gulf", calcMethod: "umm_al_qura" },
  { id: "muscat", lat: 23.588, lng: 58.3829, tz: "Asia/Muscat", labelEn: "Muscat", labelAr: "مسقط", countryEn: "Oman", countryAr: "عُمان", region: "gulf", calcMethod: "umm_al_qura" },
  { id: "sanaa", lat: 15.3694, lng: 44.191, tz: "Asia/Aden", labelEn: "Sana'a", labelAr: "صنعاء", countryEn: "Yemen", countryAr: "اليمن", region: "gulf", calcMethod: "umm_al_qura" },

  // Egypt, Levant & North Africa
  { id: "cairo", lat: 30.0444, lng: 31.2357, tz: "Africa/Cairo", labelEn: "Cairo", labelAr: "القاهرة", countryEn: "Egypt", countryAr: "مصر", region: "mena", calcMethod: "egyptian" },
  { id: "alexandria", lat: 31.2001, lng: 29.9187, tz: "Africa/Cairo", labelEn: "Alexandria", labelAr: "الإسكندرية", countryEn: "Egypt", countryAr: "مصر", region: "mena", calcMethod: "egyptian" },
  { id: "giza", lat: 30.0131, lng: 31.2089, tz: "Africa/Cairo", labelEn: "Giza", labelAr: "الجيزة", countryEn: "Egypt", countryAr: "مصر", region: "mena", calcMethod: "egyptian" },
  { id: "mansoura", lat: 31.0409, lng: 31.3785, tz: "Africa/Cairo", labelEn: "Mansoura", labelAr: "المنصورة", countryEn: "Egypt", countryAr: "مصر", region: "mena", calcMethod: "egyptian" },
  { id: "tanta", lat: 30.7865, lng: 31.0004, tz: "Africa/Cairo", labelEn: "Tanta", labelAr: "طنطا", countryEn: "Egypt", countryAr: "مصر", region: "mena", calcMethod: "egyptian" },
  { id: "asyut", lat: 27.1783, lng: 31.1859, tz: "Africa/Cairo", labelEn: "Asyut", labelAr: "أسيوط", countryEn: "Egypt", countryAr: "مصر", region: "mena", calcMethod: "egyptian" },
  { id: "aswan", lat: 24.0889, lng: 32.8998, tz: "Africa/Cairo", labelEn: "Aswan", labelAr: "أسوان", countryEn: "Egypt", countryAr: "مصر", region: "mena", calcMethod: "egyptian" },
  { id: "jerusalem", lat: 31.7683, lng: 35.2137, tz: "Asia/Jerusalem", labelEn: "Al-Quds (Jerusalem)", labelAr: "القدس", countryEn: "Palestine", countryAr: "فلسطين", region: "mena", calcMethod: "mwl" },
  { id: "amman", lat: 31.9454, lng: 35.9284, tz: "Asia/Amman", labelEn: "Amman", labelAr: "عمّان", countryEn: "Jordan", countryAr: "الأردن", region: "mena", calcMethod: "mwl" },
  { id: "beirut", lat: 33.8938, lng: 35.5018, tz: "Asia/Beirut", labelEn: "Beirut", labelAr: "بيروت", countryEn: "Lebanon", countryAr: "لبنان", region: "mena", calcMethod: "mwl" },
  { id: "damascus", lat: 33.5138, lng: 36.2765, tz: "Asia/Damascus", labelEn: "Damascus", labelAr: "دمشق", countryEn: "Syria", countryAr: "سوريا", region: "mena", calcMethod: "mwl" },
  { id: "baghdad", lat: 33.3152, lng: 44.3661, tz: "Asia/Baghdad", labelEn: "Baghdad", labelAr: "بغداد", countryEn: "Iraq", countryAr: "العراق", region: "mena", calcMethod: "mwl" },
  { id: "khartoum", lat: 15.5007, lng: 32.5599, tz: "Africa/Khartoum", labelEn: "Khartoum", labelAr: "الخرطوم", countryEn: "Sudan", countryAr: "السودان", region: "mena", calcMethod: "egyptian" },
  { id: "tripoli", lat: 32.8872, lng: 13.1913, tz: "Africa/Tripoli", labelEn: "Tripoli", labelAr: "طرابلس", countryEn: "Libya", countryAr: "ليبيا", region: "mena", calcMethod: "egyptian" },
  { id: "tunis", lat: 36.8065, lng: 10.1815, tz: "Africa/Tunis", labelEn: "Tunis", labelAr: "تونس", countryEn: "Tunisia", countryAr: "تونس", region: "mena", calcMethod: "mwl" },
  { id: "algiers", lat: 36.7538, lng: 3.0588, tz: "Africa/Algiers", labelEn: "Algiers", labelAr: "الجزائر", countryEn: "Algeria", countryAr: "الجزائر", region: "mena", calcMethod: "mwl" },
  { id: "casablanca", lat: 33.5731, lng: -7.5898, tz: "Africa/Casablanca", labelEn: "Casablanca", labelAr: "الدار البيضاء", countryEn: "Morocco", countryAr: "المغرب", region: "mena", calcMethod: "mwl" },
  { id: "rabat", lat: 34.0209, lng: -6.8416, tz: "Africa/Casablanca", labelEn: "Rabat", labelAr: "الرباط", countryEn: "Morocco", countryAr: "المغرب", region: "mena", calcMethod: "mwl" },

  // Europe, UK & Turkey
  { id: "istanbul", lat: 41.0082, lng: 28.9784, tz: "Europe/Istanbul", labelEn: "Istanbul", labelAr: "إسطنبول", countryEn: "Turkey", countryAr: "تركيا", region: "europe", calcMethod: "turkey" },
  { id: "ankara", lat: 39.9334, lng: 32.8597, tz: "Europe/Istanbul", labelEn: "Ankara", labelAr: "أنقرة", countryEn: "Turkey", countryAr: "تركيا", region: "europe", calcMethod: "turkey" },
  { id: "london", lat: 51.5072, lng: -0.1276, tz: "Europe/London", labelEn: "London", labelAr: "لندن", countryEn: "United Kingdom", countryAr: "المملكة المتحدة", region: "europe", calcMethod: "moonsighting" },
  { id: "birmingham", lat: 52.4862, lng: -1.8904, tz: "Europe/London", labelEn: "Birmingham", labelAr: "برمنغهام", countryEn: "United Kingdom", countryAr: "المملكة المتحدة", region: "europe", calcMethod: "moonsighting" },
  { id: "manchester", lat: 53.4808, lng: -2.2426, tz: "Europe/London", labelEn: "Manchester", labelAr: "مانشستر", countryEn: "United Kingdom", countryAr: "المملكة المتحدة", region: "europe", calcMethod: "moonsighting" },
  { id: "dublin", lat: 53.3498, lng: -6.2603, tz: "Europe/Dublin", labelEn: "Dublin", labelAr: "دبلن", countryEn: "Ireland", countryAr: "أيرلندا", region: "europe", calcMethod: "moonsighting" },
  { id: "paris", lat: 48.8566, lng: 2.3522, tz: "Europe/Paris", labelEn: "Paris", labelAr: "باريس", countryEn: "France", countryAr: "فرنسا", region: "europe", calcMethod: "mwl" },
  { id: "berlin", lat: 52.52, lng: 13.405, tz: "Europe/Berlin", labelEn: "Berlin", labelAr: "برلين", countryEn: "Germany", countryAr: "ألمانيا", region: "europe", calcMethod: "mwl" },
  { id: "frankfurt", lat: 50.1109, lng: 8.6821, tz: "Europe/Berlin", labelEn: "Frankfurt", labelAr: "فرانكفورت", countryEn: "Germany", countryAr: "ألمانيا", region: "europe", calcMethod: "mwl" },
  { id: "amsterdam", lat: 52.3676, lng: 4.9041, tz: "Europe/Amsterdam", labelEn: "Amsterdam", labelAr: "أمستردام", countryEn: "Netherlands", countryAr: "هولندا", region: "europe", calcMethod: "mwl" },
  { id: "brussels", lat: 50.8503, lng: 4.3517, tz: "Europe/Brussels", labelEn: "Brussels", labelAr: "بروكسل", countryEn: "Belgium", countryAr: "بلجيكا", region: "europe", calcMethod: "mwl" },
  { id: "madrid", lat: 40.4168, lng: -3.7038, tz: "Europe/Madrid", labelEn: "Madrid", labelAr: "مدريد", countryEn: "Spain", countryAr: "إسبانيا", region: "europe", calcMethod: "mwl" },
  { id: "rome", lat: 41.9028, lng: 12.4964, tz: "Europe/Rome", labelEn: "Rome", labelAr: "روما", countryEn: "Italy", countryAr: "إيطاليا", region: "europe", calcMethod: "mwl" },
  { id: "vienna", lat: 48.2082, lng: 16.3738, tz: "Europe/Vienna", labelEn: "Vienna", labelAr: "فيينا", countryEn: "Austria", countryAr: "النمسا", region: "europe", calcMethod: "mwl" },
  { id: "zurich", lat: 47.3769, lng: 8.5417, tz: "Europe/Zurich", labelEn: "Zurich", labelAr: "زيورخ", countryEn: "Switzerland", countryAr: "سويسرا", region: "europe", calcMethod: "mwl" },
  { id: "stockholm", lat: 59.3293, lng: 18.0686, tz: "Europe/Stockholm", labelEn: "Stockholm", labelAr: "ستوكهولم", countryEn: "Sweden", countryAr: "السويد", region: "europe", calcMethod: "mwl" },
  { id: "oslo", lat: 59.9139, lng: 10.7522, tz: "Europe/Oslo", labelEn: "Oslo", labelAr: "أوسلو", countryEn: "Norway", countryAr: "النرويج", region: "europe", calcMethod: "mwl" },
  { id: "copenhagen", lat: 55.6761, lng: 12.5683, tz: "Europe/Copenhagen", labelEn: "Copenhagen", labelAr: "كوبنهاغن", countryEn: "Denmark", countryAr: "الدنمارك", region: "europe", calcMethod: "mwl" },
  { id: "sarajevo", lat: 43.8563, lng: 18.4131, tz: "Europe/Sarajevo", labelEn: "Sarajevo", labelAr: "سراييفو", countryEn: "Bosnia", countryAr: "البوسنة", region: "europe", calcMethod: "mwl" },
  { id: "athens", lat: 37.9838, lng: 23.7275, tz: "Europe/Athens", labelEn: "Athens", labelAr: "أثينا", countryEn: "Greece", countryAr: "اليونان", region: "europe", calcMethod: "mwl" },
  { id: "moscow", lat: 55.7558, lng: 37.6173, tz: "Europe/Moscow", labelEn: "Moscow", labelAr: "موسكو", countryEn: "Russia", countryAr: "روسيا", region: "europe", calcMethod: "mwl" },

  // North & South America
  { id: "new_york", lat: 40.7128, lng: -74.006, tz: "America/New_York", labelEn: "New York", labelAr: "نيويورك", countryEn: "United States", countryAr: "الولايات المتحدة", region: "americas", calcMethod: "isna" },
  { id: "washington_dc", lat: 38.9072, lng: -77.0369, tz: "America/New_York", labelEn: "Washington, D.C.", labelAr: "واشنطن", countryEn: "United States", countryAr: "الولايات المتحدة", region: "americas", calcMethod: "isna" },
  { id: "detroit", lat: 42.3314, lng: -83.0458, tz: "America/Detroit", labelEn: "Detroit / Dearborn", labelAr: "ديترويت / ديربورن", countryEn: "United States", countryAr: "الولايات المتحدة", region: "americas", calcMethod: "isna" },
  { id: "chicago", lat: 41.8781, lng: -87.6298, tz: "America/Chicago", labelEn: "Chicago", labelAr: "شيكاغو", countryEn: "United States", countryAr: "الولايات المتحدة", region: "americas", calcMethod: "isna" },
  { id: "houston", lat: 29.7604, lng: -95.3698, tz: "America/Chicago", labelEn: "Houston", labelAr: "هيوستن", countryEn: "United States", countryAr: "الولايات المتحدة", region: "americas", calcMethod: "isna" },
  { id: "dallas", lat: 32.7767, lng: -96.797, tz: "America/Chicago", labelEn: "Dallas", labelAr: "دالاس", countryEn: "United States", countryAr: "الولايات المتحدة", region: "americas", calcMethod: "isna" },
  { id: "denver", lat: 39.7392, lng: -104.9903, tz: "America/Denver", labelEn: "Denver", labelAr: "دنفر", countryEn: "United States", countryAr: "الولايات المتحدة", region: "americas", calcMethod: "isna" },
  { id: "los_angeles", lat: 34.0522, lng: -118.2437, tz: "America/Los_Angeles", labelEn: "Los Angeles", labelAr: "لوس أنجلوس", countryEn: "United States", countryAr: "الولايات المتحدة", region: "americas", calcMethod: "isna" },
  { id: "san_francisco", lat: 37.7749, lng: -122.4194, tz: "America/Los_Angeles", labelEn: "San Francisco", labelAr: "سان فرانسيسكو", countryEn: "United States", countryAr: "الولايات المتحدة", region: "americas", calcMethod: "isna" },
  { id: "toronto", lat: 43.6532, lng: -79.3832, tz: "America/Toronto", labelEn: "Toronto", labelAr: "تورونتو", countryEn: "Canada", countryAr: "كندا", region: "americas", calcMethod: "isna" },
  { id: "montreal", lat: 45.5017, lng: -73.5673, tz: "America/Toronto", labelEn: "Montreal", labelAr: "مونتريال", countryEn: "Canada", countryAr: "كندا", region: "americas", calcMethod: "isna" },
  { id: "vancouver", lat: 49.2827, lng: -123.1207, tz: "America/Vancouver", labelEn: "Vancouver", labelAr: "فانكوفر", countryEn: "Canada", countryAr: "كندا", region: "americas", calcMethod: "isna" },
  { id: "mexico_city", lat: 19.4326, lng: -99.1332, tz: "America/Mexico_City", labelEn: "Mexico City", labelAr: "مكسيكو سيتي", countryEn: "Mexico", countryAr: "المكسيك", region: "americas", calcMethod: "isna" },
  { id: "sao_paulo", lat: -23.5505, lng: -46.6333, tz: "America/Sao_Paulo", labelEn: "Sao Paulo", labelAr: "ساو باولو", countryEn: "Brazil", countryAr: "البرازيل", region: "americas", calcMethod: "mwl" },
  { id: "buenos_aires", lat: -34.6037, lng: -58.3816, tz: "America/Argentina/Buenos_Aires", labelEn: "Buenos Aires", labelAr: "بوينس آيرس", countryEn: "Argentina", countryAr: "الأرجنتين", region: "americas", calcMethod: "mwl" },

  // South Asia & Central Asia
  { id: "karachi", lat: 24.8607, lng: 67.0011, tz: "Asia/Karachi", labelEn: "Karachi", labelAr: "كراتشي", countryEn: "Pakistan", countryAr: "باكستان", region: "south_asia", calcMethod: "karachi" },
  { id: "lahore", lat: 31.5204, lng: 74.3587, tz: "Asia/Karachi", labelEn: "Lahore", labelAr: "لاهور", countryEn: "Pakistan", countryAr: "باكستان", region: "south_asia", calcMethod: "karachi" },
  { id: "islamabad", lat: 33.6844, lng: 73.0479, tz: "Asia/Karachi", labelEn: "Islamabad", labelAr: "إسلام آباد", countryEn: "Pakistan", countryAr: "باكستان", region: "south_asia", calcMethod: "karachi" },
  { id: "delhi", lat: 28.6139, lng: 77.209, tz: "Asia/Kolkata", labelEn: "New Delhi", labelAr: "نيودلهي", countryEn: "India", countryAr: "الهند", region: "south_asia", calcMethod: "karachi" },
  { id: "mumbai", lat: 19.076, lng: 72.8777, tz: "Asia/Kolkata", labelEn: "Mumbai", labelAr: "مومباي", countryEn: "India", countryAr: "الهند", region: "south_asia", calcMethod: "karachi" },
  { id: "hyderabad", lat: 17.385, lng: 78.4867, tz: "Asia/Kolkata", labelEn: "Hyderabad", labelAr: "حيدر آباد", countryEn: "India", countryAr: "الهند", region: "south_asia", calcMethod: "karachi" },
  { id: "dhaka", lat: 23.8103, lng: 90.4125, tz: "Asia/Dhaka", labelEn: "Dhaka", labelAr: "دكا", countryEn: "Bangladesh", countryAr: "بنغلاديش", region: "south_asia", calcMethod: "karachi" },
  { id: "kabul", lat: 34.5553, lng: 69.2075, tz: "Asia/Kabul", labelEn: "Kabul", labelAr: "كابل", countryEn: "Afghanistan", countryAr: "أفغانستان", region: "south_asia", calcMethod: "karachi" },
  { id: "tashkent", lat: 41.2995, lng: 69.2401, tz: "Asia/Tashkent", labelEn: "Tashkent", labelAr: "طشقند", countryEn: "Uzbekistan", countryAr: "أوزبكستان", region: "south_asia", calcMethod: "mwl" },
  { id: "baku", lat: 40.4093, lng: 49.8671, tz: "Asia/Baku", labelEn: "Baku", labelAr: "باكو", countryEn: "Azerbaijan", countryAr: "أذربيجان", region: "south_asia", calcMethod: "mwl" },
  { id: "tehran", lat: 35.6892, lng: 51.389, tz: "Asia/Tehran", labelEn: "Tehran", labelAr: "طهران", countryEn: "Iran", countryAr: "إيران", region: "south_asia", calcMethod: "tehran" },

  // Southeast & East Asia
  { id: "jakarta", lat: -6.2088, lng: 106.8456, tz: "Asia/Jakarta", labelEn: "Jakarta", labelAr: "جاكرتا", countryEn: "Indonesia", countryAr: "إندونيسيا", region: "se_east_asia", calcMethod: "singapore" },
  { id: "kuala_lumpur", lat: 3.139, lng: 101.6869, tz: "Asia/Kuala_Lumpur", labelEn: "Kuala Lumpur", labelAr: "كوالالمبور", countryEn: "Malaysia", countryAr: "ماليزيا", region: "se_east_asia", calcMethod: "singapore" },
  { id: "singapore", lat: 1.3521, lng: 103.8198, tz: "Asia/Singapore", labelEn: "Singapore", labelAr: "سنغافورة", countryEn: "Singapore", countryAr: "سنغافورة", region: "se_east_asia", calcMethod: "singapore" },
  { id: "brunei", lat: 4.9031, lng: 114.9398, tz: "Asia/Brunei", labelEn: "Bandar Seri Begawan", labelAr: "بندر سري بكاوان", countryEn: "Brunei", countryAr: "بروناي", region: "se_east_asia", calcMethod: "singapore" },
  { id: "bangkok", lat: 13.7563, lng: 100.5018, tz: "Asia/Bangkok", labelEn: "Bangkok", labelAr: "بانكوك", countryEn: "Thailand", countryAr: "تايلاند", region: "se_east_asia", calcMethod: "mwl" },
  { id: "manila", lat: 14.5995, lng: 120.9842, tz: "Asia/Manila", labelEn: "Manila", labelAr: "مانيلا", countryEn: "Philippines", countryAr: "الفلبين", region: "se_east_asia", calcMethod: "mwl" },
  { id: "tokyo", lat: 35.6762, lng: 139.6503, tz: "Asia/Tokyo", labelEn: "Tokyo", labelAr: "طوكيو", countryEn: "Japan", countryAr: "اليابان", region: "se_east_asia", calcMethod: "mwl" },
  { id: "seoul", lat: 37.5665, lng: 126.978, tz: "Asia/Seoul", labelEn: "Seoul", labelAr: "سيول", countryEn: "South Korea", countryAr: "كوريا الجنوبية", region: "se_east_asia", calcMethod: "mwl" },
  { id: "hong_kong", lat: 22.3193, lng: 114.1694, tz: "Asia/Hong_Kong", labelEn: "Hong Kong", labelAr: "هونغ كونغ", countryEn: "China", countryAr: "الصين", region: "se_east_asia", calcMethod: "mwl" },

  // Sub-Saharan Africa
  { id: "lagos", lat: 6.5244, lng: 3.3792, tz: "Africa/Lagos", labelEn: "Lagos", labelAr: "لاغوس", countryEn: "Nigeria", countryAr: "نيجيريا", region: "africa", calcMethod: "egyptian" },
  { id: "kano", lat: 12.0022, lng: 8.592, tz: "Africa/Lagos", labelEn: "Kano", labelAr: "كانو", countryEn: "Nigeria", countryAr: "نيجيريا", region: "africa", calcMethod: "egyptian" },
  { id: "nairobi", lat: -1.2921, lng: 36.8219, tz: "Africa/Nairobi", labelEn: "Nairobi", labelAr: "نيروبي", countryEn: "Kenya", countryAr: "كينيا", region: "africa", calcMethod: "mwl" },
  { id: "mogadishu", lat: 2.0469, lng: 45.3182, tz: "Africa/Mogadishu", labelEn: "Mogadishu", labelAr: "مقديشو", countryEn: "Somalia", countryAr: "الصومال", region: "africa", calcMethod: "mwl" },
  { id: "addis_ababa", lat: 9.03, lng: 38.74, tz: "Africa/Addis_Ababa", labelEn: "Addis Ababa", labelAr: "أديس أبابا", countryEn: "Ethiopia", countryAr: "إثيوبيا", region: "africa", calcMethod: "mwl" },
  { id: "dakar", lat: 14.7167, lng: -17.4677, tz: "Africa/Dakar", labelEn: "Dakar", labelAr: "داكار", countryEn: "Senegal", countryAr: "السنغال", region: "africa", calcMethod: "mwl" },
  { id: "johannesburg", lat: -26.2041, lng: 28.0473, tz: "Africa/Johannesburg", labelEn: "Johannesburg", labelAr: "جوهانسبرغ", countryEn: "South Africa", countryAr: "جنوب أفريقيا", region: "africa", calcMethod: "mwl" },
  { id: "cape_town", lat: -33.9249, lng: 18.4241, tz: "Africa/Johannesburg", labelEn: "Cape Town", labelAr: "كيب تاون", countryEn: "South Africa", countryAr: "جنوب أفريقيا", region: "africa", calcMethod: "mwl" },

  // Oceania
  { id: "sydney", lat: -33.8688, lng: 151.2093, tz: "Australia/Sydney", labelEn: "Sydney", labelAr: "سيدني", countryEn: "Australia", countryAr: "أستراليا", region: "oceania", calcMethod: "mwl" },
  { id: "melbourne", lat: -37.8136, lng: 144.9631, tz: "Australia/Melbourne", labelEn: "Melbourne", labelAr: "ملبورن", countryEn: "Australia", countryAr: "أستراليا", region: "oceania", calcMethod: "mwl" },
  { id: "auckland", lat: -36.8485, lng: 174.7633, tz: "Pacific/Auckland", labelEn: "Auckland", labelAr: "أوكلاند", countryEn: "New Zealand", countryAr: "نيوزيلندا", region: "oceania", calcMethod: "mwl" },
];

const PRIMARY_CITY_BY_TZ: Record<string, string> = {
  "Asia/Riyadh": "riyadh",
  "Asia/Dubai": "dubai",
  "Asia/Qatar": "doha",
  "Asia/Kuwait": "kuwait_city",
  "Africa/Cairo": "cairo",
  "Europe/London": "london",
  "Europe/Istanbul": "istanbul",
  "Europe/Berlin": "berlin",
  "Europe/Paris": "paris",
  "America/New_York": "new_york",
  "America/Chicago": "chicago",
  "America/Denver": "denver",
  "America/Los_Angeles": "los_angeles",
  "America/Toronto": "toronto",
  "Asia/Karachi": "karachi",
  "Asia/Kolkata": "delhi",
  "Asia/Calcutta": "delhi",
  "Asia/Dhaka": "dhaka",
  "Asia/Jakarta": "jakarta",
  "Asia/Kuala_Lumpur": "kuala_lumpur",
  "Asia/Singapore": "singapore",
  "Africa/Lagos": "lagos",
  "Africa/Casablanca": "casablanca",
  "Africa/Johannesburg": "johannesburg",
  "Australia/Sydney": "sydney",
};

const tzValidityCache = new Map<string, boolean>();

export function isValidTimeZone(tz: unknown): tz is string {
  if (typeof tz !== "string" || !tz.trim()) return false;
  const trimmed = tz.trim();
  const cached = tzValidityCache.get(trimmed);
  if (cached !== undefined) return cached;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: trimmed });
    tzValidityCache.set(trimmed, true);
    return true;
  } catch {
    tzValidityCache.set(trimmed, false);
    return false;
  }
}

export function resolveSafeTimeZone(tz?: string | null): string {
  if (tz && isValidTimeZone(tz)) return tz.trim();
  try {
    const sysTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (isValidTimeZone(sysTz)) return sysTz;
  } catch {
    // ignore
  }
  return "Africa/Cairo";
}

export function getTimeZoneUtcOffsetHours(tz: string, instant: Date = new Date()): number {
  try {
    const safeTz = resolveSafeTimeZone(tz);
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: safeTz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).formatToParts(instant);
    const map: Record<string, string> = {};
    for (const p of parts) {
      if (p.type !== "literal") map[p.type] = p.value;
    }
    const h = Number(map.hour === "24" ? "0" : map.hour);
    const localAsUtcMs = Date.UTC(
      Number(map.year),
      Number(map.month) - 1,
      Number(map.day),
      h,
      Number(map.minute),
      Number(map.second || "0")
    );
    return (localAsUtcMs - instant.getTime()) / 3_600_000;
  } catch {
    return 2;
  }
}

export function inferAutoCalcMethod(
  lat: number,
  lng: number,
  tz: string
): ConcretePrayerCalcMethodId {
  const cleanTz = (tz || "").trim();
  if (cleanTz === "Europe/Istanbul") return "turkey";
  if (cleanTz === "Europe/London" || cleanTz === "Europe/Dublin") {
    return "moonsighting";
  }
  if (cleanTz === "Asia/Dubai") return "dubai";
  if (cleanTz === "Asia/Qatar") return "qatar";
  if (cleanTz === "Asia/Kuwait") return "kuwait";
  if (cleanTz === "Asia/Tehran") return "tehran";
  if (
    cleanTz === "Asia/Riyadh" ||
    cleanTz === "Asia/Aden" ||
    cleanTz === "Asia/Bahrain" ||
    cleanTz === "Asia/Muscat"
  ) {
    return "umm_al_qura";
  }
  if (
    cleanTz === "Africa/Cairo" ||
    cleanTz === "Africa/Khartoum" ||
    cleanTz === "Africa/Tripoli"
  ) {
    return "egyptian";
  }
  if (
    cleanTz === "Asia/Karachi" ||
    cleanTz === "Asia/Kolkata" ||
    cleanTz === "Asia/Calcutta" ||
    cleanTz === "Asia/Dhaka" ||
    cleanTz === "Asia/Kabul" ||
    cleanTz === "Asia/Colombo"
  ) {
    return "karachi";
  }
  if (
    cleanTz === "Asia/Singapore" ||
    cleanTz === "Asia/Kuala_Lumpur" ||
    cleanTz === "Asia/Jakarta" ||
    cleanTz === "Asia/Makassar" ||
    cleanTz === "Asia/Jayapura" ||
    cleanTz === "Asia/Brunei"
  ) {
    return "singapore";
  }
  if (cleanTz.startsWith("America/") && lat >= 14) {
    return "isna";
  }
  // Coordinate bounding-box fallbacks when tz is UTC or generic
  if (lat >= 15 && lat <= 72 && lng >= -170 && lng <= -50) return "isna";
  if (lat >= 16 && lat <= 32.5 && lng >= 34.5 && lng <= 56) return "umm_al_qura";
  if (lat >= 22 && lat <= 31.8 && lng >= 24.5 && lng <= 36.9) return "egyptian";
  if (lat >= 36 && lat <= 42.5 && lng >= 26 && lng <= 45) return "turkey";
  if (lat >= 5 && lat <= 37 && lng >= 60 && lng <= 93) return "karachi";
  if (lat >= -11 && lat <= 8 && lng >= 95 && lng <= 141) return "singapore";
  return "mwl";
}

export function resolveConcreteCalcMethod(
  method: PrayerCalcMethodId | undefined,
  lat: number,
  lng: number,
  tz: string
): ConcretePrayerCalcMethodId {
  if (!method || method === "auto") {
    return inferAutoCalcMethod(lat, lng, tz);
  }
  return method;
}

export function buildAdhanCalculationParams(
  method: PrayerCalcMethodId | undefined,
  asrMadhab: AsrMadhabId | undefined,
  lat: number,
  lng: number,
  tz: string
): CalculationParameters {
  const concrete = resolveConcreteCalcMethod(method, lat, lng, tz);
  let params: CalculationParameters;
  switch (concrete) {
    case "isna":
      params = CalculationMethod.NorthAmerica();
      break;
    case "egyptian":
      params = CalculationMethod.Egyptian();
      break;
    case "umm_al_qura":
      params = CalculationMethod.UmmAlQura();
      break;
    case "karachi":
      params = CalculationMethod.Karachi();
      break;
    case "dubai":
      params = CalculationMethod.Dubai();
      break;
    case "qatar":
      params = CalculationMethod.Qatar();
      break;
    case "kuwait":
      params = CalculationMethod.Kuwait();
      break;
    case "singapore":
      params = CalculationMethod.Singapore();
      break;
    case "turkey":
      params = CalculationMethod.Turkey();
      break;
    case "moonsighting":
      params = CalculationMethod.MoonsightingCommittee();
      break;
    case "tehran":
      params = CalculationMethod.Tehran();
      break;
    case "mwl":
    default:
      params = CalculationMethod.MuslimWorldLeague();
      break;
  }
  params.madhab = asrMadhab === "hanafi" ? Madhab.Hanafi : Madhab.Shafi;
  if (Math.abs(lat) >= 48) {
    params.highLatitudeRule = HighLatitudeRule.recommended(
      new Coordinates(lat, lng)
    );
  }
  return params;
}

export function getAlAdhanMethodNumber(
  method: PrayerCalcMethodId | undefined,
  lat: number,
  lng: number,
  tz: string
): number {
  const concrete = resolveConcreteCalcMethod(method, lat, lng, tz);
  return (
    PRAYER_CALC_METHODS.find((m) => m.id === concrete)?.alAdhanMethodId ?? 3
  );
}

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function resolveNearestWorldCity(
  lat: number,
  lng: number,
  preferredBrowserTz?: string
): {
  label: string;
  country?: string;
  tz: string;
  calcMethod: PrayerCalcMethodId;
  matchedPreset: WorldCityPreset | null;
} {
  let best: WorldCityPreset | null = null;
  let bestKm = Infinity;
  for (const c of WORLD_CITY_PRESETS) {
    const km = haversineKm(lat, lng, c.lat, c.lng);
    if (km < bestKm) {
      bestKm = km;
      best = c;
    }
  }

  if (best && bestKm <= 65) {
    return {
      label: best.labelEn,
      country: best.countryEn,
      tz: best.tz,
      calcMethod: "auto",
      matchedPreset: best,
    };
  }

  // Decide best IANA timezone for arbitrary coordinates anywhere on Earth:
  // If the user's device timezone offset matches solar longitude within ~2.2 hours, keep device IANA timezone!
  const sysTz = preferredBrowserTz && isValidTimeZone(preferredBrowserTz)
    ? preferredBrowserTz
    : resolveSafeTimeZone();
  const sysOffset = getTimeZoneUtcOffsetHours(sysTz);
  const solarOffset = lng / 15;
  const tz =
    Math.abs(sysOffset - solarOffset) <= 2.4 && sysTz !== "UTC"
      ? sysTz
      : best?.tz ?? sysTz;

  return {
    label: "Current Location",
    country: best && bestKm <= 280 ? best.countryEn : undefined,
    tz,
    calcMethod: "auto",
    matchedPreset: null,
  };
}

export function detectInitialWorldLocation(browserTzOverride?: string): {
  lat: number;
  lng: number;
  tz: string;
  label: string;
  country?: string;
  calcMethod: PrayerCalcMethodId;
  asrMadhab: AsrMadhabId;
} {
  let tz = browserTzOverride ?? "";
  if (!isValidTimeZone(tz)) {
    try {
      tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
    } catch {
      tz = "";
    }
  }

  if (isValidTimeZone(tz)) {
    const primaryId = PRIMARY_CITY_BY_TZ[tz];
    const preset =
      (primaryId
        ? WORLD_CITY_PRESETS.find((c) => c.id === primaryId)
        : undefined) ?? WORLD_CITY_PRESETS.find((c) => c.tz === tz);

    if (preset) {
      return {
        lat: preset.lat,
        lng: preset.lng,
        tz: preset.tz,
        label: preset.labelEn,
        country: preset.countryEn,
        calcMethod: "auto",
        asrMadhab: "shafi",
      };
    }

    // Valid IANA timezone not in preset table (e.g. "America/Halifax", "Europe/Warsaw", "Pacific/Fiji")
    const slugParts = tz.split("/");
    const rawCity = (slugParts[slugParts.length - 1] || tz).replace(/_/g, " ");
    const offsetHrs = getTimeZoneUtcOffsetHours(tz);
    const approxLng = Math.max(-180, Math.min(180, Number((offsetHrs * 15).toFixed(2))));
    const approxLat = tz.startsWith("Australia/")
      ? -33.8
      : tz.startsWith("Europe/")
        ? 48.5
        : tz.startsWith("America/")
          ? 38.0
          : 25.0;

    return {
      lat: approxLat,
      lng: approxLng,
      tz,
      label: rawCity,
      calcMethod: "auto",
      asrMadhab: "shafi",
    };
  }

  return {
    lat: 30.0444,
    lng: 31.2357,
    tz: "Africa/Cairo",
    label: "Cairo",
    country: "Egypt",
    calcMethod: "auto",
    asrMadhab: "shafi",
  };
}

export function searchWorldCities(query: string): WorldCityPreset[] {
  const q = (query || "").trim().toLowerCase();
  if (!q) return [...WORLD_CITY_PRESETS];
  return WORLD_CITY_PRESETS.filter(
    (c) =>
      c.labelEn.toLowerCase().includes(q) ||
      c.labelAr.includes(q) ||
      c.countryEn.toLowerCase().includes(q) ||
      c.countryAr.includes(q) ||
      c.tz.toLowerCase().includes(q) ||
      c.id.includes(q)
  );
}

export function localizeWorldLocationLabel(
  rawLabel: string,
  isArabic: boolean,
  countryHint?: string
): string {
  const trimmed = (rawLabel || "").trim();
  if (!trimmed) return isArabic ? "القاهرة" : "Cairo";
  const found = WORLD_CITY_PRESETS.find(
    (c) =>
      c.labelEn.toLowerCase() === trimmed.toLowerCase() ||
      c.labelAr === trimmed ||
      c.id === trimmed.toLowerCase()
  );
  if (found) {
    return isArabic ? found.labelAr : found.labelEn;
  }
  if (trimmed === "Current Location" || trimmed.startsWith("GPS (")) {
    if (countryHint) {
      const foundCountry = WORLD_CITY_PRESETS.find(
        (c) => c.countryEn.toLowerCase() === countryHint.toLowerCase()
      );
      const cName = foundCountry
        ? isArabic
          ? foundCountry.countryAr
          : foundCountry.countryEn
        : countryHint;
      return isArabic ? `موقعي (${cName})` : `Current Location (${cName})`;
    }
    return isArabic ? "موقعي الحالي" : "Current Location";
  }
  return trimmed;
}

export async function reverseGeocodeLocationOnline(
  lat: number,
  lng: number,
  lang: "ar" | "en" = "en"
): Promise<{ city: string; country?: string } | null> {
  if (typeof fetch === "undefined") return null;
  const ctrl = new AbortController();
  const timer = globalThis.setTimeout(() => ctrl.abort(), 3600);
  try {
    const url = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(
      lat
    )}&longitude=${encodeURIComponent(lng)}&localityLanguage=${lang}`;
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      city?: string;
      locality?: string;
      principalSubdivision?: string;
      countryName?: string;
    };
    const city = (
      data.city ||
      data.locality ||
      data.principalSubdivision ||
      ""
    ).trim();
    const country = (data.countryName || "").trim() || undefined;
    if (!city) return null;
    return { city, country };
  } catch {
    return null;
  } finally {
    globalThis.clearTimeout(timer);
  }
}

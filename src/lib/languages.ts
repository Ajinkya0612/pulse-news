export interface LanguageOption {
  code: string;
  label: string;
  nativeName: string;
  speechLocale: string;
  group: "Default" | "Indian" | "Global";
  rtl?: boolean;
}

export const LANGUAGES: LanguageOption[] = [
  { code: "en", label: "English", nativeName: "English", speechLocale: "en-US", group: "Default" },

  // Indian languages
  { code: "hi", label: "Hindi", nativeName: "हिन्दी", speechLocale: "hi-IN", group: "Indian" },
  { code: "mr", label: "Marathi", nativeName: "मराठी", speechLocale: "mr-IN", group: "Indian" },
  { code: "ta", label: "Tamil", nativeName: "தமிழ்", speechLocale: "ta-IN", group: "Indian" },
  { code: "te", label: "Telugu", nativeName: "తెలుగు", speechLocale: "te-IN", group: "Indian" },
  { code: "kn", label: "Kannada", nativeName: "ಕನ್ನಡ", speechLocale: "kn-IN", group: "Indian" },
  { code: "ml", label: "Malayalam", nativeName: "മലയാളം", speechLocale: "ml-IN", group: "Indian" },
  { code: "bn", label: "Bengali", nativeName: "বাংলা", speechLocale: "bn-IN", group: "Indian" },
  { code: "gu", label: "Gujarati", nativeName: "ગુજરાતી", speechLocale: "gu-IN", group: "Indian" },
  { code: "pa", label: "Punjabi", nativeName: "ਪੰਜਾਬੀ", speechLocale: "pa-IN", group: "Indian" },
  { code: "ur", label: "Urdu", nativeName: "اردو", speechLocale: "ur-PK", group: "Indian", rtl: true },

  // Global languages
  { code: "es", label: "Spanish", nativeName: "Español", speechLocale: "es-ES", group: "Global" },
  { code: "fr", label: "French", nativeName: "Français", speechLocale: "fr-FR", group: "Global" },
  { code: "de", label: "German", nativeName: "Deutsch", speechLocale: "de-DE", group: "Global" },
  { code: "pt", label: "Portuguese", nativeName: "Português", speechLocale: "pt-BR", group: "Global" },
  { code: "ar", label: "Arabic", nativeName: "العربية", speechLocale: "ar-SA", group: "Global", rtl: true },
  { code: "ja", label: "Japanese", nativeName: "日本語", speechLocale: "ja-JP", group: "Global" },
  { code: "ko", label: "Korean", nativeName: "한국어", speechLocale: "ko-KR", group: "Global" },
  { code: "zh-CN", label: "Chinese", nativeName: "中文", speechLocale: "zh-CN", group: "Global" },
  { code: "ru", label: "Russian", nativeName: "Русский", speechLocale: "ru-RU", group: "Global" },
];

export const LANGUAGE_GROUPS: Array<LanguageOption["group"]> = ["Indian", "Global"];

export function getLanguageByCode(code: string): LanguageOption {
  return LANGUAGES.find((l) => l.code === code) ?? LANGUAGES[0];
}

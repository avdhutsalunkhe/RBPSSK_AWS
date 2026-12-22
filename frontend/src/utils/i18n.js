import { api } from '../services/api';

export const TRANSLATIONS = {
  en: {
    myPortals: 'My Portals',
    personalLinks: 'Personal Links',
    workplaceHub: 'Workplace Hub',
    tools: 'Tools',
    adminCenter: 'Admin Control Center',
    workspace: 'Workspace',
    quickSearch: 'Quick Launch (Ctrl+K)',
    notifications: 'Notifications',
    noNotifications: 'All caught up! No new alerts.',
    markAllRead: 'Mark all read',
    favoritesOnly: 'Favorites',
    allPortals: 'All Portals',
    welcomeBack: 'Welcome back,',
    secureWorkspace: 'Secure Enterprise Workspace',
    authorizedPortals: 'Authorized Portals',
    heroSubtitle: 'Access your authorized applications with client-side encrypted credentials and single-click launch.',
  },
  mr: {
    myPortals: 'माझे पोर्टल्स',
    personalLinks: 'वैयक्तिक दुवे',
    workplaceHub: 'कार्यस्थळ केंद्र',
    tools: 'साधने',
    adminCenter: 'प्रशासक नियंत्रण केंद्र',
    workspace: 'कार्यक्षेत्र',
    quickSearch: 'जलद शोध (Ctrl+K)',
    notifications: 'सूचना',
    noNotifications: 'कोणत्याही नवीन सूचना नाहीत.',
    markAllRead: 'सर्व वाचलेले करा',
    favoritesOnly: 'आवडते',
    allPortals: 'सर्व पोर्टल्स',
    welcomeBack: 'पुन्हा स्वागत आहे,',
    secureWorkspace: 'सुरक्षित एंटरप्राइझ कार्यक्षेत्र',
    authorizedPortals: 'अधिकृत पोर्टल्स',
    heroSubtitle: 'क्लायंट-साइड एन्क्रिप्टेड क्रेडेन्शियल्स आणि सिंगल-क्लिक लाँचसह आपल्या अधिकृत अ‍ॅप्समध्ये प्रवेश करा.',
  },
};

export function t(lang, key) {
  const dict = TRANSLATIONS[lang] || TRANSLATIONS.en;
  return dict[key] || TRANSLATIONS.en[key] || key;
}

const memoryCache = {};

/**
 * Translates an array of dynamic strings using /api/translate (DB-cached + Gemini API).
 */
export async function translateBatch(texts, targetLang = 'mr') {
  if (!Array.isArray(texts) || texts.length === 0 || targetLang === 'en') return {};
  if (!memoryCache[targetLang]) memoryCache[targetLang] = {};

  const missing = texts
    .map((s) => String(s || '').trim())
    .filter((s) => s && !memoryCache[targetLang][s]);

  if (missing.length > 0) {
    try {
      const res = await api.post('/api/translate', { texts: missing, targetLang });
      if (res?.translations) {
        Object.assign(memoryCache[targetLang], res.translations);
      }
    } catch {}
  }

  const out = {};
  texts.forEach((s) => {
    const clean = String(s || '').trim();
    if (clean) out[clean] = memoryCache[targetLang][clean] || clean;
  });
  return out;
}

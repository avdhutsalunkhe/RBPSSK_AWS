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
  },
};

export function t(lang, key) {
  const dict = TRANSLATIONS[lang] || TRANSLATIONS.en;
  return dict[key] || TRANSLATIONS.en[key] || key;
}

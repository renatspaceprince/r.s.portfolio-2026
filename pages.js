'use strict';
const pageDefaults = {
  home: {
    title: 'spaceprince', mobileTitle: 'Ренат\nЕгоров', image: 'hero-hd.jpg'
  },
  about: {
    first: 'Ренат', last: 'Егоров', image: 'portrait-about.jpg',
    services: 'разработка креативов\nпродюсирование\nи проведение',
    formats: 'имиджевых каталожных\nперсональных и контент', ending: '— съёмок',
    experience: 'За 5+ лет опыта поработал\nс такими проектами, как:',
    clients: 'MIXIT, Буквоед, Улыбка радуги, Пассворк, РЖД, Шоколадница, VOSQ, Доска треска, Alena Malygina, Правда севера, почтовая контора, roomi'
  }
};
function readPages(content) {
  return Object.fromEntries(Object.entries(pageDefaults).map(([key, defaults]) =>
    [key, {...defaults, ...content.pages?.[key]}]));
}

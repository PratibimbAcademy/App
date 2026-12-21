export const ACADEMY_NAME = 'Pratibimb Academy';

export const ADMIN_BOOTSTRAP_EMAIL = 'subodhkumar062005@gmail.com';

export const HERO_BANNER_IMAGE = '/src/assets/images/hero_coaching_banner_1797829780717.jpg';

export const SERIES_THUMBNAIL_PRESETS = [
  {
    label: 'State PCS & UPSC',
    url: '/src/assets/images/series_upsc_pcs_1797829781803.jpg',
  },
  {
    label: 'SSC & Railways',
    url: '/src/assets/images/series_ssc_railways_1797829781072.jpg',
  },
  {
    label: 'Banking & Finance',
    url: '/src/assets/images/series_banking_po_1797829779938.jpg',
  },
  {
    label: 'General Hindi & GK',
    url: '/src/assets/images/series_hindi_gk_1797829781609.jpg',
  },
] as const;

export const EXAM_CATEGORIES = [
  'All Exams',
  'UPSC / State PCS',
  'SSC & Railways',
  'Banking',
  'Teaching / TET',
  'Defence / Police',
  'General Hindi & GK',
] as const;

export const SAMPLE_QUESTIONS_FORMAT = `[
  {
    "module": "सामान्य अध्ययन (General Studies)",
    "question": "भारत के संविधान में <b>मौलिक कर्तव्यों</b> को किस संशोधन द्वारा जोड़ा गया?",
    "option": [
      "40वाँ संविधान संशोधन",
      "42वाँ संविधान संशोधन",
      "44वाँ संविधान संशोधन",
      "52वाँ संविधान संशोधन"
    ],
    "answer": 1,
    "solution": "<ul><li><b>42वें संविधान संशोधन (1976)</b> द्वारा भाग 4-क और अनुच्छेद 51-क में मौलिक कर्तव्य जोड़े गए।</li><li>यह <i>स्वर्ण सिंह समिति</i> की सिफारिश पर आधारित था।</li></ul>",
    "language": "hi"
  },
  {
    "module": "Quantitative Aptitude",
    "question": "If a train travels <b>180 km</b> in <b>3 hours</b>, what is its average speed?",
    "option": [
      "50 km/h",
      "60 km/h",
      "65 km/h",
      "72 km/h"
    ],
    "answer": 1,
    "solution": "<ol><li>Speed = Distance / Time</li><li>180 / 3 = <b>60 km/h</b></li></ol>",
    "language": "en"
  }
]`;

export const DEFAULT_APP_SETTINGS = {
  academyName: ACADEMY_NAME,
  tagline: 'Focused Online Test Series, Courses & Study Resources',
  logoUrl: '',
  primaryColor: '#1e3a8a',
  accentColor: '#0f766e',
  contactPhone: '',
  contactEmail: '',
  address: '',
  telegramUrl: '',
  youtubeChannelUrl: '',
  whatsappUrl: '',
};

export const DEFAULT_HOME_SECTIONS = [
  {
    id: 'banners',
    type: 'banners' as const,
    title: 'Featured Updates',
    subtitle: '',
    order: 0,
    isVisible: true,
  },
  {
    id: 'quick_actions',
    type: 'quick_actions' as const,
    title: 'Quick Access',
    subtitle: '',
    order: 1,
    isVisible: true,
  },
  {
    id: 'test_series',
    type: 'test_series' as const,
    title: 'Test Series',
    subtitle: 'Free demo mocks and full exam-ready test series.',
    order: 2,
    isVisible: true,
  },
  {
    id: 'courses',
    type: 'courses' as const,
    title: 'Courses & Batches',
    subtitle: 'Structured preparation courses led by Pratibimb Academy.',
    order: 3,
    isVisible: true,
  },
  {
    id: 'subjects',
    type: 'subjects' as const,
    title: 'Subjects & Categories',
    subtitle: 'Browse organized notes, PDFs, and topic folders.',
    order: 4,
    isVisible: true,
  },
  {
    id: 'materials',
    type: 'materials' as const,
    title: 'Free Study Material & PDFs',
    subtitle: 'Download revision PDFs, notes, and helpful links.',
    order: 5,
    isVisible: true,
  },
  {
    id: 'videos',
    type: 'videos' as const,
    title: 'YouTube Classes',
    subtitle: 'Watch concept sessions and mock test discussions.',
    order: 6,
    isVisible: true,
  },
  {
    id: 'community',
    type: 'community' as const,
    title: 'Join Our Community',
    subtitle: 'Get daily updates, PDFs, and class alerts.',
    order: 7,
    isVisible: true,
  },
];

export const DEFAULT_PAYMENT_SETTINGS = {
  upiId: '',
  payeeName: '',
  qrCodeUrl: '',
  instructions:
    'Complete the payment using any UPI app or the QR code above, then enter your 12-digit UTR/Transaction ID and upload the payment screenshot.',
  supportPhone: '',
  isEnabled: false,
};



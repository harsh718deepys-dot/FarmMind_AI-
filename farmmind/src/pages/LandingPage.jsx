import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useFarmMind } from '../context/FarmMindContext';
import heroLeafImg from '../assets/hero-leaf.jpg';
import maizeScanImg from '../assets/maize-scan.jpg';

const LANDING_I18N = {
  en: {
    nav_home: 'Home',
    nav_features: 'Features',
    nav_how: 'How It Works',
    nav_about: 'About',
    nav_login: 'Login',
    nav_get_started: 'Get Started',
    hero_trust: 'Intelligent Agriculture for Cotton, Maize & Rice Farmers',
    hero_title: 'Grow Smarter with AI-Powered Farming',
    hero_subtitle: 'Detect crop diseases early, discover effective treatments, and monitor crop health with intelligent agricultural technology.',
    hero_cta_secondary: 'Explore Features',
    hero_card1_tag: 'LEAF ANALYSIS',
    hero_card1_title: 'Early Symptom Check',
    hero_card1_sub: 'Treatment guidance ready',
    hero_card2_tag: 'CROP PROFILE',
    hero_card2_title: 'Foliar Health Status',
    hero_card2_sub: 'Cotton • Growth Log Active',
    features_heading: 'Everything Your Farm Needs, in One Place',
    features_subheading: 'Practical computer vision, agronomic guidance, and field tracking built to support daily crop care.',
    feat1_title: 'AI Disease Detection',
    feat1_desc: 'Identify crop diseases from leaf images using computer vision.',
    feat2_title: 'Smart Treatment Recommendations',
    feat2_desc: 'Get disease-specific treatment and dosage guidance.',
    feat3_title: 'Organic Alternatives',
    feat3_desc: 'Discover organic and affordable treatment alternatives.',
    feat4_title: 'Crop Growth Tracking',
    feat4_desc: 'Monitor crop development through daily updates and crop profiles.',
    feat5_title: 'Weather Intelligence',
    feat5_desc: 'Receive weather-based farming alerts and recommendations.',
    feat6_title: 'Expert & Farmer Community',
    feat6_desc: 'Connect with agricultural experts and other farmers.',
    how_heading: 'How It Works',
    how_subheading: 'Four straightforward steps from field observation to actionable crop care.',
    step1_badge: 'Step 1',
    step1_title: 'Select Your Crop',
    step1_desc: 'Choose Cotton, Maize, or Rice so the platform applies crop-specific diagnostic models.',
    step2_badge: 'Step 2',
    step2_title: 'Upload or Capture Leaf Image',
    step2_desc: 'Take a focused photo of the affected leaf directly in the field or upload an existing image.',
    step3_badge: 'Step 3',
    step3_title: 'AI Detects the Disease',
    step3_desc: 'Computer vision inspects visible lesions, discoloration, and leaf patterns to identify likely conditions.',
    step4_badge: 'Step 4',
    step4_title: 'Receive Treatment Recommendations',
    step4_desc: 'Review targeted dosage guidance alongside practical organic and affordable treatment options.',
    offline_badge: 'Offline-First Core Detection',
    offline_heading: 'Smart Farming, Even Without Internet',
    offline_desc: 'FarmMind AI is designed with offline-first intelligence, helping farmers access essential crop disease detection capabilities even in areas with limited connectivity.',
    offline_point1: 'On-device leaf disease screening designed to operate without mobile data.',
    offline_point2: 'Weather alerts and community discussions sync automatically once connectivity returns.',
    phone_title: 'FarmMind Scanner',
    phone_status: 'Offline',
    phone_tag: 'ON-DEVICE VISION',
    phone_crop: 'Maize Leaf',
    phone_result_title: 'Foliar Blight Indicator',
    phone_result_desc: 'Core disease detection completed locally. View cached treatment steps or sync later for weather updates.',
    phone_cta: 'View Treatment Guide',
    cta_heading: 'Your Farm Deserves Smarter Decisions.',
    cta_desc: 'Start using intelligent crop insights to make better farming decisions.',
    cta_btn: 'Start with FarmMind AI',
    footer_tagline: 'Smarter Farming. Healthier Crops. Better Harvests.',
    footer_desc: 'An AI-powered smart agriculture platform combining computer vision, machine learning, and agricultural intelligence for cotton, maize, and rice farmers.',
    footer_nav_title: 'Navigation',
    footer_feat_title: 'Features',
    footer_feat2: 'Treatment Recommendations',
    footer_feat4: 'Supported Crops',
    footer_contact_title: 'Contact',
    footer_eng: 'AgriTech Engineering',
    footer_copy: 'Copyright © 2026 FarmMind AI',
    footer_crops: 'Cotton • Maize • Rice',
  },
  hi: {
    nav_home: 'होम',
    nav_features: 'सुविधाएँ',
    nav_how: 'यह कैसे काम करता है',
    nav_about: 'हमारे बारे में',
    nav_login: 'लॉगिन',
    nav_get_started: 'शुरू करें',
    hero_trust: 'कपास, मक्का और धान किसानों के लिए स्मार्ट कृषि तकनीक',
    hero_title: 'AI-आधारित खेती के साथ समझदारी से आगे बढ़ें',
    hero_subtitle: 'फसल रोगों की जल्दी पहचान करें, प्रभावी उपचार जानें, और स्मार्ट कृषि तकनीक से फसल स्वास्थ्य की निगरानी करें।',
    hero_cta_secondary: 'सुविधाएँ देखें',
    hero_card1_tag: 'पत्ती विश्लेषण',
    hero_card1_title: 'प्रारंभिक लक्षण जांच',
    hero_card1_sub: 'उपचार मार्गदर्शन तैयार',
    hero_card2_tag: 'फसल प्रोफ़ाइल',
    hero_card2_title: 'पत्ती स्वास्थ्य स्थिति',
    hero_card2_sub: 'कपास • दैनिक लॉग सक्रिय',
    features_heading: 'आपके खेत की हर ज़रूरत, एक ही जगह',
    features_subheading: 'दैनिक फसल देखभाल के लिए व्यावहारिक कंप्यूटर विज़न, कृषि मार्गदर्शन और खेत ट्रैकिंग।',
    feat1_title: 'AI रोग पहचान',
    feat1_desc: 'कंप्यूटर विज़न की मदद से पत्ती की तस्वीरों से फसल रोगों की पहचान करें।',
    feat2_title: 'स्मार्ट उपचार सुझाव',
    feat2_desc: 'रोग के अनुसार सटीक उपचार और खुराक का मार्गदर्शन प्राप्त करें।',
    feat3_title: 'जैविक विकल्प',
    feat3_desc: 'जैविक और किफायती उपचार के विकल्प खोजें।',
    feat4_title: 'फसल वृद्धि ट्रैकिंग',
    feat4_desc: 'दैनिक अपडेट और फसल प्रोफ़ाइल के माध्यम से फसल विकास की निगरानी करें।',
    feat5_title: 'मौसम बुद्धिमत्ता',
    feat5_desc: 'मौसम आधारित खेती अलर्ट और सुझाव प्राप्त करें।',
    feat6_title: 'विशेषज्ञ एवं किसान समुदाय',
    feat6_desc: 'कृषि विशेषज्ञों और अन्य किसानों से जुड़ें।',
    how_heading: 'यह कैसे काम करता है',
    how_subheading: 'खेत के निरीक्षण से लेकर सही फसल देखभाल तक चार आसान चरण।',
    step1_badge: 'चरण 1',
    step1_title: 'अपनी फसल चुनें',
    step1_desc: 'कपास, मक्का या धान चुनें ताकि सही फसल मॉडल लागू हो सके।',
    step2_badge: 'चरण 2',
    step2_title: 'पत्ती की तस्वीर लें या अपलोड करें',
    step2_desc: 'खेत में प्रभावित पत्ती की स्पष्ट फोटो लें या गैलरी से चुनें।',
    step3_badge: 'चरण 3',
    step3_title: 'AI रोग की पहचान करता है',
    step3_desc: 'कंप्यूटर विज़न पत्ती के धब्बों और रंग बदलाव का विश्लेषण करता है।',
    step4_badge: 'चरण 4',
    step4_title: 'उपचार सुझाव प्राप्त करें',
    step4_desc: 'सही खुराक के साथ जैविक और किफायती उपचार विकल्प देखें।',
    offline_badge: 'ऑफ़लाइन-फ़र्स्ट मुख्य पहचान',
    offline_heading: 'बिना इंटरनेट के भी स्मार्ट खेती',
    offline_desc: 'FarmMind AI को ऑफ़लाइन-फ़र्स्ट तकनीक के साथ डिज़ाइन किया गया है, जिससे सीमित नेटवर्क वाले क्षेत्रों में भी किसान आवश्यक रोग पहचान का उपयोग कर सकें।',
    offline_point1: 'बिना मोबाइल डेटा के डिवाइस पर पत्ती रोग जांच की सुविधा।',
    offline_point2: 'नेटवर्क आने पर मौसम अलर्ट और समुदाय अपडेट स्वतः सिंक होते हैं।',
    phone_title: 'FarmMind स्कैनर',
    phone_status: 'ऑफ़लाइन',
    phone_tag: 'ऑन-डिवाइस विज़न',
    phone_crop: 'मक्का पत्ती',
    phone_result_title: 'पत्ती झुलसा संकेत',
    phone_result_desc: 'मुख्य रोग जांच स्थानीय स्तर पर पूरी हुई। सहेजे गए उपचार चरण देखें या बाद में सिंक करें।',
    phone_cta: 'उपचार मार्गदर्शिका देखें',
    cta_heading: 'आपका खेत बेहतर निर्णयों का हकदार है।',
    cta_desc: 'बेहतर खेती के निर्णय लेने के लिए स्मार्ट फसल जानकारी का उपयोग शुरू करें।',
    cta_btn: 'FarmMind AI के साथ शुरू करें',
    footer_tagline: 'स्मार्ट खेती। स्वस्थ फसलें। बेहतर उपज।',
    footer_desc: 'कपास, मक्का और धान किसानों के लिए कंप्यूटर विज़न, मशीन लर्निंग और कृषि बुद्धिमत्ता को जोड़ने वाला एक स्मार्ट कृषि प्लेटफ़ॉर्म।',
    footer_nav_title: 'नेविगेशन',
    footer_feat_title: 'सुविधाएँ',
    footer_feat2: 'उपचार सुझाव',
    footer_feat4: 'समर्थित फसलें',
    footer_contact_title: 'संपर्क',
    footer_eng: 'एग्रीटेक इंजीनियरिंग',
    footer_copy: 'कॉपीराइट © 2026 FarmMind AI',
    footer_crops: 'कपास • मक्का • धान',
  },
  mr: {
    nav_home: 'मुख्यपृष्ठ',
    nav_features: 'वैशिष्ट्ये',
    nav_how: 'हे कसे कार्य करते',
    nav_about: 'माहिती',
    nav_login: 'लॉगिन',
    nav_get_started: 'सुरू करा',
    hero_trust: 'कापूस, मका आणि भात शेतकऱ्यांसाठी स्मार्ट कृषी तंत्रज्ञान',
    hero_title: 'AI-आधारित शेतीसह अधिक हुशारीने वाढवा',
    hero_subtitle: 'पिकांचे रोग लवकर ओळखा, प्रभावी उपचार जाणून घ्या आणि स्मार्ट कृषी तंत्रज्ञानाने पिकांच्या आरोग्यावर लक्ष ठेवा.',
    hero_cta_secondary: 'वैशिष्ट्ये पहा',
    hero_card1_tag: 'पान विश्लेषण',
    hero_card1_title: 'प्रारंभिक लक्षण तपासणी',
    hero_card1_sub: 'उपचार मार्गदर्शन तयार',
    hero_card2_tag: 'पीक प्रोफाइल',
    hero_card2_title: 'पानांची आरोग्य स्थिती',
    hero_card2_sub: 'कापूस • दैनिक नोंद सक्रिय',
    features_heading: 'तुमच्या शेताची प्रत्येक गरज, एकाच ठिकाणी',
    features_subheading: 'दैनंदिन पीक काळजीसाठी उपयुक्त कॉम्प्युटर व्हिजन, कृषी मार्गदर्शन आणि शेत ट्रॅकिंग.',
    feat1_title: 'AI रोग ओळख',
    feat1_desc: 'कॉम्प्युटर व्हिजन वापरून पानांच्या छायाचित्रांवरून पिकांचे रोग ओळखा.',
    feat2_title: 'स्मार्ट उपचार शिफारसी',
    feat2_desc: 'रोगांनुसार अचूक उपचार आणि योग्य प्रमाणाचे मार्गदर्शन मिळवा.',
    feat3_title: 'सेंद्रिय पर्याय',
    feat3_desc: 'सेंद्रिय आणि परवडणारे उपचार पर्याय शोधा.',
    feat4_title: 'पीक वाढ ट्रॅकिंग',
    feat4_desc: 'दैनिक अद्यतने आणि पीक प्रोफाइलद्वारे पिकांच्या वाढीवर लक्ष ठेवा.',
    feat5_title: 'हवामान बुद्धिमत्ता',
    feat5_desc: 'हवामानावर आधारित शेती सूचना आणि शिफारसी मिळवा.',
    feat6_title: 'तज्ज्ञ आणि शेतकरी समुदाय',
    feat6_desc: 'कृषी तज्ज्ञ आणि इतर शेतकऱ्यांशी जोडले जा.',
    how_heading: 'हे कसे कार्य करते',
    how_subheading: 'शेतातील निरीक्षणापासून अचूक पीक काळजीपर्यंत चार सोपे टप्पे.',
    step1_badge: 'टप्पा १',
    step1_title: 'तुमचे पीक निवडा',
    step1_desc: 'योग्य निदान मॉडेल लागू होण्यासाठी कापूस, मका किंवा भात निवडा.',
    step2_badge: 'टप्पा २',
    step2_title: 'पानाचा फोटो घ्या किंवा अपलोड करा',
    step2_desc: 'शेतात बाधित पानाचा स्पष्ट फोटो घ्या किंवा गॅलरीतून अपलोड करा.',
    step3_badge: 'टप्पा ३',
    step3_title: 'AI रोगाची ओळख करते',
    step3_desc: 'कॉम्प्युटर व्हिजन पानांवरील डाग आणि रंग बदलांचे विश्लेषण करते.',
    step4_badge: 'टप्पा ४',
    step4_title: 'उपचार शिफारसी मिळवा',
    step4_desc: 'योग्य प्रमाणासह सेंद्रिय आणि परवडणारे उपचार पर्याय पहा.',
    offline_badge: 'ऑफलाइन-फर्स्ट मुख्य ओळख',
    offline_heading: 'इंटरनेटशिवायही स्मार्ट शेती',
    offline_desc: 'FarmMind AI ऑफलाइन-फर्स्ट बुद्धिमत्तेसह तयार केले आहे, ज्यामुळे कमी नेटवर्क असलेल्या भागातही शेतकऱ्यांना आवश्यक पीक रोग ओळख सुविधा वापरता येते.',
    offline_point1: 'मोबाईल डेटाशिवाय डिव्हाइसवर पानांच्या रोगांची तपासणी.',
    offline_point2: 'इंटरनेट जोडल्यानंतर हवामान सूचना आणि समुदाय अद्यतने आपोआप सिंक होतात.',
    phone_title: 'FarmMind स्कॅनर',
    phone_status: 'ऑफलाइन',
    phone_tag: 'ऑन-डिव्हाइस व्हिजन',
    phone_crop: 'मक्याचे पान',
    phone_result_title: 'पानांचा करपा संकेत',
    phone_result_desc: 'मुख्य रोग तपासणी स्थानिक पातळीवर पूर्ण झाली. जतन केलेले उपचार पहा किंवा नंतर सिंक करा.',
    phone_cta: 'उपचार मार्गदर्शक पहा',
    cta_heading: 'तुमचे शेत अधिक स्मार्ट निर्णयांसाठी पात्र आहे.',
    cta_desc: 'शेतीचे उत्तम निर्णय घेण्यासाठी स्मार्ट पीक माहितीचा वापर सुरू करा.',
    cta_btn: 'FarmMind AI सह सुरू करा',
    footer_tagline: 'स्मार्ट शेती. निरोगी पिके. उत्तम उत्पादन.',
    footer_desc: 'कापूस, मका आणि भात शेतकऱ्यांसाठी कॉम्प्युटर व्हिजन, मशीन लर्निंग आणि कृषी बुद्धिमत्ता एकत्र आणणारे स्मार्ट कृषी व्यासपीठ.',
    footer_nav_title: 'नेव्हिगेशन',
    footer_feat_title: 'वैशिष्ट्ये',
    footer_feat2: 'उपचार शिफारसी',
    footer_feat4: 'समर्थित पिके',
    footer_contact_title: 'संपर्क',
    footer_eng: 'अ‍ॅग्रीटेक अभियांत्रिकी',
    footer_copy: 'कॉपीराइट © २०२६ FarmMind AI',
    footer_crops: 'कापूस • मका • भात',
  },
};

const LandingPage = () => {
  const navigate = useNavigate();
  const { language, setLanguage } = useFarmMind();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const dict = LANDING_I18N[language] || LANDING_I18N.en;

  const featureCards = [
    { icon: 'center_focus_strong', title: dict.feat1_title, desc: dict.feat1_desc },
    { icon: 'science', title: dict.feat2_title, desc: dict.feat2_desc },
    { icon: 'spa', title: dict.feat3_title, desc: dict.feat3_desc },
    { icon: 'monitoring', title: dict.feat4_title, desc: dict.feat4_desc },
    { icon: 'partly_cloudy_day', title: dict.feat5_title, desc: dict.feat5_desc },
    { icon: 'groups', title: dict.feat6_title, desc: dict.feat6_desc },
  ];

  const steps = [
    { icon: 'grass', badge: dict.step1_badge, title: dict.step1_title, desc: dict.step1_desc },
    { icon: 'photo_camera', badge: dict.step2_badge, title: dict.step2_title, desc: dict.step2_desc },
    { icon: 'document_scanner', badge: dict.step3_badge, title: dict.step3_title, desc: dict.step3_desc },
    { icon: 'assignment_turned_in', badge: dict.step4_badge, title: dict.step4_title, desc: dict.step4_desc },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-light-surface text-light-on-surface font-body antialiased">
      {/* A. Navigation Bar */}
      <header className="sticky top-0 z-30 bg-light-surface border-b border-light-outline-variant/60">
        <div className="max-w-[1200px] mx-auto px-6 h-20 flex items-center justify-between gap-4">
          <a href="#home" className="flex items-center gap-3 rounded-md shrink-0">
            <div className="w-10 h-10 rounded-md bg-light-primary flex items-center justify-center shrink-0">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M19.5 4.5C12.5 4.5 6.5 8.5 5.5 16.5C11.5 16.5 17.5 12.5 19.5 4.5Z" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M5.5 16.5L13.5 9.5" stroke="#A5D0B9" strokeWidth="1.8" strokeLinecap="round" />
                <circle cx="14.5" cy="9" r="1.5" fill="#FFFFFF" />
                <circle cx="9.5" cy="13" r="1.5" fill="#A5D0B9" />
                <path d="M4.5 19.5C5.2 17.8 5.5 16.5 5.5 16.5" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
            </div>
            <span className="font-title text-[18px] font-semibold text-light-on-surface leading-none">FarmMind AI</span>
          </a>

          <nav aria-label="Primary Navigation" className="hidden md:flex items-center gap-6 lg:gap-8">
            <a href="#home" className="text-sm font-semibold text-light-primary hover:text-light-primary-container transition-colors">{dict.nav_home}</a>
            <a href="#features" className="text-sm font-semibold text-light-on-surface-variant hover:text-light-primary transition-colors">{dict.nav_features}</a>
            <a href="#how-it-works" className="text-sm font-semibold text-light-on-surface-variant hover:text-light-primary transition-colors">{dict.nav_how}</a>
            <a href="#about" className="text-sm font-semibold text-light-on-surface-variant hover:text-light-primary transition-colors">{dict.nav_about}</a>
          </nav>

          <div className="hidden md:flex items-center gap-3 shrink-0">
            <div role="group" aria-label="Language selector" className="inline-flex items-center p-1 rounded-md bg-light-surface-container-low border border-light-outline-variant/70 gap-1">
              {[
                { code: 'en', label: 'EN' },
                { code: 'hi', label: 'हिन्दी' },
                { code: 'mr', label: 'मराठी' },
              ].map((l) => (
                <button
                  key={l.code}
                  type="button"
                  onClick={() => setLanguage(l.code)}
                  className={`px-2.5 py-1.5 rounded-sm text-xs font-semibold transition-colors ${
                    language === l.code
                      ? 'bg-light-primary text-light-on-primary'
                      : 'text-light-on-surface-variant hover:text-light-primary'
                  }`}
                >
                  {l.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => navigate('/dashboard')}
              className="inline-flex items-center justify-center px-5 py-3 rounded-md bg-transparent text-light-primary text-sm font-semibold hover:bg-light-secondary-container/50 transition-colors"
            >
              {dict.nav_login}
            </button>

            <button
              type="button"
              onClick={() => navigate('/onboarding')}
              className="inline-flex items-center justify-center px-6 py-3 rounded-md bg-light-primary text-light-on-primary text-sm font-semibold hover:bg-light-primary-container transition-colors"
            >
              {dict.nav_get_started}
            </button>
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="Open navigation menu"
            className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-md bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">menu</span>
          </button>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden border-t border-light-outline-variant/60 bg-light-surface-container-lowest px-6 py-5">
            <nav className="flex flex-col gap-4 mb-5">
              <a href="#home" onClick={() => setMobileMenuOpen(false)} className="text-sm font-semibold text-light-primary">{dict.nav_home}</a>
              <a href="#features" onClick={() => setMobileMenuOpen(false)} className="text-sm font-semibold text-light-on-surface-variant">{dict.nav_features}</a>
              <a href="#how-it-works" onClick={() => setMobileMenuOpen(false)} className="text-sm font-semibold text-light-on-surface-variant">{dict.nav_how}</a>
              <a href="#about" onClick={() => setMobileMenuOpen(false)} className="text-sm font-semibold text-light-on-surface-variant">{dict.nav_about}</a>
            </nav>

            <div className="grid grid-cols-3 p-1 rounded-md bg-light-surface-container-low border border-light-outline-variant/70 gap-1 mb-4">
              {[
                { code: 'en', label: 'English' },
                { code: 'hi', label: 'हिन्दी' },
                { code: 'mr', label: 'मराठी' },
              ].map((l) => (
                <button
                  key={l.code}
                  type="button"
                  onClick={() => setLanguage(l.code)}
                  className={`py-2 rounded-sm text-xs font-semibold ${
                    language === l.code ? 'bg-light-primary text-light-on-primary' : 'text-light-on-surface-variant'
                  }`}
                >
                  {l.label}
                </button>
              ))}
            </div>

            <div className="flex flex-col gap-3">
              <button type="button" onClick={() => navigate('/dashboard')} className="w-full py-2.5 rounded-md bg-light-surface-container-low text-light-primary border border-light-outline-variant text-sm font-semibold">
                {dict.nav_login}
              </button>
              <button type="button" onClick={() => navigate('/onboarding')} className="w-full py-3 rounded-md bg-light-primary text-light-on-primary text-sm font-semibold">
                {dict.nav_get_started}
              </button>
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">
        {/* B. Hero Section */}
        <section id="home" className="py-12 md:py-20">
          <div className="max-w-[1200px] mx-auto px-6 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-6 flex flex-col items-start gap-6">
              <div className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-light-secondary-container text-light-primary">
                <span className="inline-block w-2 h-2 rounded-full bg-light-primary shrink-0" />
                <span className="text-xs font-semibold text-light-primary">{dict.hero_trust}</span>
              </div>

              <h1 className="font-display text-[32px] leading-[38px] md:text-[52px] md:leading-[58px] tracking-[-0.5px] md:tracking-[-1px] font-bold text-light-on-surface">
                {dict.hero_title}
              </h1>

              <p className="text-lg leading-7 text-light-on-surface-variant max-w-prose">
                {dict.hero_subtitle}
              </p>

              <div className="flex flex-wrap items-center gap-4 pt-2">
                <button
                  type="button"
                  onClick={() => navigate('/onboarding')}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-md bg-light-primary text-light-on-primary text-sm font-semibold hover:bg-light-primary-container transition-colors"
                >
                  <span>{dict.nav_get_started}</span>
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">arrow_forward</span>
                </button>

                <a
                  href="#features"
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-md bg-light-surface-container-lowest text-light-primary border border-light-outline-variant text-sm font-semibold hover:bg-light-surface-container-low transition-colors"
                >
                  {dict.hero_cta_secondary}
                </a>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="relative rounded-xl overflow-hidden min-h-[440px] sm:min-h-[480px] lg:min-h-[540px] bg-light-surface-container border border-light-outline-variant/60 shadow-sm">
                <img
                  src={heroLeafImg}
                  alt="Healthy green cotton crop leaf being scanned for disease symptoms"
                  className="absolute inset-0 w-full h-full object-cover"
                />

                <div className="absolute inset-0 pb-28 sm:pb-20 flex items-center justify-center pointer-events-none">
                  <div className="relative w-44 h-44 md:w-52 md:h-52">
                    <span className="absolute top-0 left-0 w-6 h-6 border-t-2 border-l-2 border-light-on-primary rounded-tl-sm" />
                    <span className="absolute top-0 right-0 w-6 h-6 border-t-2 border-r-2 border-light-on-primary rounded-tr-sm" />
                    <span className="absolute bottom-0 left-0 w-6 h-6 border-b-2 border-l-2 border-light-on-primary rounded-bl-sm" />
                    <span className="absolute bottom-0 right-0 w-6 h-6 border-b-2 border-r-2 border-light-on-primary rounded-br-sm" />
                    <div className="absolute top-1/2 left-2 right-2 h-px bg-light-on-primary/70" />
                  </div>
                </div>

                <div className="absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-light-scrim/60 to-transparent pointer-events-none" />

                <div className="absolute inset-x-3 bottom-3 sm:inset-x-4 sm:bottom-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="bg-light-surface-container-lowest border border-light-outline-variant/80 rounded-md p-3.5 flex items-start gap-3 shadow-sm">
                    <div className="w-9 h-9 rounded-md bg-light-secondary-container text-light-primary flex items-center justify-center shrink-0">
                      <span className="material-symbols-outlined text-[20px]" aria-hidden="true">center_focus_strong</span>
                    </div>
                    <div className="flex flex-col gap-0.5 min-w-0">
                      <span className="font-mono text-xs font-medium text-light-primary">{dict.hero_card1_tag}</span>
                      <span className="font-title text-base font-semibold text-light-on-surface">{dict.hero_card1_title}</span>
                      <span className="text-sm text-light-on-surface-variant">{dict.hero_card1_sub}</span>
                    </div>
                  </div>

                  <div className="bg-light-surface-container-lowest border border-light-outline-variant/80 rounded-md p-3.5 flex items-start gap-3 shadow-sm">
                    <div className="w-9 h-9 rounded-md bg-light-secondary-container text-light-primary flex items-center justify-center shrink-0">
                      <span className="material-symbols-outlined text-[20px]" aria-hidden="true">eco</span>
                    </div>
                    <div className="flex flex-col gap-0.5 min-w-0">
                      <span className="font-mono text-xs font-medium text-light-primary">{dict.hero_card2_tag}</span>
                      <span className="font-title text-base font-semibold text-light-on-surface">{dict.hero_card2_title}</span>
                      <span className="text-sm text-light-on-surface-variant">{dict.hero_card2_sub}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* C. Core Features Section */}
        <section id="features" className="py-16 md:py-20 bg-light-surface-container-low border-y border-light-outline-variant/50">
          <div className="max-w-[1200px] mx-auto px-6 flex flex-col gap-12">
            <div className="max-w-2xl flex flex-col gap-3">
              <h2 className="font-display text-[28px] leading-[34px] md:text-[40px] md:leading-[48px] font-bold text-light-on-surface">
                {dict.features_heading}
              </h2>
              <p className="text-lg leading-7 text-light-on-surface-variant">{dict.features_subheading}</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-stretch">
              {featureCards.map((fc) => (
                <article key={fc.icon} className="h-full bg-light-surface-container-lowest border border-light-outline-variant/70 rounded-lg p-6 flex flex-col gap-4">
                  <div className="w-11 h-11 rounded-md bg-light-secondary-container text-light-primary flex items-center justify-center">
                    <span className="material-symbols-outlined text-[22px]" aria-hidden="true">{fc.icon}</span>
                  </div>
                  <h3 className="font-title text-lg font-semibold text-light-on-surface">{fc.title}</h3>
                  <p className="text-base text-light-on-surface-variant">{fc.desc}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* D. How It Works */}
        <section id="how-it-works" className="py-16 md:py-20">
          <div className="max-w-[1200px] mx-auto px-6 flex flex-col gap-12">
            <div className="max-w-2xl flex flex-col gap-3">
              <h2 className="font-display text-[28px] leading-[34px] md:text-[40px] md:leading-[48px] font-bold text-light-on-surface">
                {dict.how_heading}
              </h2>
              <p className="text-lg leading-7 text-light-on-surface-variant">{dict.how_subheading}</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
              {steps.map((s) => (
                <article key={s.icon} className="h-full bg-light-surface-container-lowest border border-light-outline-variant/70 rounded-lg p-5 flex flex-col gap-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="w-11 h-11 rounded-md bg-light-primary text-light-on-primary flex items-center justify-center">
                      <span className="material-symbols-outlined text-[22px]" aria-hidden="true">{s.icon}</span>
                    </div>
                    <span className="text-xs font-semibold text-light-primary bg-light-secondary-container px-2.5 py-1 rounded-full">{s.badge}</span>
                  </div>
                  <h3 className="text-sm font-semibold text-light-on-surface">{s.title}</h3>
                  <p className="text-sm text-light-on-surface-variant">{s.desc}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* F. Offline-First AI Section */}
        <section id="about" className="py-16 md:py-20 bg-light-surface-container-low border-y border-light-outline-variant/50">
          <div className="max-w-[1200px] mx-auto px-6 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-6 flex flex-col items-start gap-5">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-light-secondary-container text-light-primary text-xs font-semibold">
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">cloud_off</span>
                <span>{dict.offline_badge}</span>
              </span>

              <h2 className="font-display text-[28px] leading-[34px] md:text-[40px] md:leading-[48px] font-bold text-light-on-surface">
                {dict.offline_heading}
              </h2>

              <p className="text-lg leading-7 text-light-on-surface-variant max-w-prose">{dict.offline_desc}</p>

              <div className="flex flex-col gap-3 pt-2">
                <div className="flex items-start gap-3">
                  <span className="material-symbols-outlined text-[20px] text-light-primary mt-0.5 shrink-0" aria-hidden="true">check_circle</span>
                  <span className="text-base text-light-on-surface">{dict.offline_point1}</span>
                </div>
                <div className="flex items-start gap-3">
                  <span className="material-symbols-outlined text-[20px] text-light-primary mt-0.5 shrink-0" aria-hidden="true">check_circle</span>
                  <span className="text-base text-light-on-surface">{dict.offline_point2}</span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6 flex justify-center">
              <div className="w-full max-w-[360px] bg-light-inverse-surface rounded-xl p-3 shadow-sm border border-light-outline-variant">
                <div className="bg-light-surface rounded-lg overflow-hidden flex flex-col">
                  <div className="px-4 py-3 bg-light-surface-container-lowest border-b border-light-outline-variant/60 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="material-symbols-outlined text-[18px] text-light-primary" aria-hidden="true">eco</span>
                      <span className="text-sm font-semibold text-light-on-surface">{dict.phone_title}</span>
                    </div>
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-light-secondary-container text-light-primary text-xs font-semibold">
                      <span className="material-symbols-outlined text-[14px]" aria-hidden="true">cloud_off</span>
                      <span>{dict.phone_status}</span>
                    </span>
                  </div>

                  <div className="relative aspect-[4/3] bg-light-surface-container overflow-hidden">
                    <img
                      src={maizeScanImg}
                      alt="Close-up maize leaf for offline AI disease scanning"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-4 border-2 border-light-on-primary/80 rounded-md pointer-events-none" />
                  </div>

                  <div className="p-4 flex flex-col gap-3 bg-light-surface-container-lowest">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-medium text-light-primary">{dict.phone_tag}</span>
                      <span className="text-xs font-semibold text-light-on-surface-variant">{dict.phone_crop}</span>
                    </div>
                    <div className="flex flex-col gap-1">
                      <h3 className="font-title text-base font-semibold text-light-on-surface">{dict.phone_result_title}</h3>
                      <p className="text-sm text-light-on-surface-variant">{dict.phone_result_desc}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate('/disease-detection')}
                      className="w-full py-2.5 px-4 rounded-md bg-light-primary text-light-on-primary text-center text-sm font-semibold hover:bg-light-primary-container transition-colors"
                    >
                      {dict.phone_cta}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* G. Final Call to Action */}
        <section className="py-12 md:py-16">
          <div className="max-w-[1200px] mx-auto px-6">
            <div className="bg-light-primary text-light-on-primary rounded-xl px-8 py-12 md:px-14 md:py-16 flex flex-col items-center text-center gap-6">
              <h2 className="font-display text-[28px] leading-[34px] md:text-[40px] md:leading-[48px] font-bold text-light-on-primary max-w-2xl">
                {dict.cta_heading}
              </h2>
              <p className="text-lg leading-7 text-light-on-primary/90 max-w-xl">{dict.cta_desc}</p>
              <button
                type="button"
                onClick={() => navigate('/onboarding')}
                className="inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-md bg-light-surface-container-lowest text-light-primary text-sm font-semibold hover:bg-light-secondary-container transition-colors"
              >
                <span>{dict.cta_btn}</span>
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">arrow_forward</span>
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* H. Footer */}
      <footer className="bg-light-surface-container-low border-t border-light-outline-variant/60 py-12 md:py-16">
        <div className="max-w-[1200px] mx-auto px-6 flex flex-col gap-10">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8">
            <div className="md:col-span-5 flex flex-col gap-4">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-md bg-light-primary flex items-center justify-center shrink-0">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path d="M19.5 4.5C12.5 4.5 6.5 8.5 5.5 16.5C11.5 16.5 17.5 12.5 19.5 4.5Z" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                    <path d="M5.5 16.5L13.5 9.5" stroke="#A5D0B9" strokeWidth="1.8" strokeLinecap="round" />
                    <circle cx="14.5" cy="9" r="1.5" fill="#FFFFFF" />
                  </svg>
                </div>
                <span className="font-title text-lg font-semibold text-light-on-surface">FarmMind AI</span>
              </div>
              <p className="text-sm font-semibold text-light-primary">{dict.footer_tagline}</p>
              <p className="text-sm text-light-on-surface-variant max-w-sm">{dict.footer_desc}</p>
            </div>

            <div className="md:col-span-2 flex flex-col gap-3">
              <h3 className="text-sm font-semibold text-light-on-surface">{dict.footer_nav_title}</h3>
              <ul className="flex flex-col gap-2.5 text-sm text-light-on-surface-variant">
                <li><a href="#home" className="hover:text-light-primary">{dict.nav_home}</a></li>
                <li><a href="#features" className="hover:text-light-primary">{dict.nav_features}</a></li>
                <li><a href="#how-it-works" className="hover:text-light-primary">{dict.nav_how}</a></li>
                <li><a href="#about" className="hover:text-light-primary">{dict.nav_about}</a></li>
              </ul>
            </div>

            <div className="md:col-span-3 flex flex-col gap-3">
              <h3 className="text-sm font-semibold text-light-on-surface">{dict.footer_feat_title}</h3>
              <ul className="flex flex-col gap-2.5 text-sm text-light-on-surface-variant">
                <li><a href="#features" className="hover:text-light-primary">{dict.feat1_title}</a></li>
                <li><a href="#features" className="hover:text-light-primary">{dict.footer_feat2}</a></li>
                <li><a href="#features" className="hover:text-light-primary">{dict.feat3_title}</a></li>
                <li><a href="#features" className="hover:text-light-primary">{dict.footer_feat4}</a></li>
              </ul>
            </div>

            <div className="md:col-span-2 flex flex-col gap-3">
              <h3 className="text-sm font-semibold text-light-on-surface">{dict.footer_contact_title}</h3>
              <ul className="flex flex-col gap-2.5 text-sm text-light-on-surface-variant">
                <li><a href="mailto:hello@farmmind.ai" className="hover:text-light-primary">hello@farmmind.ai</a></li>
                <li><span>{dict.footer_eng}</span></li>
              </ul>
            </div>
          </div>

          <div className="pt-6 border-t border-light-outline-variant/60 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-sm text-light-on-surface-variant">
            <p>{dict.footer_copy}</p>
            <p>{dict.footer_crops}</p>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default LandingPage;

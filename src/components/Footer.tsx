import { Link } from 'react-router-dom';
import { BrandMark } from './BrandMark';
import { useLanguage } from '../context/LanguageContext';

export function Footer() {
  const { lang } = useLanguage();

  return (
    <footer className="mt-16 border-t border-white/[0.08] bg-[#07070B] pb-20 lg:pb-10">
      <div className="mx-auto max-w-7xl px-4 py-12 md:px-8">
        <div className="grid grid-cols-1 gap-10 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-3">
            <BrandMark />
            <p className="max-w-xs text-xs leading-relaxed text-[#9C9CA8]">
              {lang === 'bn'
                ? '১৮+ প্রাপ্তবয়স্ক বিনোদন, প্রিমিয়াম ক্রিয়েটর স্টুডিও এবং আধুনিক ভিডিও স্ট্রিমিং প্ল্যাটফর্ম।'
                : 'A premium 18+ adult entertainment, creator studio, and high-definition video streaming platform.'}
            </p>
            <p className="text-[11px] font-semibold tracking-wider text-[#FF3B5C]">
              {lang === 'bn' ? 'শুধুমাত্র ১৮+ প্রাপ্তবয়স্কদের জন্য' : 'Strictly 18+ Adults Only'}
            </p>
          </div>

          <div>
            <h4 className="text-sm font-semibold text-white">
              {lang === 'bn' ? 'অন্বেষণ' : 'Explore'}
            </h4>
            <ul className="mt-3 space-y-2 text-xs text-[#9C9CA8]">
              <li><Link to="/category/trending" className="hover:text-[#FF3B5C] transition-colors">{lang === 'bn' ? 'ট্রেন্ডিং' : 'Trending'}</Link></li>
              <li><Link to="/category/bengali" className="hover:text-[#FF3B5C] transition-colors">{lang === 'bn' ? 'বাংলা' : 'Bengali'}</Link></li>
              <li><Link to="/category/music" className="hover:text-[#FF3B5C] transition-colors">{lang === 'bn' ? 'সংগীত' : 'Music'}</Link></li>
              <li><Link to="/category/premium" className="hover:text-[#FF3B5C] transition-colors">{lang === 'bn' ? 'প্রিমিয়াম' : 'Premium'}</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="text-sm font-semibold text-white">
              {lang === 'bn' ? 'ক্রিয়েটর ও অ্যাকাউন্ট' : 'Creators & Account'}
            </h4>
            <ul className="mt-3 space-y-2 text-xs text-[#9C9CA8]">
              <li><Link to="/creator" className="hover:text-[#FF3B5C] transition-colors">{lang === 'bn' ? 'ক্রিয়েটর স্টুডিও' : 'Creator Studio'}</Link></li>
              <li><Link to="/creator?tab=plans" className="hover:text-[#FF3B5C] transition-colors">{lang === 'bn' ? 'মেম্বারশিপ প্ল্যান' : 'Membership Plans'}</Link></li>
              <li><Link to="/dashboard" className="hover:text-[#FF3B5C] transition-colors">{lang === 'bn' ? 'ইউজার ড্যাশবোর্ড' : 'User Dashboard'}</Link></li>
              <li><Link to="/download" className="hover:text-[#FF3B5C] transition-colors">{lang === 'bn' ? 'অ্যাপ ডাউনলোড' : 'Download App'}</Link></li>
              <li><Link to="/auth" className="hover:text-[#FF3B5C] transition-colors">{lang === 'bn' ? 'লগইন / রেজিস্টার' : 'Sign In / Register'}</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="text-sm font-semibold text-white">
              {lang === 'bn' ? 'নিরাপত্তা ও নীতিমালা' : 'Safety & Legal'}
            </h4>
            <ul className="mt-3 space-y-2 text-xs text-[#9C9CA8]">
              <li><Link to="/legal/privacy" className="hover:text-[#FF3B5C] transition-colors">{lang === 'bn' ? 'গোপনীয়তা নীতি' : 'Privacy Policy'}</Link></li>
              <li><Link to="/legal/terms" className="hover:text-[#FF3B5C] transition-colors">{lang === 'bn' ? 'শর্তাবলী' : 'Terms & Conditions'}</Link></li>
              <li><Link to="/legal/safety" className="hover:text-[#FF3B5C] transition-colors">{lang === 'bn' ? 'কন্টেন্ট নিরাপত্তা ও কপিরাইট' : 'Safety & Copyright'}</Link></li>
              <li><Link to="/legal/age" className="hover:text-[#FF3B5C] transition-colors">{lang === 'bn' ? '১৮+ বয়স যাচাই নীতি' : 'Age Verification Policy'}</Link></li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-3 border-t border-white/[0.07] pt-6 text-xs text-[#777785] sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} POM POM GROUP. All rights reserved.</p>
          <p>18+ Adult Entertainment Platform</p>
        </div>
      </div>
    </footer>
  );
}

import { ArchitectureVisualizer } from '@/components/landing/ArchitectureVisualizer';
import { BenchmarkSection } from '@/components/landing/BenchmarkSection';
import { CodeRecipesSection } from '@/components/landing/CodeRecipesSection';
import { ComparisonSection } from '@/components/landing/ComparisonSection';
import { FeatureGrid } from '@/components/landing/FeatureGrid';
import { FinalCtaSection } from '@/components/landing/FinalCtaSection';
import { HeroSection } from '@/components/landing/HeroSection';
import { OmnichannelPlayground } from '@/components/landing/OmnichannelPlayground';
import { ProviderMatrixSection } from '@/components/landing/ProviderMatrixSection';
import { WhatsAppRoiCalculator } from '@/components/landing/WhatsAppRoiCalculator';
import { Footer } from '@/components/layout/Footer';
import { Navbar } from '@/components/layout/Navbar';

export default function HomePage() {
  return (
    <div className="dark min-h-screen bg-[#070b12] text-slate-100 flex flex-col font-sans selection:bg-sky-500/20 selection:text-sky-300">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      {/* Top Navbar */}
      <Navbar />

      {/* Main Content Sections */}
      <main id="main-content" className="flex-1" tabIndex={-1}>
        <HeroSection />
        <ComparisonSection />
        <OmnichannelPlayground />
        <CodeRecipesSection />
        <ArchitectureVisualizer />
        <WhatsAppRoiCalculator />
        <ProviderMatrixSection />
        <BenchmarkSection />
        <FeatureGrid />
        <FinalCtaSection />
      </main>

      {/* Footer */}
      <Footer />
    </div>
  );
}

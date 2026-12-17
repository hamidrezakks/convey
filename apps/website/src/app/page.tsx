import { ApiStudioSection } from '@/components/landing/ApiStudioSection';
import { ComparisonSection } from '@/components/landing/ComparisonSection';
import { ConsoleShowcaseSection } from '@/components/landing/ConsoleShowcaseSection';
import { FaqSection } from '@/components/landing/FaqSection';
import { FinalCtaSection } from '@/components/landing/FinalCtaSection';
import { HeroSection } from '@/components/landing/HeroSection';
import { PipelineSimulatorSection } from '@/components/landing/PipelineSimulatorSection';
import { ProofAndProvidersSection } from '@/components/landing/ProofAndProvidersSection';
import { Footer } from '@/components/layout/Footer';
import { Navbar } from '@/components/layout/Navbar';
import { providers } from '@/lib/providers';

export default function HomePage() {
  return (
    <div className="min-h-screen bg-white text-zinc-950 flex flex-col font-sans selection:bg-blue-100 selection:text-blue-900">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      {/* Sticky Light Frosted Navbar */}
      <Navbar />

      {/* Crisp Light Editorial Bands + Obsidian Code/Console Windows */}
      <main id="main-content" className="flex-1" tabIndex={-1}>
        <HeroSection />
        <PipelineSimulatorSection />
        <ConsoleShowcaseSection />
        <ApiStudioSection />
        <ComparisonSection />
        <ProofAndProvidersSection providers={providers} />
        <FaqSection />
        <FinalCtaSection />
      </main>

      {/* Clean Alabaster Footer */}
      <Footer />
    </div>
  );
}

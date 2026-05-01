import { Navigation } from '@/components/Navigation';
import { Hero } from '@/components/Hero';
import { AntiStatusQuo } from '@/components/AntiStatusQuo';
import { Deliverables } from '@/components/Deliverables';
import { HowItWorks } from '@/components/HowItWorks';
import { Testimonials } from '@/components/Testimonials';
import { StartupProgram } from '@/components/StartupProgram';
import { Economics } from '@/components/Economics';
import { FinalCTA } from '@/components/FinalCTA';
import { Footer } from '@/components/Footer';

export default function HomePage() {
  return (
    <>
      <Navigation />
      <main id="main-content">
        <Hero />
        <AntiStatusQuo />
        <Deliverables />
        <HowItWorks />
        <Testimonials />
        <StartupProgram />
        <Economics />
        <FinalCTA />
      </main>
      <Footer />
    </>
  );
}

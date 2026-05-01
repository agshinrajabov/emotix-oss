/**
 * Verification Script - Test the Quality Gate System
 * 
 * Run with: npx ts-node src/scripts/verify_quality_gates.ts
 */

import { qualityGateService } from '../services/quality';

async function verify() {
  console.log('🧪 Verifying Quality Gate System...\n');

  // Test 1: High quality content
  console.log('1️⃣ Testing HIGH QUALITY Interview');
  const highQualityResult = await qualityGateService.evaluateContent(
    'user_interview',
    {
      title: 'User Research Summary',
      summary: 'We conducted 12 comprehensive user interviews to understand pain points in the checkout flow.',
      insights: [
        'Users prefer simple, single-page checkout processes',
        'Mobile experience is critical for 78% of respondents',
        'Payment security concerns are the top barrier to conversion',
      ],
      painPoints: [
        'Slow page loading frustrates users',
        'Too many form fields cause cart abandonment',
        'Unclear error messages confuse customers',
      ],
      recommendations: [
        'Implement a streamlined single-page checkout',
        'Optimize mobile performance as priority',
        'Add clear security badges near payment fields',
      ],
      nextSteps: [
        'Conduct A/B testing on new checkout flow',
        'Deploy mobile-first redesign',
      ],
    },
    {
      html: `
        <div class="interview-report">
          <style>.interview-report { font-family: Arial; }</style>
          <h1>User Research Summary</h1>
          <section>
            <h2>Summary</h2>
            <p>We conducted 12 comprehensive user interviews to understand pain points in the checkout flow. 
            The methodology involved structured interviews with follow-up questions. Therefore, the findings 
            are statistically significant and recommend implementing changes immediately.</p>
          </section>
          <section>
            <h2>Key Insights</h2>
            <ul>
              <li>Users prefer simple, single-page checkout processes</li>
              <li>Mobile experience is critical for 78% of respondents</li>
              <li>Payment security concerns are the top barrier to conversion</li>
            </ul>
          </section>
          <section>
            <h2>Recommendations</h2>
            <p>Based on the analysis, we recommend the following improvements:</p>
            <ol>
              <li>Implement a streamlined single-page checkout</li>
              <li>Optimize mobile performance as priority</li>
              <li>Add clear security badges near payment fields</li>
            </ol>
          </section>
          <section>
            <h2>Next Steps</h2>
            <ul>
              <li>Conduct A/B testing on new checkout flow</li>
              <li>Deploy mobile-first redesign</li>
            </ul>
          </section>
        </div>
      `,
      markdown: '# User Research Summary\n\n## Summary\n...',
      json: {},
    }
  );
  
  console.log(`   Score: ${highQualityResult.score}/100 (${highQualityResult.level})`);
  console.log(`   Passes Gate: ${highQualityResult.passesGate}`);
  console.log(`   Dimensions:`);
  for (const [name, dim] of Object.entries(highQualityResult.dimensions)) {
    console.log(`     - ${name}: ${dim.score}/100`);
  }
  console.log(`   Suggestions: ${highQualityResult.suggestions.length} items`);
  console.log(`   ✅ High quality test complete\n`);

  // Test 2: Low quality content
  console.log('2️⃣ Testing LOW QUALITY Interview');
  const lowQualityResult = await qualityGateService.evaluateContent(
    'user_interview',
    {
      title: 'stuff',
      // Missing summary, insights, recommendations
    },
    {
      html: '<p>We talked to some users. They said stuff about things. whatever. lol this is incomplete!!!</p>',
      json: {},
    }
  );

  console.log(`   Score: ${lowQualityResult.score}/100 (${lowQualityResult.level})`);
  console.log(`   Passes Gate: ${lowQualityResult.passesGate}`);
  console.log(`   Dimensions:`);
  for (const [name, dim] of Object.entries(lowQualityResult.dimensions)) {
    console.log(`     - ${name}: ${dim.score}/100`);
  }
  console.log(`   Suggestions (first 3):`);
  lowQualityResult.suggestions.slice(0, 3).forEach(s => console.log(`     - ${s}`));
  console.log(`   ✅ Low quality test complete\n`);

  // Test 3: Visual deliverable (wireframe)
  console.log('3️⃣ Testing WIREFRAME (visual deliverable)');
  const wireframeResult = await qualityGateService.evaluateContent(
    'wireframe',
    {
      title: 'Login Screen Wireframe',
      components: [
        { name: 'Email Input', type: 'TextInput' },
        { name: 'Password Input', type: 'TextInput' },
        { name: 'Login Button', type: 'Button' },
      ],
    },
    {
      svg: '<svg>...</svg>',
      json: {},
    }
  );

  console.log(`   Score: ${wireframeResult.score}/100 (${wireframeResult.level})`);
  console.log(`   Passes Gate: ${wireframeResult.passesGate}`);
  console.log(`   ✅ Wireframe test complete\n`);

  console.log('✨ Quality Gate verification complete!');
  console.log('\nSummary:');
  console.log(`   High Quality: ${highQualityResult.score} (expected: 70+)`);
  console.log(`   Low Quality: ${lowQualityResult.score} (expected: <60)`);
  console.log(`   Wireframe: ${wireframeResult.score} (expected: 60+)`);
}

verify().catch(console.error);

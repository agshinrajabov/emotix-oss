
import { AppDataSource } from './src/config/database';
import { TaskDeliveryPackage } from './src/models/TaskDeliveryPackage';

async function inspectArtifact() {
  await AppDataSource.initialize();

  const artifactId = '3557ab7c-97ee-41e7-925b-f87812efe5e1';
  
  const packages = await AppDataSource.getRepository(TaskDeliveryPackage).find();
  
  for (const pkg of packages) {
    const artifacts = (pkg as any).artifacts || [];
    const artifact = artifacts.find((a: any) => a.id === artifactId);
    
    if (artifact) {
      console.log('FOUND ARTIFACT:', artifact.title);
      const content = artifact.content || {};
      const html = content.formats?.html || content.data?.html || content.html || '';
      
      console.log('HTML LENGTH:', html.length);
      console.log('HTML PREVIEW (First 500 chars):');
      console.log(html.substring(0, 500));
      console.log('\nHTML PREVIEW (Last 500 chars):');
      console.log(html.substring(Math.max(0, html.length - 500)));
      
      // Check for style tag
      if (html.includes('<style>')) {
        console.log('\n✅ PRIMARY HTML CONTAINS <style> TAG');
      } else {
        console.log('\n❌ PRIMARY HTML MISSING <style> TAG');
      }

      const versions = (content.metadata?.versions || []).map((v: any, i: number) => ({
          idx: i,
          len: v.html.length,
          hasStyle: v.html.includes('<style>') && !v.html.includes('cursor: pointer !important'), // Check for NON-editor style
          date: v.createdAt
      }));
      
      console.log('\nVERSIONS:', JSON.stringify(versions, null, 2));
      return;
    }
  }
  
  console.log('Artifact not found');
}

inspectArtifact().catch(console.error).finally(() => process.exit());


import { AppDataSource } from './src/config/database';
import { TaskDeliveryPackage } from './src/models/TaskDeliveryPackage';

async function revertArtifact() {
  await AppDataSource.initialize();

  const artifactId = '3557ab7c-97ee-41e7-925b-f87812efe5e1';
  
  const pkgRepo = AppDataSource.getRepository(TaskDeliveryPackage);
  const packages = await pkgRepo.find();
  
  for (const pkg of packages) {
    const artifacts = (pkg as any).artifacts || [];
    const artifactIndex = artifacts.findIndex((a: any) => a.id === artifactId);
    
    if (artifactIndex !== -1) {
      console.log('FOUND ARTIFACT:', artifacts[artifactIndex].title);
      const artifact = artifacts[artifactIndex];
      const versions = artifact.content?.metadata?.versions || [];
      
      console.log('Available versions:', versions.length);
      
      if (versions.length > 3) {
        const targetVersion = versions[3]; // Restoring index 3 (33KB)
        console.log('Restoring version 3, length:', targetVersion.html.length);
        
        // Update content
        if (typeof artifact.content === 'object') {
            if (artifact.content.html) artifact.content.html = targetVersion.html;
            if (artifact.content.data?.html) artifact.content.data.html = targetVersion.html;
            if (artifact.content.formats?.html) artifact.content.formats.html = targetVersion.html;
        } else {
             // String content
             artifact.content = targetVersion.html;
        }

        // Add a new version entry for this revert
        const newVersion = {
            html: targetVersion.html,
            createdAt: new Date(),
            description: 'Auto-reverted to version 3 by Antigravity'
        };
        versions.push(newVersion);
        
        // Update artifacts array
        artifacts[artifactIndex] = artifact;
        (pkg as any).artifacts = artifacts;
        
        await pkgRepo.save(pkg);
        console.log('✅ REVERT SUCCESSFUL! Saved to database.');
      } else {
          console.error('❌ Version 3 not found');
      }
      return;
    }
  }
  
  console.log('Artifact not found');
}

revertArtifact().catch(console.error).finally(() => process.exit());

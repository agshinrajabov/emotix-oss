
import { AppDataSource } from '../config/database';
import { Project } from '../models/Project';
import { deploymentService } from '../services/DeploymentService';
import * as path from 'path';

async function main() {
    try {
        // Force load env if not loaded
        require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });
        
        await AppDataSource.initialize();
        
        const projectId = 'e25bf625-73eb-47a8-9aae-3e74266b36ff';
        const project = await AppDataSource.getRepository(Project).findOne({ where: { id: projectId } });
        
        if (!project) { 
            console.log('Project not found'); 
            process.exit(1); 
        }
        
        console.log('Deploying for project:', project.name);
        console.log('Using Token Length:', process.env.CLOUDFLARE_API_TOKEN ? process.env.CLOUDFLARE_API_TOKEN.length : 'MISSING');
        
        // Create a dummy file to deploy
        const files = [{ path: 'index.html', content: '<html><body><h1>Deployed via Manual Script</h1><p>It works!</p></body></html>' }];
        
        const result = await deploymentService.createDeployment(projectId, 'travel-marketplace', files);
        console.log('Result:', JSON.stringify(result, null, 2));
        process.exit(0);
    } catch (error) {
        console.error(error);
        process.exit(1);
    }
}

main();

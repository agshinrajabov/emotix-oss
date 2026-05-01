
import { AppDataSource } from '../src/config/database';
import { Deliverable } from '../src/models/Deliverable';

async function checkDeliverables() {
  try {
    await AppDataSource.initialize();
    
    // Task ID found previously
    const taskId = '17828ebf-a270-492d-bc66-798d6b9b429d';
    
    const repo = AppDataSource.getRepository(Deliverable);
    const deliverables = await repo.find({ where: { taskId } });
    
    console.log(`Found ${deliverables.length} deliverables for task ${taskId}`);
    
    for (const d of deliverables) {
      console.log(`- [${d.type}] ${d.title}`);
      console.log('  Content Preview:', String(JSON.stringify(d.content)).substring(0, 200));
      
      // Check content content for url
      const contentStr = JSON.stringify(d.content);
      if (contentStr.includes('http')) {
        console.log('  >>> FOUND URL IN CONTENT?');
        // Simple regex to extract url
        const match = contentStr.match(/https?:\/\/[^\s"']+/);
        if (match) console.log('  Possible URL:', match[0]);
      }
    }
    
  } catch (err) {
    console.error(err);
  }
  process.exit(0);
}

checkDeliverables();

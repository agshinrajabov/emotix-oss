
import { AppDataSource } from '../src/config/database';
import { Task } from '../src/models/Task';

async function debugTaskResult() {
  try {
    await AppDataSource.initialize();
    
    const taskRepo = AppDataSource.getRepository(Task);
    const task = await taskRepo.findOne({ 
      where: { id: '17828ebf-a270-492d-bc66-798d6b9b429d' } 
    });
    
    if (task) {
      console.log(`Task Found: ${task.title}`);
      console.log(`Tool: ${task.requiredTool}`);
      console.log('RAW RESULT:');
      console.log('-----------------------------------');
      console.log(task.result);
      console.log('-----------------------------------');
      
      try {
        const json = JSON.parse(task.result);
        console.log('Parsed JSON keys:', Object.keys(json));
      } catch (e) {
        console.log('Parsing Error:', e.message);
      }
    } else {
      console.log('Task not found');
    }
    
  } catch (err) {
    console.error(err);
  }
  process.exit(0);
}

debugTaskResult();

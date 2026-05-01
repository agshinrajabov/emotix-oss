
import { AppDataSource } from '../src/config/database';
import { Task } from '../src/models/Task';

async function debugTaskMetadata() {
  try {
    await AppDataSource.initialize();
    
    const taskRepo = AppDataSource.getRepository(Task);
    const task = await taskRepo.findOne({ 
      where: { id: '17828ebf-a270-492d-bc66-798d6b9b429d' } 
    });
    
    if (task) {
      console.log('METADATA:');
      console.log(JSON.stringify(task.metadata, null, 2));
    }
    
  } catch (err) {
    console.error(err);
  }
  process.exit(0);
}

debugTaskMetadata();

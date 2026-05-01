
import 'reflect-metadata';
import { AppDataSource, initializeDatabase } from '../config/database';
import { Workspace } from '../models/Workspace';

const debug = async () => {
    try {
        await initializeDatabase();
        console.log("✅ DB Connected");

        const repo = AppDataSource.getRepository(Workspace);
        const workspaces = await repo.find();

        console.log(`🔍 Found ${workspaces.length} workspaces total`);

        for (const w of workspaces) {
            console.log(`\n🏢 Workspace: ${w.name} (${w.id})`);
            
            // Bypass TS checks for debug script
            const config: any = {
                enabled: true,
                cycleInterval: 0.05,
                poAgentId: 'system-agent',
                qualityThreshold: 80,
                safetyLimits: { 
                    maxCostPerDay: 100, 
                    maxConcurrentTasks: 5,
                    maxTasksPerDay: 20
                },
                notifications: {
                    email: true,
                    slack: false, 
                    inApp: true
                },
                learningEnabled: true,
                nextCycleAt: new Date(Date.now() - 1000) // 1 second ago
            };

            w.autonomousConfig = config;
            w.autonomousModeActive = true;
            
            await repo.save(w);
            console.log("✅ Saved! Enabled and reset.");
        }

        process.exit(0);
    } catch (e) {
        console.error("❌ Error:", e);
        process.exit(1);
    }
}

debug();

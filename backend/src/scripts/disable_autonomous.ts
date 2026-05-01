
import 'reflect-metadata';
import { AppDataSource, initializeDatabase } from '../config/database';
import { Workspace } from '../models/Workspace';

const disableAuto = async () => {
    try {
        await initializeDatabase();
        console.log("✅ DB Connected");

        const repo = AppDataSource.getRepository(Workspace);
        // Find ALL workspaces to be safe
        const workspaces = await repo.find();

        console.log(`🔍 Found ${workspaces.length} workspaces total`);

        for (const w of workspaces) {
            console.log(`\n🏢 Workspace: ${w.name} (${w.id})`);
            console.log(`CURRENT STATUS: active=${w.autonomousModeActive}`);
            
            if (w.autonomousModeActive) {
                console.log("🚫 FLAGGING AS DISABLED...");
                w.autonomousModeActive = false;
                
                if (w.autonomousConfig) {
                    w.autonomousConfig.enabled = false;
                    // Reset interval to default
                    w.autonomousConfig.cycleInterval = 2;
                }
                
                await repo.save(w);
                console.log("✅ Saved! DISABLED.");
            } else {
                console.log("ℹ️ Already disabled.");
            }
        }

        process.exit(0);
    } catch (e) {
        console.error("❌ Error:", e);
        process.exit(1);
    }
}

disableAuto();

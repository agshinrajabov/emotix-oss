import { AppDataSource } from '../config/database';
import { WorkflowTemplate } from '../models/WorkflowTemplate';
import { logger } from '../config/logger';

export const seedWorkflows = async () => {
    try {
        const templateRepo = AppDataSource.getRepository(WorkflowTemplate);

        // Check if templates exist
        const count = await templateRepo.count();
        if (count > 0) {
            logger.info('✅ Workflow templates already exist, skipping seed');
            return;
        }

        logger.info('🌱 Seeding default workflow templates...');

        const uxValuesFlow = new WorkflowTemplate();
        uxValuesFlow.name = 'UX Research → Design';
        uxValuesFlow.isActive = true;
        uxValuesFlow.nodes = [
            {
                id: '1',
                type: 'agent',
                agentRole: 'ux_researcher',
                position: { x: 100, y: 150 },
                taskTemplate: {
                    title: 'Conduct User Interviews',
                    description: 'Interview 5 potential users to understand their pain points regarding the current workflow solutions.',
                    toolHint: 'conduct_ai_interview'
                }
            },
            {
                id: '2',
                type: 'human_checkpoint',
                agentRole: 'human',
                position: { x: 400, y: 150 },
                isHumanCheckpoint: true,
                taskTemplate: {
                    title: 'Review Research Findings',
                    description: 'Review the interview summary and key insights before proceeding to design.'
                }
            },
            {
                id: '3',
                type: 'agent',
                agentRole: 'product_designer',
                position: { x: 700, y: 150 },
                taskTemplate: {
                    title: 'Create Low-Fi Wireframes',
                    description: 'Create low-fidelity wireframes based on the user research findings.',
                    toolHint: 'create_wireframe'
                }
            },
            {
                id: '4',
                type: 'agent',
                agentRole: 'head_of_ux',
                position: { x: 1000, y: 150 },
                taskTemplate: {
                    title: 'Final Design Review',
                    description: 'Review the wireframes against usability standards and project goals.'
                }
            }
        ];
        uxValuesFlow.edges = [
            { id: 'e1-2', source: '1', target: '2' },
            { id: 'e2-3', source: '2', target: '3' },
            { id: 'e3-4', source: '3', target: '4' }
        ];

        await templateRepo.save(uxValuesFlow);
        logger.info('✅ Default "UX Research → Design" template created');

        // Agile Sprint Flow
        const agileFlow = new WorkflowTemplate();
        agileFlow.name = 'Agile Feature Sprint';
        agileFlow.isActive = true;
        agileFlow.nodes = [
            {
                id: '1',
                type: 'agent',
                agentRole: 'product_owner',
                position: { x: 100, y: 100 },
                taskTemplate: {
                    title: 'Write User Stories',
                    description: 'Define user stories and acceptance criteria for the new feature.'
                }
            },
            {
                id: '2',
                type: 'agent',
                agentRole: 'tech_lead',
                position: { x: 400, y: 100 },
                taskTemplate: {
                    title: 'Technical Feasibility Check',
                    description: 'Analyze the technical feasibility and architectural implications.'
                }
            },
            {
                id: '3',
                type: 'agent',
                agentRole: 'frontend_dev',
                position: { x: 700, y: 50 },
                taskTemplate: {
                    title: 'Implement UI Component',
                    description: 'Build the frontend components based on requirements.'
                }
            },
            {
                id: '4',
                type: 'agent',
                agentRole: 'backend_dev',
                position: { x: 700, y: 200 },
                taskTemplate: {
                    title: 'Implement API Endpoint',
                    description: 'Develop the backend API endpoints to support the feature.'
                }
            },
            {
                id: '5',
                type: 'agent',
                agentRole: 'qa_engineer',
                position: { x: 1000, y: 100 },
                taskTemplate: {
                    title: 'Integration Testing',
                    description: 'Verify end-to-end functionality.'
                }
            }
        ];
        agileFlow.edges = [
            { id: 'e1-2', source: '1', target: '2' },
            { id: 'e2-3', source: '2', target: '3' },
            { id: 'e2-4', source: '2', target: '4' },
            { id: 'e3-5', source: '3', target: '5' },
            { id: 'e4-5', source: '4', target: '5' }
        ];

        await templateRepo.save(agileFlow);
        logger.info('✅ Default "Agile Feature Sprint" template created');

    } catch (error) {
        logger.error('❌ Failed to seed workflow templates', { error });
    }
};

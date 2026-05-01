import { MigrationInterface, QueryRunner } from 'typeorm';

export class Add005RetentionEngineEntities1771000000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1. Create landing_page_analytics table
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "landing_page_analytics" (
        "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "deploymentId" uuid NOT NULL,
        "date" DATE NOT NULL,
        "visitorCount" integer NOT NULL DEFAULT 0,
        "uniqueVisitorCount" integer NOT NULL DEFAULT 0,
        "signupCount" integer NOT NULL DEFAULT 0,
        "bounceRate" decimal(5,4) NOT NULL DEFAULT 0,
        "avgTimeOnPageSeconds" integer NOT NULL DEFAULT 0,
        "referralSources" jsonb NOT NULL DEFAULT '{}',
        "deviceBreakdown" jsonb,
        "topCountries" jsonb,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "FK_landing_page_analytics_deployment" FOREIGN KEY ("deploymentId")
          REFERENCES "project_deployments"("id") ON DELETE CASCADE
      )
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX "IDX_landing_page_analytics_deployment_date"
        ON "landing_page_analytics" ("deploymentId", "date")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_landing_page_analytics_deployment"
        ON "landing_page_analytics" ("deploymentId")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_landing_page_analytics_date"
        ON "landing_page_analytics" ("date")
    `);

    // 2. Create competitor_alerts table
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "competitor_alerts" (
        "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "projectId" uuid NOT NULL,
        "pulseId" uuid,
        "pulseInsightId" varchar,
        "competitorName" varchar(255) NOT NULL,
        "competitorUrl" varchar(255),
        "changeType" varchar(50) NOT NULL,
        "significance" varchar(20) NOT NULL,
        "title" text NOT NULL,
        "description" text NOT NULL,
        "sourceUrl" varchar(2048),
        "additionalSources" jsonb,
        "status" varchar(20) NOT NULL DEFAULT 'new',
        "detectedAt" TIMESTAMP NOT NULL,
        "viewedAt" TIMESTAMP,
        "acknowledgedAt" TIMESTAMP,
        "aiMetadata" jsonb,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "FK_competitor_alerts_project" FOREIGN KEY ("projectId")
          REFERENCES "projects"("id") ON DELETE CASCADE
      )
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_competitor_alerts_project_detected"
        ON "competitor_alerts" ("projectId", "detectedAt")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_competitor_alerts_significance"
        ON "competitor_alerts" ("significance")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_competitor_alerts_status"
        ON "competitor_alerts" ("status")
    `);

    // 3. Create validation_iterations table
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "validation_iterations" (
        "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "projectId" uuid NOT NULL,
        "iterationNumber" integer NOT NULL,
        "ideaDescription" text NOT NULL,
        "status" varchar(20) NOT NULL DEFAULT 'running',
        "deliverableIds" jsonb NOT NULL DEFAULT '[]',
        "taskIds" jsonb NOT NULL DEFAULT '[]',
        "summary" jsonb,
        "generationMeta" jsonb,
        "completedAt" TIMESTAMP,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "FK_validation_iterations_project" FOREIGN KEY ("projectId")
          REFERENCES "projects"("id") ON DELETE CASCADE
      )
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX "IDX_validation_iterations_project_number"
        ON "validation_iterations" ("projectId", "iterationNumber")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_validation_iterations_project_created"
        ON "validation_iterations" ("projectId", "createdAt")
    `);

    // 4. Create email_sequences table
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "email_sequences" (
        "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "userId" uuid NOT NULL,
        "projectId" uuid NOT NULL,
        "sequenceType" varchar(30) NOT NULL,
        "currentStep" integer NOT NULL DEFAULT 0,
        "totalSteps" integer NOT NULL DEFAULT 4,
        "nextScheduledSendAt" TIMESTAMP,
        "status" varchar(20) NOT NULL DEFAULT 'active',
        "stepHistory" jsonb NOT NULL DEFAULT '[]',
        "engagementStats" jsonb NOT NULL DEFAULT '{"sent":0,"opened":0,"clicked":0,"bounced":0}',
        "startedAt" TIMESTAMP,
        "completedAt" TIMESTAMP,
        "optedOutAt" TIMESTAMP,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "FK_email_sequences_user" FOREIGN KEY ("userId")
          REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_email_sequences_project" FOREIGN KEY ("projectId")
          REFERENCES "projects"("id") ON DELETE CASCADE
      )
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX "IDX_email_sequences_user_project_type"
        ON "email_sequences" ("userId", "projectId", "sequenceType")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_email_sequences_status_next"
        ON "email_sequences" ("status", "nextScheduledSendAt")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_email_sequences_user"
        ON "email_sequences" ("userId")
    `);

    // 5. Create interview_guides table
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "interview_guides" (
        "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "projectId" uuid NOT NULL,
        "personaDeliverableId" uuid,
        "title" varchar(255) NOT NULL,
        "description" text,
        "personaTarget" varchar(255),
        "questions" jsonb NOT NULL DEFAULT '[]',
        "estimatedDurationMinutes" integer NOT NULL DEFAULT 30,
        "interviewType" varchar(50) NOT NULL DEFAULT 'user_interview',
        "status" varchar(20) NOT NULL DEFAULT 'draft',
        "generationMeta" jsonb,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "FK_interview_guides_project" FOREIGN KEY ("projectId")
          REFERENCES "projects"("id") ON DELETE CASCADE
      )
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_interview_guides_project"
        ON "interview_guides" ("projectId")
    `);

    // 6. ALTER project_deployments — add 4 analytics columns
    await queryRunner.query(`
      ALTER TABLE "project_deployments"
        ADD COLUMN IF NOT EXISTS "analyticsEnabled" boolean NOT NULL DEFAULT false,
        ADD COLUMN IF NOT EXISTS "trackingScriptVersion" varchar(20),
        ADD COLUMN IF NOT EXISTS "totalLifetimeVisitors" integer NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS "totalLifetimeSignups" integer NOT NULL DEFAULT 0
    `);

    // 7. ALTER users — add 3 email opt-out columns
    await queryRunner.query(`
      ALTER TABLE "users"
        ADD COLUMN IF NOT EXISTS "emailSequenceOptOut" boolean NOT NULL DEFAULT false,
        ADD COLUMN IF NOT EXISTS "weeklyDigestOptOut" boolean NOT NULL DEFAULT false,
        ADD COLUMN IF NOT EXISTS "competitorAlertsOptOut" boolean NOT NULL DEFAULT false
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Drop new columns from existing tables
    await queryRunner.query(`
      ALTER TABLE "users"
        DROP COLUMN IF EXISTS "emailSequenceOptOut",
        DROP COLUMN IF EXISTS "weeklyDigestOptOut",
        DROP COLUMN IF EXISTS "competitorAlertsOptOut"
    `);

    await queryRunner.query(`
      ALTER TABLE "project_deployments"
        DROP COLUMN IF EXISTS "analyticsEnabled",
        DROP COLUMN IF EXISTS "trackingScriptVersion",
        DROP COLUMN IF EXISTS "totalLifetimeVisitors",
        DROP COLUMN IF EXISTS "totalLifetimeSignups"
    `);

    // Drop new tables in reverse order
    await queryRunner.query(`DROP TABLE IF EXISTS "interview_guides"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "email_sequences"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "validation_iterations"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "competitor_alerts"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "landing_page_analytics"`);
  }
}

import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateBlogCms1772500000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1. blog_authors
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "blog_authors" (
        "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "name" varchar(100) NOT NULL,
        "slug" varchar(100) NOT NULL,
        "bio" varchar(300),
        "avatarUrl" varchar(500),
        "xHandle" varchar(100),
        "linkedinUrl" varchar(500),
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_blog_authors_slug" UNIQUE ("slug")
      )
    `);

    // 2. blog_categories
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "blog_categories" (
        "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "name" varchar(100) NOT NULL,
        "slug" varchar(100) NOT NULL,
        "description" text,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_blog_categories_name" UNIQUE ("name"),
        CONSTRAINT "UQ_blog_categories_slug" UNIQUE ("slug")
      )
    `);

    // 3. blog_tags
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "blog_tags" (
        "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "name" varchar(100) NOT NULL,
        "slug" varchar(100) NOT NULL,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_blog_tags_name" UNIQUE ("name"),
        CONSTRAINT "UQ_blog_tags_slug" UNIQUE ("slug")
      )
    `);

    // 4. blog_posts
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "blog_posts" (
        "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "title" varchar(255) NOT NULL,
        "slug" varchar(255) NOT NULL,
        "content" text NOT NULL DEFAULT '',
        "excerpt" text,
        "coverImageUrl" varchar(500),
        "coverImageAlt" varchar(255),
        "status" varchar(20) NOT NULL DEFAULT 'draft',
        "publishedAt" TIMESTAMPTZ,
        "scheduledAt" TIMESTAMPTZ,
        "scheduledJobId" varchar(100),
        "authorId" uuid,
        "categoryId" uuid,
        "wordCount" int NOT NULL DEFAULT 0,
        "readingTimeMinutes" int NOT NULL DEFAULT 1,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_blog_posts_slug" UNIQUE ("slug"),
        CONSTRAINT "FK_blog_posts_author"
          FOREIGN KEY ("authorId") REFERENCES "blog_authors" ("id") ON DELETE SET NULL,
        CONSTRAINT "FK_blog_posts_category"
          FOREIGN KEY ("categoryId") REFERENCES "blog_categories" ("id") ON DELETE SET NULL
      )
    `);

    // 5. blog_seo_meta
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "blog_seo_meta" (
        "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "postId" uuid NOT NULL,
        "metaTitle" varchar(70),
        "metaDescription" varchar(160),
        "focusKeyphrase" varchar(100),
        "canonicalUrl" varchar(500),
        "robotsDirective" varchar(50) NOT NULL DEFAULT 'index,follow',
        "ogTitle" varchar(70),
        "ogDescription" varchar(200),
        "ogImageUrl" varchar(500),
        "seoScore" int NOT NULL DEFAULT 0,
        "aeoScore" int NOT NULL DEFAULT 0,
        "conciseAnswer" varchar(300),
        "aiSummary" varchar(500),
        "primaryQuestion" varchar(255),
        "faqEntries" jsonb NOT NULL DEFAULT '[]',
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_blog_seo_meta_post_id" UNIQUE ("postId"),
        CONSTRAINT "FK_blog_seo_meta_post"
          FOREIGN KEY ("postId") REFERENCES "blog_posts" ("id") ON DELETE CASCADE
      )
    `);

    // 6. blog_post_tags
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "blog_post_tags" (
        "postId" uuid NOT NULL,
        "tagId" uuid NOT NULL,
        CONSTRAINT "PK_blog_post_tags" PRIMARY KEY ("postId", "tagId"),
        CONSTRAINT "FK_blog_post_tags_post"
          FOREIGN KEY ("postId") REFERENCES "blog_posts" ("id") ON DELETE CASCADE,
        CONSTRAINT "FK_blog_post_tags_tag"
          FOREIGN KEY ("tagId") REFERENCES "blog_tags" ("id") ON DELETE CASCADE
      )
    `);

    // 7. blog_slug_redirects
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "blog_slug_redirects" (
        "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "oldSlug" varchar(255) NOT NULL,
        "newSlug" varchar(255) NOT NULL,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now()
      )
    `);

    // Indexes for blog_posts
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "IDX_blog_posts_slug"
        ON "blog_posts" ("slug")
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_blog_posts_status"
        ON "blog_posts" ("status")
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_blog_posts_published_at"
        ON "blog_posts" ("publishedAt" DESC)
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_blog_posts_category_id"
        ON "blog_posts" ("categoryId")
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_blog_posts_author_id"
        ON "blog_posts" ("authorId")
    `);

    // Indexes for blog_seo_meta
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "IDX_blog_seo_meta_post_id"
        ON "blog_seo_meta" ("postId")
    `);

    // Index for blog_slug_redirects
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "IDX_blog_slug_redirects_old_slug"
        ON "blog_slug_redirects" ("oldSlug")
    `);

    // Seed: Uncategorized category
    await queryRunner.query(`
      INSERT INTO "blog_categories" ("id", "name", "slug", "description", "createdAt", "updatedAt")
      VALUES (
        '00000000-0000-0000-0000-000000000001',
        'Uncategorized',
        'uncategorized',
        NULL,
        now(),
        now()
      )
      ON CONFLICT DO NOTHING
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Drop indexes
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_blog_slug_redirects_old_slug"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_blog_seo_meta_post_id"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_blog_posts_author_id"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_blog_posts_category_id"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_blog_posts_published_at"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_blog_posts_status"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_blog_posts_slug"`);

    // Drop tables in reverse dependency order
    await queryRunner.query(`DROP TABLE IF EXISTS "blog_post_tags"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "blog_slug_redirects"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "blog_seo_meta"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "blog_posts"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "blog_tags"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "blog_categories"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "blog_authors"`);
  }
}

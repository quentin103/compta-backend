-- CreateTable
CREATE TABLE "inbox" (
    "user_id" UUID NOT NULL,
    "id" TEXT NOT NULL,
    "rev" BIGINT NOT NULL,
    "source" TEXT,
    "title" TEXT,
    "text" TEXT,
    "time" TIMESTAMPTZ(3),
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "inbox_pkey" PRIMARY KEY ("user_id","id")
);

-- CreateTable
CREATE TABLE "meta" (
    "user_id" UUID NOT NULL,
    "id" TEXT NOT NULL,
    "rev" BIGINT NOT NULL,
    "k" TEXT NOT NULL,
    "v" TEXT,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "meta_pkey" PRIMARY KEY ("user_id","id")
);

-- CreateIndex
CREATE INDEX "inbox_user_id_rev_idx" ON "inbox"("user_id", "rev");

-- CreateIndex
CREATE INDEX "meta_user_id_rev_idx" ON "meta"("user_id", "rev");

-- AddForeignKey
ALTER TABLE "inbox" ADD CONSTRAINT "inbox_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "meta" ADD CONSTRAINT "meta_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

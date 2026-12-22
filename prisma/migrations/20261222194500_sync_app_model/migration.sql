-- DropTable
DROP TABLE "wallets";
DROP TABLE "categories";
DROP TABLE "operations";
DROP TABLE "budgets";
DROP TABLE "loans";
DROP TABLE "savings";
DROP TABLE "clients";
DROP TABLE "invoices";
DROP TABLE "invoice_items";

-- CreateTable
CREATE TABLE "ops" (
    "user_id" UUID NOT NULL,
    "id" TEXT NOT NULL,
    "rev" BIGINT NOT NULL,
    "space" TEXT NOT NULL,
    "income" BOOLEAN NOT NULL,
    "amount" BIGINT NOT NULL,
    "category" TEXT,
    "label" TEXT,
    "date" TIMESTAMPTZ(3) NOT NULL,
    "source" TEXT,
    "wallet" TEXT,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "ops_pkey" PRIMARY KEY ("user_id","id")
);

-- CreateTable
CREATE TABLE "budgets" (
    "user_id" UUID NOT NULL,
    "id" TEXT NOT NULL,
    "rev" BIGINT NOT NULL,
    "space" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "cap" BIGINT NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "budgets_pkey" PRIMARY KEY ("user_id","id")
);

-- CreateTable
CREATE TABLE "categories" (
    "user_id" UUID NOT NULL,
    "id" TEXT NOT NULL,
    "rev" BIGINT NOT NULL,
    "space" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "categories_pkey" PRIMARY KEY ("user_id","id")
);

-- CreateTable
CREATE TABLE "invoices" (
    "user_id" UUID NOT NULL,
    "id" TEXT NOT NULL,
    "rev" BIGINT NOT NULL,
    "number" TEXT,
    "client" TEXT,
    "title" TEXT,
    "amount" BIGINT NOT NULL,
    "issued" TIMESTAMPTZ(3),
    "due" TIMESTAMPTZ(3),
    "paid_on" TIMESTAMPTZ(3),
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "invoices_pkey" PRIMARY KEY ("user_id","id")
);

-- CreateTable
CREATE TABLE "wallets" (
    "user_id" UUID NOT NULL,
    "id" TEXT NOT NULL,
    "rev" BIGINT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" TEXT,
    "opening" BIGINT NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "wallets_pkey" PRIMARY KEY ("user_id","id")
);

-- CreateTable
CREATE TABLE "transfers" (
    "user_id" UUID NOT NULL,
    "id" TEXT NOT NULL,
    "rev" BIGINT NOT NULL,
    "src" TEXT NOT NULL,
    "dst" TEXT NOT NULL,
    "amount" BIGINT NOT NULL,
    "date" TIMESTAMPTZ(3) NOT NULL,
    "fee_op" TEXT,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "transfers_pkey" PRIMARY KEY ("user_id","id")
);

-- CreateTable
CREATE TABLE "loans" (
    "user_id" UUID NOT NULL,
    "id" TEXT NOT NULL,
    "rev" BIGINT NOT NULL,
    "given" BOOLEAN NOT NULL,
    "person" TEXT,
    "amount" BIGINT NOT NULL,
    "date" TIMESTAMPTZ(3) NOT NULL,
    "due" TIMESTAMPTZ(3),
    "note" TEXT,
    "wallet" TEXT,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "loans_pkey" PRIMARY KEY ("user_id","id")
);

-- CreateTable
CREATE TABLE "loan_payments" (
    "user_id" UUID NOT NULL,
    "id" TEXT NOT NULL,
    "rev" BIGINT NOT NULL,
    "loan" TEXT NOT NULL,
    "amount" BIGINT NOT NULL,
    "date" TIMESTAMPTZ(3) NOT NULL,
    "wallet" TEXT,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "loan_payments_pkey" PRIMARY KEY ("user_id","id")
);

-- CreateTable
CREATE TABLE "goals" (
    "user_id" UUID NOT NULL,
    "id" TEXT NOT NULL,
    "rev" BIGINT NOT NULL,
    "name" TEXT NOT NULL,
    "target" BIGINT NOT NULL,
    "deadline" TIMESTAMPTZ(3),
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "goals_pkey" PRIMARY KEY ("user_id","id")
);

-- CreateTable
CREATE TABLE "goal_moves" (
    "user_id" UUID NOT NULL,
    "id" TEXT NOT NULL,
    "rev" BIGINT NOT NULL,
    "goal" TEXT NOT NULL,
    "amount" BIGINT NOT NULL,
    "date" TIMESTAMPTZ(3) NOT NULL,
    "wallet" TEXT,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "goal_moves_pkey" PRIMARY KEY ("user_id","id")
);

-- CreateIndex
CREATE INDEX "ops_user_id_rev_idx" ON "ops"("user_id", "rev");

-- CreateIndex
CREATE INDEX "budgets_user_id_rev_idx" ON "budgets"("user_id", "rev");

-- CreateIndex
CREATE INDEX "categories_user_id_rev_idx" ON "categories"("user_id", "rev");

-- CreateIndex
CREATE INDEX "invoices_user_id_rev_idx" ON "invoices"("user_id", "rev");

-- CreateIndex
CREATE INDEX "wallets_user_id_rev_idx" ON "wallets"("user_id", "rev");

-- CreateIndex
CREATE INDEX "transfers_user_id_rev_idx" ON "transfers"("user_id", "rev");

-- CreateIndex
CREATE INDEX "loans_user_id_rev_idx" ON "loans"("user_id", "rev");

-- CreateIndex
CREATE INDEX "loan_payments_user_id_rev_idx" ON "loan_payments"("user_id", "rev");

-- CreateIndex
CREATE INDEX "goals_user_id_rev_idx" ON "goals"("user_id", "rev");

-- CreateIndex
CREATE INDEX "goal_moves_user_id_rev_idx" ON "goal_moves"("user_id", "rev");

-- AddForeignKey
ALTER TABLE "ops" ADD CONSTRAINT "ops_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "budgets" ADD CONSTRAINT "budgets_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "categories" ADD CONSTRAINT "categories_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wallets" ADD CONSTRAINT "wallets_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transfers" ADD CONSTRAINT "transfers_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "loans" ADD CONSTRAINT "loans_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "loan_payments" ADD CONSTRAINT "loan_payments_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "goals" ADD CONSTRAINT "goals_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "goal_moves" ADD CONSTRAINT "goal_moves_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

import type { Prisma } from '../generated/prisma/client.js';
import {
  BudgetRowDto,
  CategoryRowDto,
  GoalMoveRowDto,
  GoalRowDto,
  InboxRowDto,
  InvoiceRowDto,
  LoanPaymentRowDto,
  LoanRowDto,
  MetaRowDto,
  OpRowDto,
  TransferRowDto,
  WalletRowDto,
  type SyncRowDto,
} from './dto/rows.dto.js';

/** Le sous-ensemble de Prisma dont la synchronisation a besoin, commun à toutes les tables. */
export interface SyncDelegate {
  findMany(args: {
    where: Record<string, unknown>;
    orderBy?: Record<string, 'asc' | 'desc'>;
    take?: number;
    select?: Record<string, true>;
  }): Promise<Record<string, any>[]>;
  createMany(args: { data: Record<string, unknown>[] }): Promise<unknown>;
  update(args: {
    where: { userId_id: { userId: string; id: string } };
    data: Record<string, unknown>;
    select: { id: true };
  }): Promise<unknown>;
}

export type SyncDb = Prisma.TransactionClient;

/**
 * Comment une colonne passe du fil (les types de SQLite) à la base :
 * - `text` : chaîne, telle quelle ;
 * - `int` : entier ↔ BIGINT ;
 * - `bool` : 0 ou 1 ↔ BOOLEAN ;
 * - `ms` : millisecondes depuis epoch ↔ TIMESTAMPTZ.
 */
export type ColumnType = 'text' | 'int' | 'bool' | 'ms';

export interface SyncTable {
  /** Le nom de la table, le même que dans le SQLite du téléphone. */
  name: SyncTableName;
  dto: new () => SyncRowDto;
  /** Les colonnes de la table SQLite, hors `id`, `updatedAt` et `deletedAt`. */
  columns: Record<string, ColumnType>;
  /**
   * Les colonnes qui forment la clé primaire dans SQLite, quand ce n'est pas
   * `id` : le serveur en tire son propre `id` (« space:category »).
   */
  key?: string[];
  delegate(db: SyncDb): SyncDelegate;
  /** Règle entre champs, après la validation champ par champ. Renvoie le message d'erreur. */
  check?(row: any): string | undefined;
}

export const SYNC_TABLE_NAMES = [
  'wallets',
  'categories',
  'ops',
  'budgets',
  'transfers',
  'invoices',
  'loans',
  'loan_payments',
  'goals',
  'goal_moves',
  'inbox',
  'meta',
] as const;
export type SyncTableName = (typeof SYNC_TABLE_NAMES)[number];

const delegate = (pick: (db: SyncDb) => unknown) => (db: SyncDb) =>
  pick(db) as SyncDelegate;

export const SYNC_TABLES: SyncTable[] = [
  {
    name: 'wallets',
    dto: WalletRowDto,
    columns: { name: 'text', kind: 'text', opening: 'int' },
    delegate: delegate((db) => db.wallet),
  },
  {
    name: 'categories',
    dto: CategoryRowDto,
    columns: { space: 'text', name: 'text' },
    key: ['space', 'name'],
    delegate: delegate((db) => db.category),
  },
  {
    name: 'ops',
    dto: OpRowDto,
    columns: {
      space: 'text',
      income: 'bool',
      amount: 'int',
      category: 'text',
      label: 'text',
      date: 'ms',
      source: 'text',
      wallet: 'text',
    },
    delegate: delegate((db) => db.op),
  },
  {
    name: 'budgets',
    dto: BudgetRowDto,
    columns: { space: 'text', category: 'text', cap: 'int' },
    key: ['space', 'category'],
    delegate: delegate((db) => db.budget),
  },
  {
    name: 'transfers',
    dto: TransferRowDto,
    columns: {
      src: 'text',
      dst: 'text',
      amount: 'int',
      date: 'ms',
      feeOp: 'text',
    },
    delegate: delegate((db) => db.transfer),
    check: (row: TransferRowDto) =>
      row.src === row.dst
        ? 'dst doit être un autre portefeuille que src'
        : undefined,
  },
  {
    name: 'invoices',
    dto: InvoiceRowDto,
    columns: {
      number: 'text',
      client: 'text',
      title: 'text',
      amount: 'int',
      issued: 'ms',
      due: 'ms',
      paidOn: 'ms',
    },
    delegate: delegate((db) => db.invoice),
  },
  {
    name: 'loans',
    dto: LoanRowDto,
    columns: {
      given: 'bool',
      person: 'text',
      amount: 'int',
      date: 'ms',
      due: 'ms',
      note: 'text',
      wallet: 'text',
    },
    delegate: delegate((db) => db.loan),
  },
  {
    name: 'loan_payments',
    dto: LoanPaymentRowDto,
    columns: { loan: 'text', amount: 'int', date: 'ms', wallet: 'text' },
    delegate: delegate((db) => db.loanPayment),
  },
  {
    name: 'goals',
    dto: GoalRowDto,
    columns: { name: 'text', target: 'int', deadline: 'ms' },
    delegate: delegate((db) => db.goal),
  },
  {
    name: 'goal_moves',
    dto: GoalMoveRowDto,
    columns: { goal: 'text', amount: 'int', date: 'ms', wallet: 'text' },
    delegate: delegate((db) => db.goalMove),
  },
  {
    name: 'inbox',
    dto: InboxRowDto,
    columns: { source: 'text', title: 'text', text: 'text', time: 'ms' },
    delegate: delegate((db) => db.inbox),
  },
  {
    name: 'meta',
    dto: MetaRowDto,
    columns: { k: 'text', v: 'text' },
    key: ['k'],
    delegate: delegate((db) => db.meta),
  },
];

import { db, type Tx } from "./db.ts";

export function withActor<T>(_actor: string, work: (tx: Tx) => Promise<T>): Promise<T> {
  return db.transaction(work);
}

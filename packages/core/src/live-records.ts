// One rule for reading saved customers and cars, so the customer app, the Team app and Office always show the same ones:
// the id is the record's own, and a deleted or archived one is not there.
type Doc = { id: string; data: () => unknown };
export const recordOf = <T>(d: Doc): T => ({ ...(d.data() as object), id: d.id }) as T;
export const liveRecords = <T extends { deletedAt?: string | null }>(docs: readonly Doc[]): T[] => docs.map((d) => recordOf<T>(d)).filter((r) => !r.deletedAt);

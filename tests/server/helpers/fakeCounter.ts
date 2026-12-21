/**
 * An in-memory stand-in for the Counter model (server/models/Counter.ts):
 * just the calls services/records/workOrderSerials.ts makes (findById,
 * findOneAndUpdate and updateOne with $inc / $max / $set, a { state } filter
 * and upsert). Returns the documents, so a test can look at or set them.
 */
type Rec = Record<string, any>;

export function fakeCounter(Counter: any): Map<string, Rec> {
    const docs = new Map<string, Rec>();
    const lean = (value: () => unknown): any => ({ lean: async () => value(), then: (ok: any, bad: any) => Promise.resolve(value()).then(ok, bad) });
    const matches = (doc: Rec | undefined, filter: Rec) => !!doc && Object.entries(filter).every(([k, v]) => k === "_id" || doc[k] === v);
    const apply = (filter: Rec, update: Rec, upsert: boolean): Rec | null => {
        let doc = docs.get(filter._id);
        if (!matches(doc, filter)) {
            if (!upsert || doc) return null;
            doc = { _id: filter._id };
            docs.set(filter._id, doc);
        }
        for (const [k, v] of Object.entries(update.$inc ?? {})) doc![k] = (doc![k] ?? 0) + (v as number);
        for (const [k, v] of Object.entries(update.$max ?? {})) doc![k] = doc![k] === undefined ? v : Math.max(doc![k], v as number);
        Object.assign(doc!, update.$set ?? {});
        return structuredClone(doc!);
    };
    Counter.findById = (id: string) => lean(() => (docs.has(id) ? structuredClone(docs.get(id)) : null));
    Counter.findOneAndUpdate = (filter: Rec, update: Rec, options: Rec = {}) => lean(() => apply(filter, update, !!options.upsert));
    Counter.updateOne = async (filter: Rec, update: Rec, options: Rec = {}) => ({ modifiedCount: apply(filter, update, !!options.upsert) ? 1 : 0 });
    return docs;
}

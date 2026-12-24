import {it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
it('invoice download/share use the same horizontal action container without changing handlers',()=>{const s=readFileSync(new URL('../app/(tabs)/bookings/invoice.tsx',import.meta.url),'utf8');expect(s).toContain('testID="invoice-actions" style={{flexDirection:"row",alignItems:"center",gap:12,flexWrap:"wrap"}}');expect(s).toContain('"Download PDF"');expect(s).toContain('downloadInvoiceWeb(');expect(s).toContain('label="Share"');});

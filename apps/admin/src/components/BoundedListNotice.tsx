/** Scope stays visible: loaded records are not the full history or ledger. One quiet line, not a box above the work. */
export function BoundedListNotice({kind,limit,onMore}:{kind:'bookings'|'payments';limit:number;onMore?:(()=>void)|undefined}){
 const booking=kind==='bookings';
 return <aside role="note" className="ax-feed-scope-line" aria-label="Loaded view limits">
  <p><strong>Up to {limit} {kind}</strong>, {booking?'newest scheduled slot first':'newest created first'}. {booking?'Counts, filters & search':'Filters & figures'}: Loaded {kind} only. {booking?'Full history':'Full ledger & historical balance'}: Not included in this view.</p>
  {onMore?<button type="button" className="ax-button" onClick={onMore}>Load older {kind}</button>:null}
 </aside>;
}

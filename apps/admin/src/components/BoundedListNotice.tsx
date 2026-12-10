/** End of a long list: a "Load older" button when more records may exist. Shows nothing otherwise. */
export function BoundedListNotice({kind,onMore}:{kind:'bookings'|'payments';limit?:number;onMore?:(()=>void)|undefined}){
 if(!onMore) return null;
 return <div className="ax-feed-more"><button type="button" className="ax-button" onClick={onMore}>Load older {kind}</button></div>;
}

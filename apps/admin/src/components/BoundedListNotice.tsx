/** End of a long list: a "Load older" button when more records may exist. Shows nothing otherwise. */
export function BoundedListNotice({kind,onMore}:{kind:'bookings'|'payments';limit?:number;onMore?:(()=>void)|undefined}){
 if(!onMore) return null;
 return <div className="of-soft"><button type="button" className="of-btn" onClick={onMore}>Load older {kind}</button></div>;
}

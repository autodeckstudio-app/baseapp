import rows from './service-presentation.json';
type Source={id?:string;name?:string;description?:string|null};
export function reviewedPresentation(s:Source){
 const row=rows.find(r=>r.id===s.id);
 // New catalogue wording must not silently inherit an older reviewed promise.
 return row && (s.description??'').trim()===row.source_description.trim() ? row : undefined;
}
// A bracketed aside ("Interior vacuum (no stain cleaning)") qualifies an inclusion; it does not make the line a limit.
export const isScopeLimit=(line:string)=>/\b(?:no|not|does not|do not|only for|requires|separate|excluded|excludes|subject to|if approved)\b/i.test(line.replace(/\([^)]*\)/g,''));
export function presentationScope(s:Source){
 const row=reviewedPresentation(s);
 if(row)return {included:row.offer_points,limits:row.scope_notes,summary:row.short_description};
 const lines=(s.description??'').split(/\n+/).map(x=>x.replace(/^\s*[-•]\s*/, '').trim()).filter(Boolean);
 const included:string[]=[],limits:string[]=[];
 for(const line of lines){
  if(isScopeLimit(line)){limits.push(line);continue}
  // "Interior vacuum (no stain cleaning)": the inclusion stays included, the bracketed exclusion becomes its own limit.
  const asides=[...line.matchAll(/\(([^)]*)\)/g)].filter(m=>isScopeLimit(m[1]!));
  const main=asides.reduce((t,m)=>t.replace(m[0],''),line).replace(/\s{2,}/g,' ').trim();
  if(main)included.push(main);
  for(const m of asides)limits.push(m[1]!.trim().replace(/^./,c=>c.toUpperCase()));
 }
 return {included,limits,summary:included[0]??''};
}
export function presentationCare(s:Source){
 const row=reviewedPresentation(s);
 // Reviewed benefit/aftercare notes replace raw scope limits in Good to know.
 if(row&&Array.isArray((row as {care_notes?:string[]}).care_notes)&&(row as {care_notes?:string[]}).care_notes!.length)return (row as {care_notes?:string[]}).care_notes!;
 return presentationScope(s).limits;
}
/** True when Good to know holds reviewed tips; false when it falls back to the service's exclusions. */
export function presentationCareIsTips(s:Source){const row=reviewedPresentation(s);return !!(row&&Array.isArray((row as {care_notes?:string[]}).care_notes)&&(row as {care_notes?:string[]}).care_notes!.length)}
export const presentationTitle=(s:Source)=>reviewedPresentation(s)?.proposed_title??s.name??'';
export const presentationSummary=(s:Source)=>presentationScope(s).summary;

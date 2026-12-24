import React from 'react';
import {keramikSpecs,keramikSpecRows} from './keramik-specs';
export function KeramikComparisonRows({services}:{services:readonly {id:string}[]}){if(!services.some(s=>keramikSpecs(s.id)))return null;return <>{keramikSpecRows.map(row=><tr key={row.key} data-comparison-row={'keramik-'+row.key}><th scope="row">{row.label}</th>{[0,1].map(slot=><td key={slot}>{keramikSpecs(services[slot]?.id??'')?.[row.key]??null}</td>)}</tr>)}</>}

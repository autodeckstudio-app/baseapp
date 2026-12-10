import React from 'react';
import {createRoot} from 'react-dom/client';
import Estimates from '../../../apps/studio/src/app/(tabs)/estimates';
createRoot(document.getElementById('root')!).render(<div style={{width:Number(new URLSearchParams(location.search).get('w')??430),margin:'0 auto',background:'#20252C',minHeight:900}}><div style={{padding:12,font:'12px sans-serif',color:'#EC8638',background:'#18181c'}}>LOCAL DESIGN PREVIEW · SYNTHETIC ESTIMATES · NO ACCOUNT OR WRITES</div><Estimates/></div>);

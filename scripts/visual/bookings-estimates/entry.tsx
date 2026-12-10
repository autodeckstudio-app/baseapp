import React from 'react';
import {createRoot} from 'react-dom/client';
import {ExperienceThemeProvider} from '../../../packages/ui/src/native/ThemeContext';
import BookingsScreen from '../../../apps/customer/src/app/(tabs)/bookings/index';

const q = new URLSearchParams(location.search);
const theme = q.has('light') ? 'light' : 'night';
const width = Number(q.get('w') ?? 390);

createRoot(document.getElementById('root')!).render(
  <ExperienceThemeProvider name={theme}>
    <div style={{padding:12,font:'12px sans-serif',color:'#EC8638',background:'#18181c'}}>
      LOCAL DESIGN PREVIEW · SYNTHETIC BOOKINGS AND ESTIMATES · NO ACCOUNT OR WRITES
    </div>
    <div style={{width,maxWidth:'100%',margin:'0 auto',background:theme==='light'?'#FAF8F5':'#20252C',minHeight:844}}>
      <BookingsScreen />
    </div>
  </ExperienceThemeProvider>,
);

import{invoiceServiceLabel}from'@autodeck/core';
import PDFDocument from 'pdfkit';import{join}from'node:path';import{amountInWords}from'./invoice-amount-words.js';
type Snapshot={invoiceNumber:string;issuedAt?:string|null;status:string;issuerSnapshot?:{tradeName:string;address:string;phone:string}|null;customerSnapshot?:{name:string;phone?:string|null}|null;vehicleSnapshot?:{make:string|null;model:string|null;registrationNumber:string|null}|null;lineItems:{description:string;serviceName?:string|null;quantity:number;unitPrice:number;total:number}[];subtotal:number;discount:number;tax:number;taxDescription?:string;discountDescription?:string|null;total:number;roundOffPaise?:number;settlementKind?:string|null;membershipId?:string|null};
/** The AutoDeck invoice, as a PDF. Same layout as the shared HTML invoice (packages/ui/src/invoice/doc.ts).
 * It receives checked immutable snapshots only and never fetches current identity or prices.
 * Printed: studio, customer name, vehicle, services, money. Never staff, internal emails or customer phone.
 */
export async function renderHouseInvoicePdf(inv:Snapshot):Promise<Buffer>{return new Promise((resolve,reject)=>{
 const doc=new PDFDocument({size:'A4',margin:0,bufferPages:true,info:{Title:inv.invoiceNumber,Author:inv.issuerSnapshot!.tradeName}}),chunks:Buffer[]=[];doc.on('data',c=>chunks.push(c));doc.on('end',()=>resolve(Buffer.concat(chunks)));doc.on('error',reject);
 const dir=process.env['INVOICE_FONT_DIR']??join(__dirname,'invoice-assets');for(const[n,f]of[['body','inter-400.ttf'],['bold','inter-600.ttf'],['display','montserrat-600.ttf'],['medium','montserrat-500.ttf'],['multiscript','autodeck-multiscript.ttf']])doc.registerFont(n!,join(dir,f!));
 const W=595.28,H=841.89,L=40,R=W-40,C=R-L,paper='#FBFAF7',ink='#17181A',soft='#5E6168',faint='#8D9097',rule='#E6E3DC',tint='#F4F1EA',orange='#EC8638',orangeInk='#B5611F',FOOT=126;let y=0;
 const font=(s:string,chosen:string)=>/[\u0900-\u097f\u0a80-\u0aff]/.test(s)?'multiscript':chosen;
 function text(s:string,x:number,top:number,width:number,size=10,face='body',color=ink,align:'left'|'right'|'center'='left',spacing=0){doc.font(font(s,face)).fontSize(size).fillColor(color).text(s,x,top,{width,align,lineGap:3,characterSpacing:spacing});return doc.y;}
 const label=(s:string,x:number,top:number,width:number,align:'left'|'right'='left')=>text(s.toUpperCase(),x,top,width,7,'body',faint,align,1.1);
 function line(top:number){doc.moveTo(L,top).lineTo(R,top).lineWidth(.6).strokeColor(rule).stroke();}
 function page(){doc.rect(0,0,W,H).fill(paper);doc.rect(0,0,W,4.5).fill(orange);}
 const cols={i:L,s:L+26,q:R-210,r:R-170,a:R-90};
 function tableHead(){label('Service',cols.s,y,200);label('Qty',cols.q,y,34,'right');label('Rate',cols.r,y,74,'right');label('Amount',cols.a,y,90,'right');y+=16;line(y);}
 function next(){doc.addPage();page();text(inv.invoiceNumber,L,26,C,8.5,'bold',faint,'right');y=56;tableHead();}
 const money=(n:number)=>'₹'+(n/100).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
 const signed=(n:number)=>(n<0?'− ':'')+money(Math.abs(n));
 page();doc.image(join(dir,'autodeck-logo.png'),L,34,{width:128});
 label('Invoice',R-220,36,220,'right');text(inv.invoiceNumber,R-260,48,260,16,'display',ink,'right');text(new Date(inv.issuedAt!).toLocaleDateString('en-IN',{timeZone:'Asia/Kolkata',day:'numeric',month:'long',year:'numeric'}),R-220,72,220,9.5,'body',soft,'right');
 // Status band: the first thing a customer looks for.
 const membership=inv.settlementKind==='membership_covered',paid=inv.status==='paid';
 const stamp=membership?'MEMBERSHIP':paid?'PAID':'ISSUED',note=membership?'Covered by your AutoDeck membership.':paid?'Settled in full. Thank you.':'Payable at the studio.';
 y=110;doc.roundedRect(L,y,C,42,9).fill(tint);doc.font('display').fontSize(8);const sw=doc.widthOfString(stamp,{characterSpacing:1.6})+20;const warm=membership||paid;
 if(warm)doc.roundedRect(L+13,y+11,sw,20,5).fill('#FDF1E7');doc.roundedRect(L+13,y+11,sw,20,5).lineWidth(1.1).strokeColor(warm?orange:ink).stroke();text(stamp,L+13,y+17.5,sw,8,'display',warm?orangeInk:ink,'center',1.6);text(note,L+sw+26,y+15,C-sw-40,9.5,'body',soft);
 // Billed to and vehicle.
 y=174;label('Billed to',L,y,250);label('Vehicle',L+300,y,C-300);y+=14;const nameBottom=text(inv.customerSnapshot!.name,L,y,280,13.5,'display');
 const vehicle=inv.vehicleSnapshot!,vname=[vehicle.make,vehicle.model].filter((x):x is string=>typeof x==='string'&&x.trim()!=='').join(' ');let vy=y+1;if(vname)vy=text(vname,L+300,vy,C-300,10,'body')+4;
 const plate=vehicle.registrationNumber??'';if(plate){doc.font('bold').fontSize(9);const pw=doc.widthOfString(plate,{characterSpacing:1.2})+16;doc.roundedRect(L+300,vy,pw,18,3.5).lineWidth(.9).strokeColor(ink).stroke();text(plate,L+300,vy+4.5,pw,9,'bold',ink,'center',1.2);vy+=18;}
 y=Math.max(nameBottom,vy)+18;line(y);y+=16;tableHead();
 // Wrap text explicitly so even a single oversized immutable line can continue safely.
 const nameWidth=cols.q-cols.s-12;
 function wrapped(s:string,width:number){doc.font(font(s,'body')).fontSize(10);const result:string[]=[];let current='';for(const word of s.split(/(\s+)/)){if(doc.widthOfString(current+word)<=width){current+=word;continue;}if(current.trim())result.push(current.trimEnd());current='';for(const ch of word){if(doc.widthOfString(current+ch)>width&&current){result.push(current);current='';}current+=ch;}}if(current.trim())result.push(current.trimEnd());return result.length?result:[''];}
 const bottom=H-50;
 for(const[i,item]of inv.lineItems.entries()){const lines=wrapped(invoiceServiceLabel(item,{}),nameWidth);if(y+Math.min(lines.length*15+24,160)>bottom)next();y+=12;text(String(i+1).padStart(2,'0'),cols.i,y+1,22,7.5,'body',faint);text(String(item.quantity),cols.q,y,34,10,'body',ink,'right');text(money(item.unitPrice),cols.r,y,74,10,'body',ink,'right');text(money(item.total),cols.a,y,90,10,'bold',ink,'right');for(const part of lines){if(y+30>bottom){next();y+=12;}text(part,cols.s,y,nameWidth,10);y+=15;}y+=9;line(y);}
 // Money and footer stay together; a long invoice gets an intentional closing page.
 const sumRows:[string,number][]=[['Subtotal',inv.subtotal]];if(inv.discount)sumRows.push([inv.discountDescription??'Discount',-inv.discount]);if(inv.tax>0)sumRows.push([inv.taxDescription??'Tax',inv.tax]);if(inv.roundOffPaise)sumRows.push(['Round off',inv.roundOffPaise]);
 const moneyHeight=20+sumRows.length*19+56;if(y+moneyHeight+FOOT>H-24){doc.addPage();page();text(inv.invoiceNumber,L,26,C,8.5,'bold',faint,'right');y=56;}
 y+=18;const sx=R-220,top=y;label('Amount in words',L,top,240);const words=amountInWords(inv.total).replace(/\s+Rupees?\b/,'').split(/\s+and\s+/);text('Rupees '+words[0]+(words[1]?' and '+words[1]:'')+' Only',L,top+14,250,10,'bold');
 let sy=top;for(const[k,v]of sumRows){text(k,sx,sy,140,9.5,'body',soft);text(signed(v),R-100,sy,100,9.5,'body',ink,'right');sy+=19;}
 sy+=4;doc.roundedRect(sx,sy,220,44,9).fill(ink);text('TOTAL',sx+14,sy+18,80,7.5,'body','#C9CBD0','left',1.2);text(money(inv.total),sx+70,sy+12,136,19,'display','#FFFFFF','right');
 // Footer, pinned to the bottom of the last page.
 let fy=H-FOOT;line(fy);fy+=16;text('Complete car care.',L,fy,300,11.5,'display');text('All under one roof.',L,fy+16,300,11.5,'display',orange);doc.font('display').fontSize(7.5);text('CONSIDERED CARE.',R-160,fy+20,160,7.5,'display',orangeInk,'right',1.5);
 const iss=inv.issuerSnapshot!;text(iss.tradeName+' · '+iss.address,L,fy+40,C-170,8,'body',soft);text(iss.phone+' · @autodeck.studio',L,doc.y+1,C-170,8,'body',soft);text('Thank you for choosing AutoDeck.',L,H-22,C,7.5,'body',faint,'center');
 const pages=doc.bufferedPageRange();if(pages.count>1)for(let i=0;i<pages.count;i++){doc.switchToPage(i);text('Page '+(i+1)+' of '+pages.count,L,H-22,C,7,'body',faint,'right');}doc.end();});}

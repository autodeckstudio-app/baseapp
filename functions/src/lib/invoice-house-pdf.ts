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
 const W=595.28,H=841.89,L=46,R=W-46,C=R-L,ink='#111214',soft='#55585E',faint='#8A8D93',rule='#E4E4E2',FOOT=48;let y=0;
 const font=(s:string,chosen:string)=>/[\u0900-\u097f\u0a80-\u0aff]/.test(s)?'multiscript':chosen;
 function text(s:string,x:number,top:number,width:number,size=9.5,face='body',color=ink,align:'left'|'right'|'center'='left',spacing=0){doc.font(font(s,face)).fontSize(size).fillColor(color).text(s,x,top,{width,align,lineGap:2.5,characterSpacing:spacing});return doc.y;}
 const label=(s:string,x:number,top:number,width:number,align:'left'|'right'='left')=>text(s.toUpperCase(),x,top,width,7,'body',faint,align,.9);
 function line(top:number,color=rule,width=.6){doc.moveTo(L,top).lineTo(R,top).lineWidth(width).strokeColor(color).stroke();}
 const cols={i:L,s:L+22,q:R-230,r:R-180,a:R-90};
 function tableHead(){label('#',cols.i,y,20);label('Description',cols.s,y,200);label('Qty',cols.q,y,40,'right');label('Rate',cols.r,y,80,'right');label('Amount',cols.a,y,90,'right');y+=14;line(y,ink,.8);}
 function next(){doc.addPage();text(inv.invoiceNumber,L,30,C,8,'body',faint,'right');y=60;tableHead();}
 const money=(n:number)=>'₹'+(n/100).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
 const signed=(n:number)=>(n<0?'− ':'')+money(Math.abs(n));
 const iss=inv.issuerSnapshot!;
 // Header.
 doc.image(join(dir,'autodeck-logo.png'),L,44,{width:112});text('INVOICE',R-200,52,200,16,'display',ink,'right',.6);y=84;line(y,ink,.8);
 // From and invoice details.
 y+=20;const top=y;label('From',L,top,200);let fy=text(iss.tradeName,L,top+12,240,9.5,'bold');fy=text(iss.address,L,fy+1,240,9,'body',soft);fy=text(iss.phone,L,fy+1,240,9,'body',soft);
 const mx=R-230;const membership=inv.settlementKind==='membership_covered',paid=inv.status==='paid'||membership;
 const meta:[string,string][]=[['Invoice no.',inv.invoiceNumber],['Date',new Date(inv.issuedAt!).toLocaleDateString('en-IN',{timeZone:'Asia/Kolkata',day:'numeric',month:'short',year:'numeric'})]];
 let my=top+12;for(const[k,v]of meta){text(k,mx,my,110,9,'body',soft);text(v,mx+90,my,140,9,'bold',ink,'right');my+=15;}
 text('Status',mx,my+2,110,9,'body',soft);const stamp=paid?'PAID':'DUE';doc.font('bold').fontSize(7.5);const sw=doc.widthOfString(stamp,{characterSpacing:1})+14;doc.roundedRect(R-sw,my,sw,15,2).lineWidth(.8).strokeColor(ink).stroke();text(stamp,R-sw,my+4,sw,7.5,'bold',ink,'center',1);my+=19;
 y=Math.max(fy,my)+20;
 // Bill to and vehicle.
 label('Bill to',L,y,200);label('Vehicle',mx,y,200);const ny=text(inv.customerSnapshot!.name,L,y+12,240,9.5,'bold');
 const vehicle=inv.vehicleSnapshot!,vname=[vehicle.make,vehicle.model].filter((x):x is string=>typeof x==='string'&&x.trim()!=='').join(' ');let vy=y+12;if(vname)vy=text(vname,mx,vy,230,9.5);if(vehicle.registrationNumber)vy=text(vehicle.registrationNumber,mx,vy+1,230,9.5,'bold',ink,'left',.8);
 y=Math.max(ny,vy)+26;tableHead();
 // Wrap text explicitly so even a single oversized immutable line can continue safely.
 const nameWidth=cols.q-cols.s-10;
 function wrapped(s:string,width:number){doc.font(font(s,'body')).fontSize(9.5);const result:string[]=[];let current='';for(const word of s.split(/(\s+)/)){if(doc.widthOfString(current+word)<=width){current+=word;continue;}if(current.trim())result.push(current.trimEnd());current='';for(const ch of word){if(doc.widthOfString(current+ch)>width&&current){result.push(current);current='';}current+=ch;}}if(current.trim())result.push(current.trimEnd());return result.length?result:[''];}
 const bottom=H-60;
 for(const[i,item]of inv.lineItems.entries()){const lines=wrapped(invoiceServiceLabel(item,{}),nameWidth);if(y+Math.min(lines.length*14+20,160)>bottom)next();y+=10;text(String(i+1),cols.i,y,20,9,'body',faint);text(String(item.quantity),cols.q,y,40,9.5,'body',ink,'right');text(money(item.unitPrice),cols.r,y,80,9.5,'body',ink,'right');text(money(item.total),cols.a,y,90,9.5,'body',ink,'right');for(const part of lines){if(y+28>bottom){next();y+=10;}text(part,cols.s,y,nameWidth,9.5);y+=14;}y+=7;line(y);}
 // Totals; a long invoice gets an intentional closing page.
 const sumRows:[string,number][]=[['Subtotal',inv.subtotal]];if(inv.discount)sumRows.push([inv.discountDescription??'Discount',-inv.discount]);if(inv.tax>0)sumRows.push([inv.taxDescription??'Tax',inv.tax]);if(inv.roundOffPaise)sumRows.push(['Round off',inv.roundOffPaise]);
 if(y+sumRows.length*17+90+FOOT>H-30){doc.addPage();text(inv.invoiceNumber,L,30,C,8,'body',faint,'right');y=60;}
 y+=18;const t0=y,sx=R-220;let sy=t0;for(const[k,v]of sumRows){text(k,sx,sy,140,9.5,'body',soft);text(signed(v),R-100,sy,100,9.5,'body',ink,'right');sy+=17;}
 sy+=4;doc.moveTo(sx,sy).lineTo(R,sy).lineWidth(.8).strokeColor(ink).stroke();sy+=9;text('Total',sx,sy,100,12,'bold');text(money(inv.total),R-140,sy,140,12,'bold',ink,'right');
 label('Amount in words',L,t0,240);const words=amountInWords(inv.total).replace(/\s+Rupees?\b/,'').split(/\s+and\s+/);let wy=text('Rupees '+words[0]+(words[1]?' and '+words[1]:'')+' Only',L,t0+12,250,9.5,'bold');
 text((membership?'Covered by membership':paid?'Settled in full':'Payable at the studio')+'.',L,wy+10,250,9,'body',soft);
 // Footer on every page.
 const pages=doc.bufferedPageRange();for(let i=0;i<pages.count;i++){doc.switchToPage(i);const fy2=H-FOOT;line(fy2);text('Thank you for choosing '+iss.tradeName+'.',L,fy2+10,C/2,8,'body',faint);text('This is a computer-generated invoice and needs no signature.'+(pages.count>1?'   Page '+(i+1)+' of '+pages.count:''),L+C/2-60,fy2+10,C/2+60,8,'body',faint,'right');}doc.end();});}

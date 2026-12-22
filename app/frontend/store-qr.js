/* A real QR code for every producer's store: shown on the store page and the seller dashboard, and saved as a label
   to print and stick on a jar, a box or the booth. Scanning it opens the store, so a visitor can order again from home. */
const STORE_SITE='https://hala-dhafra.pages.dev/';
const storeLink=id=>STORE_SITE+'#producer-'+encodeURIComponent(id);
function storeQrCode(id){
  const code=qrcode(0,'M');
  code.addData(storeLink(id));
  code.make();
  return code;
}
function storeQrSvg(id){
  const code=storeQrCode(id),n=code.getModuleCount();
  let path='';
  for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(code.isDark(y,x))path+=`M${x+4} ${y+4}h1v1h-1z`;
  return `<svg class="store-qr" viewBox="0 0 ${n+8} ${n+8}" role="img" aria-label="${t('QR code that opens this store','رمز يفتح هذا المتجر')}" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h${n+8}v${n+8}H0z"/><path fill="#062e25" d="${path}"/></svg>`;
}
function storeQrPanel(id){
  return `<section class="card store-qr-card" id="store-qr">${storeQrSvg(id)}<div>
    <h2 class="serif">${t('Order again from home','اطلب مرة أخرى من بيتك')}</h2>
    <p>${t('Stick this code on the jar, the box or the booth. The visitor scans it at home and this store opens, ready to order.','ألصق هذا الرمز على العلبة أو الكشك. يمسحه الزائر من بيته فيُفتح هذا المتجر ويطلب من جديد.')}</p>
    <button class="btn gold" onclick="saveStoreLabel('${htmlText(id)}',this)">${t('Save the label to print','احفظ الملصق للطباعة')}</button></div></section>`;
}
/* Largest font size (up to size) at which the text fits the width. */
function fitText(ctx,text,size,width,font){
  do ctx.font=`${font} ${size}px Cairo, sans-serif`;while(ctx.measureText(text).width>width&&--size>18);
}
function saveStoreLabel(id,button){
  return once('store-label-'+id,async()=>{
    const producer=storeProducers()[id];
    if(!producer)return;
    button.disabled=true;
    try{
      await Promise.all([document.fonts.load('700 40px Cairo','هلا ظفرة'),document.fonts.load('400 40px Cairo','هلا ظفرة')]).catch(()=>{});
      const logo=new Image();
      logo.src=asset('hala-logo.png');
      await logo.decode().catch(()=>{});
      const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d'),code=storeQrCode(id),n=code.getModuleCount();
      canvas.width=1000;canvas.height=1400;
      ctx.fillStyle='#fff';ctx.fillRect(0,0,1000,1400);
      ctx.strokeStyle='#c9973f';ctx.lineWidth=10;ctx.strokeRect(25,25,950,1350);
      if(logo.naturalWidth){
        const height=170,width=logo.naturalWidth/logo.naturalHeight*height;
        ctx.drawImage(logo,500-width/2,60,width,height);
      }
      ctx.textAlign='center';ctx.fillStyle='#062e25';
      fitText(ctx,producer.name[1],68,860,'700');ctx.fillText(producer.name[1],500,320);
      fitText(ctx,producer.name[0],40,860,'400');ctx.fillText(producer.name[0],500,380);
      const cell=Math.floor(720/n),start=500-cell*n/2;
      for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(code.isDark(y,x))ctx.fillRect(start+x*cell,430+y*cell,cell,cell);
      ctx.font='700 54px Cairo, sans-serif';ctx.fillText('امسح الرمز واطلب من جديد',500,1235);
      ctx.font='400 40px Cairo, sans-serif';ctx.fillText('Scan to order again',500,1305);
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
      if(!blob)throw new Error('Label not created');
      const link=document.createElement('a');
      link.href=URL.createObjectURL(blob);link.download='hala-dhafra-'+id+'.png';
      document.body.append(link);link.click();link.remove();
      setTimeout(()=>URL.revokeObjectURL(link.href),10_000);
    }finally{button.disabled=false;}
  });
}
